// Bundles the engine directly into the frontend without running a separate build for it.

import type { NextConfig } from "next";

// Keep generated agent files and developer badges out of this workspace.
const config: NextConfig = {
  transpilePackages: ["@infarence/engine"],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,

  // Apply privacy headers before hydration, including on shared reports and social images.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default config;
