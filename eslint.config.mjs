import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

// Apply TypeScript rules throughout and Next.js checks only to the frontend.
export default defineConfig(
  globalIgnores(["**/.next/**", "**/dist/**", "**/next-env.d.ts", "**/coverage/**"]),
  tseslint.configs.recommended,
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [next],
    settings: { next: { rootDir: "apps/web/" } },
  },
);
