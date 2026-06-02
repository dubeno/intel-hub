const { app, BrowserWindow, dialog } = require("electron");
const { join, resolve } = require("path");
const { existsSync, mkdirSync, cpSync } = require("fs");
const { spawn } = require("child_process");
const net = require("net");

const PORT = 4321;

let mainWindow = null;
let serverProcess = null;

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
    // Copy default config from resources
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

function getStandaloneDir() {
  if (app.isPackaged) {
    return join(process.resourcesPath, "standalone");
  }
  return join(__dirname, "..", ".next", "standalone");
}

function getStaticDir() {
  if (app.isPackaged) {
    return join(process.resourcesPath, "static");
  }
  return join(__dirname, "..", ".next", "static");
}

/** Check if port is available */
function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer()
      .once("error", () => resolve(false))
      .once("listening", () => {
        tester.close(() => resolve(true));
      })
      .listen(port);
  });
}

/** Wait for port to be ready */
function waitForPort(port, timeoutMs = 30_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function attempt() {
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

async function startServer() {
  const standaloneDir = getStandaloneDir();

  if (!existsSync(standaloneDir)) {
    dialog.showErrorBox(
      "启动失败",
      `找不到 Next.js 构建产物: ${standaloneDir}\n请先运行 npm run build`,
    );
    app.quit();
    return;
  }

  // Symlink .next/static into standalone if not already there
  const staticDir = getStaticDir();
  const standaloneStaticDir = join(standaloneDir, ".next", "static");
  if (existsSync(staticDir) && !existsSync(standaloneStaticDir)) {
    const standaloneNextDir = join(standaloneDir, ".next");
    if (!existsSync(standaloneNextDir)) mkdirSync(standaloneNextDir, { recursive: true });
    cpSync(staticDir, standaloneStaticDir, { recursive: true });
  }

  // Set environment for the server
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(PORT),
    INTEL_HUB_ROOT: getUserDataDir(),
  };

  const serverEntry = join(standaloneDir, "server.js");

  if (!existsSync(serverEntry)) {
    dialog.showErrorBox("启动失败", `找不到 server.js: ${serverEntry}`);
    app.quit();
    return;
  }

  console.log("[electron] Starting Next.js server on port", PORT);
  console.log("[electron] INTEL_HUB_ROOT:", env.INTEL_HUB_ROOT);

  serverProcess = spawn(process.execPath, ["server.js"], {
    cwd: standaloneDir,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });

  serverProcess.stdout.on("data", (data) => {
    const msg = data.toString().trim();
    if (msg) console.log("[next]", msg);
  });

  serverProcess.stderr.on("data", (data) => {
    const msg = data.toString().trim();
    if (msg) console.error("[next]", msg);
  });

  serverProcess.on("error", (err) => {
    console.error("[electron] Server process error:", err);
    dialog.showErrorBox("服务器错误", err.message);
  });

  serverProcess.on("exit", (code) => {
    console.log("[electron] Server exited with code", code);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.loadURL(`data:text/html,<h1 style="color:#888;text-align:center;margin-top:40vh">服务器已停止 (exit code: ${code})</h1>`);
    }
  });

  // Wait for server to be ready
  try {
    await waitForPort(PORT);
    console.log("[electron] Server ready on port", PORT);
  } catch (err) {
    console.error("[electron] Server failed to start:", err);
    dialog.showErrorBox("启动超时", `服务器在 30 秒内未就绪\n${err.message}`);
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

  // Open external links in system browser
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
