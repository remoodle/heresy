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
      // `!` marks invariants `noUncheckedIndexedAccess` can't see (regex groups, split parts,
      // non-empty week arrays, freshly inserted rows); guards there would be dead branches.
      "typescript/no-non-null-assertion": "off",
      // `instanceof` is the correct narrowing for DOM nodes, `Date` inputs and library error
      // classes (ZodError, hono's DetailedError), and the rule offers no alternative.
      "@nkzw/no-instanceof": "off",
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
      {
        // TanStack Router control flow throws `redirect()` / `notFound()` objects by design.
        files: ["apps/calendar/src/routes/**"],
        rules: { "typescript/only-throw-error": "off" },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
