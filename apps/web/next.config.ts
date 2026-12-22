// Bundles the engine directly into the frontend without running a separate build for it.

import type { NextConfig } from "next";

// Keep generated agent files and developer badges out of this workspace.
const config: NextConfig = {
  transpilePackages: ["@infarence/engine"],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
