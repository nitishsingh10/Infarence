import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@infarence/engine"],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
