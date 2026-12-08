import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: [
      "contrib/**",
      "docs/**",
      "junk/**",
      "tools/**",
      "**/coverage/**",
      "**/dist/**",
      "**/.wrangler/**",
      "**/*.db",
      "**/.agents/**",
      ".agent/**",
      ".agents/**",
      ".claude/**",
      ".codex/**",
      ".continue/**",
      ".cursor/**",
      ".gemini/**",
      ".opencode/**",
      ".pi/**",
      ".roo/**",
      ".windsurf/**",
      "**/db/migrations**",
      "CHANGELOG.md",
      "worker-configuration.d.ts",
      "**/routeTree.gen.ts",
    ],
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [
      ...cloudflare.ignorePatterns,
      "contrib/**",
      "docs/**",
      "junk/**",
      "tools/**",
      "**/dist/**",
      "**/.wrangler/**",
      "**/*.db",
      ".agent/**",
      ".agents/**",
      ".claude/**",
      ".codex/**",
      ".continue/**",
      ".cursor/**",
      ".gemini/**",
      ".opencode/**",
      ".pi/**",
      ".roo/**",
      ".windsurf/**",
      "**/routeTree.gen.ts",
    ],
    rules: {
      "oxc/no-accumulating-spread": "error",
      // Server modules are also type-checked by apps/calendar (via the `@heresy/server/api`
      // path) with `noUncheckedIndexedAccess`, which the server's own tsconfig leaves off.
      // Assertions this rule calls unnecessary there are required in the calendar build.
      "typescript/no-unnecessary-type-assertion": "off",
      // Flags zod's `.catch()` schema fallback (used for search-param parsing) as a promise chain.
      "unicorn/prefer-top-level-await": "off",
      // Temporarily off while adopting @cloudflare/oxlint-config; each rule is
      // re-enabled (or justified) in its own follow-up commit.
      "typescript/no-non-null-assertion": "off",
      "@nkzw/no-instanceof": "off",
      "typescript/only-throw-error": "off",
    },
    overrides: [
      {
        // shadcn primitives keep their upstream shape (`import * as React`, Radix namespaces,
        // CSS custom properties cast to `React.CSSProperties`) so `shadcn add` diffs stay clean.
        files: ["apps/calendar/src/components/ui/**"],
        rules: { "import/no-namespace": "off", "typescript/no-unsafe-type-assertion": "off" },
      },
      {
        // Test-local factories stay next to the cases that use them.
        files: ["**/*.{test,spec}.{ts,tsx}"],
        rules: { "unicorn/consistent-function-scoping": "off" },
      },
      // The preset re-enables this for TypeScript files; temporarily off too.
      { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "typescript/only-throw-error": "off" } },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
