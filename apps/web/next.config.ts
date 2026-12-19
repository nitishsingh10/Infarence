import type { NextConfig } from "next";

// Bundle the shared TypeScript engine and keep generated agent files out of the workspace.
const config: NextConfig = {
  transpilePackages: ["@infarence/engine"],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
