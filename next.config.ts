import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "@mariozechner/pi-ai",
    "@mariozechner/pi-agent-core",
    "@modelcontextprotocol/sdk",
    "@modelcontextprotocol/sdk/*",
  ],
};

export default nextConfig;
