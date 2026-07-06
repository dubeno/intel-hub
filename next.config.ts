import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  output: "standalone",
  // file: 依赖在 ../ref/pi-mono，需扩大 tracing 根目录以便 standalone 打包
  outputFileTracingRoot: path.join(__dirname, ".."),
  serverExternalPackages: [
    "@mariozechner/pi-ai",
    "@mariozechner/pi-agent-core",
    "@modelcontextprotocol/sdk",
    "@modelcontextprotocol/sdk/*",
  ],
};

export default nextConfig;
