const { app, BrowserWindow, dialog } = require("electron");
const { join } = require("path");
const { existsSync, mkdirSync, cpSync } = require("fs");
const { spawn } = require("child_process");
const net = require("net");

// 若 shell/系统里残留此变量，Electron 主进程会以 Node 模式启动并崩溃
delete process.env.ELECTRON_RUN_AS_NODE;

const PORT = 4321;
const STARTUP_TIMEOUT_MS = 90_000;

let mainWindow = null;
let serverProcess = null;
let serverLogs = [];

// ─── Paths ───

function getUserDataDir() {
  return join(app.getPath("userData"), "intel-hub");
}

function getConfigDir() {
  return join(getUserDataDir(), "config");
}

function getDataDir() {
  return join(getUserDataDir(), "data");
}

// ─── Initialize directories ───

function ensureDirectories() {
  const root = getUserDataDir();
  if (!existsSync(root)) mkdirSync(root, { recursive: true });

  const configDir = getConfigDir();
  if (!existsSync(configDir)) {
    let srcConfig;
    if (app.isPackaged) {
      srcConfig = join(process.resourcesPath, "config");
    } else {
      srcConfig = join(__dirname, "..", "config");
    }
    if (existsSync(srcConfig)) {
      mkdirSync(configDir, { recursive: true });
      cpSync(srcConfig, configDir, { recursive: true });
      console.log("[electron] Copied default config to", configDir);
    }
  }

  const dataDir = getDataDir();
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
}

// ─── Start Next.js server ───

function resolveStandaloneDir(base) {
  const direct = join(base, "server.js");
  if (existsSync(direct)) return base;
  const nested = join(base, "intel-hub", "server.js");
  if (existsSync(nested)) return join(base, "intel-hub");
  return base;
}

function getStandaloneDir() {
  if (app.isPackaged) {
    return resolveStandaloneDir(join(process.resourcesPath, "standalone"));
  }
  return resolveStandaloneDir(join(__dirname, "..", ".next", "standalone"));
}

function getStaticDir() {
  if (app.isPackaged) {
    return join(process.resourcesPath, "static");
  }
  return join(__dirname, "..", ".next", "static");
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once("error", () => resolve(false))
      .once("listening", () => {
        tester.close(() => resolve(true));
      })
      .listen(port, "127.0.0.1");
  });
}

function waitForPort(port, timeoutMs = STARTUP_TIMEOUT_MS) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function attempt() {
      if (serverProcess?.exitCode !== null && serverProcess?.exitCode !== undefined) {
        reject(new Error(`服务器进程已退出 (code ${serverProcess.exitCode})`));
        return;
      }

      const socket = new net.Socket();
      socket.setTimeout(2000);
      socket.once("connect", () => {
        socket.destroy();
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timeout waiting for port ${port}`));
        } else {
          setTimeout(attempt, 500);
        }
      });
      socket.connect(port, "127.0.0.1");
    }
    attempt();
  });
}

function pushLog(line) {
  serverLogs.push(line);
  if (serverLogs.length > 40) serverLogs.shift();
}

function formatStartupError(err) {
  const tail = serverLogs.slice(-8).join("\n");
  return `${err.message}${tail ? `\n\n最近日志:\n${tail}` : ""}`;
}

async function startServer() {
  const standaloneDir = getStandaloneDir();

  if (!existsSync(standaloneDir)) {
    dialog.showErrorBox(
      "启动失败",
      `找不到 Next.js 构建产物:\n${standaloneDir}\n\n请先运行 npm run build 后重新打包。`,
    );
    app.quit();
    return;
  }

  const portFree = await isPortFree(PORT);
  if (!portFree) {
    dialog.showErrorBox(
      "端口占用",
      `端口 ${PORT} 已被占用。\n请关闭其他 Intel Hub 窗口或 npm run dev 后再试。`,
    );
    app.quit();
    return;
  }

  const staticDir = getStaticDir();
  const standaloneStaticDir = join(standaloneDir, ".next", "static");
  if (existsSync(staticDir) && !existsSync(standaloneStaticDir)) {
    const standaloneNextDir = join(standaloneDir, ".next");
    if (!existsSync(standaloneNextDir)) mkdirSync(standaloneNextDir, { recursive: true });
    cpSync(staticDir, standaloneStaticDir, { recursive: true });
    console.log("[electron] Copied static assets to", standaloneStaticDir);
  }

  const serverEntry = join(standaloneDir, "server.js");
  if (!existsSync(serverEntry)) {
    dialog.showErrorBox("启动失败", `找不到 server.js:\n${serverEntry}`);
    app.quit();
    return;
  }

  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(PORT),
    HOSTNAME: "127.0.0.1",
    INTEL_HUB_ROOT: getUserDataDir(),
    // 必须：用 Electron 内置 Node 运行 standalone/server.js
    ELECTRON_RUN_AS_NODE: "1",
  };

  console.log("[electron] Starting Next.js server on port", PORT);
  console.log("[electron] cwd:", standaloneDir);
  console.log("[electron] INTEL_HUB_ROOT:", env.INTEL_HUB_ROOT);

  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: standaloneDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  serverProcess.stdout.on("data", (data) => {
    const msg = data.toString().trim();
    if (msg) {
      console.log("[next]", msg);
      pushLog(msg);
    }
  });

  serverProcess.stderr.on("data", (data) => {
    const msg = data.toString().trim();
    if (msg) {
      console.error("[next]", msg);
      pushLog(msg);
    }
  });

  serverProcess.on("error", (err) => {
    console.error("[electron] Server process error:", err);
    dialog.showErrorBox("服务器错误", err.message);
  });

  serverProcess.on("exit", (code) => {
    console.log("[electron] Server exited with code", code);
    pushLog(`exit code: ${code}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(
        `data:text/html,<h1 style="color:#888;text-align:center;margin-top:40vh">服务器已停止 (exit code: ${code})</h1>`,
      );
    }
  });

  try {
    await waitForPort(PORT);
    console.log("[electron] Server ready on port", PORT);
  } catch (err) {
    console.error("[electron] Server failed to start:", err);
    if (serverProcess) serverProcess.kill();
    dialog.showErrorBox("启动超时", formatStartupError(err));
    app.quit();
  }
}

// ─── Window ───

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: "Intel Hub",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}`);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://127.0.0.1")) return { action: "allow" };
    require("electron").shell.openExternal(url);
    return { action: "deny" };
  });
}

// ─── App lifecycle ───

app.whenReady().then(async () => {
  ensureDirectories();
  await startServer();
  createWindow();
});

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  app.quit();
});

app.on("before-quit", () => {
  if (serverProcess) serverProcess.kill();
});
