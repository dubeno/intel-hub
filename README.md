# intel-hub

行业情报采集与分析工具。基于 Next.js，支持多源爬虫、LLM 信号分析、定时调度，以及 Electron 桌面版。

## 环境要求

- Node.js 20+
- 本仓库依赖同级目录下的 [pi-mono](https://github.com/badlogic/pi-mono) 本地包：
  ```
  pi-scheduler/
  ├── ref/pi-mono/packages/agent   ← @mariozechner/pi-agent-core
  ├── ref/pi-mono/packages/ai      ← @mariozechner/pi-ai
  └── intel-hub/
  ```
  若缺少，请在 `pi-scheduler/ref/` 下 clone pi-mono 并确保上述路径存在。

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 创建本地配置（含密钥，不会进 Git）
cp config/intel.yaml.example config/intel.yaml
# 编辑 config/intel.yaml，填写 serpApiKey 与 model.apiKey

# 3. 开发模式（Web，端口 4321）
npm run dev
```

浏览器打开 http://localhost:4321

## 配置说明

| 项 | 位置 | 环境变量（可选） |
|---|---|---|
| SerpAPI Key | `config/intel.yaml` → `serpApiKey` | `SERPAPI_KEY` |
| 模型 API Key | `config/intel.yaml` → `model.apiKey` | `MODEL_API_KEY` 或 `OPENAI_API_KEY` |
| 模型地址 / ID | `config/intel.yaml` → `model.baseUrl` / `modelId` | — |
| 行业数据源 | `config/industries/*.yaml` | — |
| 飞书 / 钉钉 | `config/intel.yaml` → `push` | — |

`config/intel.yaml` 已在 `.gitignore` 中，请勿提交含真实密钥的文件。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` | Next.js 开发服务器（:4321） |
| `npm run build` | 生产构建（standalone 输出） |
| `npm run start` | 启动生产服务器 |
| `npm run electron:dev` | Electron 桌面开发（内嵌 Next 服务） |
| `npm run electron:dist` | 打包 Windows 安装包（输出到 `dist/`） |
| `npm run lint` | ESLint |

## 项目结构

```
intel-hub/
├── config/
│   ├── intel.yaml.example   # 配置模板
│   ├── intel.yaml           # 本地配置（gitignore）
│   └── industries/          # 各行业爬虫与关键词
├── src/
│   ├── app/                 # Next.js 页面与 API
│   └── lib/
│       ├── crawlers/        # 爬虫注册与实现
│       ├── analyzer/        # LLM 分析
│       └── scheduler.ts     # 定时任务
├── electron/                # Electron 主进程
└── data/                    # 运行时数据（gitignore）
```

## Electron 桌面版

开发：

```bash
npm run dev          # 终端 1：Next 服务
npm run electron:dev # 终端 2：Electron 窗口
```

打包后，配置与数据目录位于用户数据目录下的 `intel-hub/`（首次启动会从内置 `config/` 复制模板）。

## 安全提示

- 不要将 `config/intel.yaml` 或含 webhook / API Key 的文件提交到 Git。
- 若密钥曾误提交到远程仓库，请立即在对应平台**轮换密钥**，并视情况清理 Git 历史。
