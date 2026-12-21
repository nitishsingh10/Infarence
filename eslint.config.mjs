// Shared checks cover production code and the separate workspace test directories.
import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

// Apply TypeScript rules throughout and Next.js checks only to the frontend.
export default defineConfig(
  globalIgnores(["**/.next/**", "**/dist/**", "**/next-env.d.ts", "**/coverage/**"]),
  tseslint.configs.recommended,
  // ESLint inserts structural breaks. Prettier retains a single blank line at those boundaries.
  {
    rules: {
      curly: ["error", "all"],
      "lines-between-class-members": ["error", "always"],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "import", next: "*" },
        { blankLine: "any", prev: "import", next: "import" },
        { blankLine: "always", prev: "*", next: "function" },
        { blankLine: "always", prev: "function", next: "*" },
      ],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [next],
    settings: { next: { rootDir: "apps/web/" } },
  },
);
