import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@infarence/engine"],
  devIndicators: false,
};

export default config;
