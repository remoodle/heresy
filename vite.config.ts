import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: [
      ".repos/**",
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
      "apps/server/migrations/**",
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
      ".repos/**",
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
      // Flags zod's `.catch()` schema fallback (used for search-param parsing) as a promise chain.
      "unicorn/prefer-top-level-await": "off",
      // `!` marks invariants `noUncheckedIndexedAccess` can't see (regex groups, split parts,
      // non-empty week arrays, freshly inserted rows); guards there would be dead branches.
      "typescript/no-non-null-assertion": "off",
      // `instanceof` is the correct narrowing for DOM nodes, `Date` inputs and library error
      // classes (GrammyError), and the rule offers no alternative.
      "@nkzw/no-instanceof": "off",
      // Effect names its own functions `use…` too; on for the calendar alone, below.
      "react-hooks/rules-of-hooks": "off",
      // Effect modules are imported whole, `import * as Effect from "effect/Effect"`.
      "import/no-namespace": "off",
      // A helper stays beside the one layer or test that uses it, even when it closes over
      // nothing there.
      "unicorn/consistent-function-scoping": "off",
      // A caught value is named for what it is, since an Effect failure is not an Error.
      "unicorn/catch-error-name": "off",
      // Matches `map` by name, so it takes `Effect.map` for an array method.
      "array-callback-return": "off",
    },
    overrides: [
      {
        // shadcn primitives keep their upstream shape (CSS custom properties cast to
        // `React.CSSProperties`) so `shadcn add` diffs stay clean.
        files: ["apps/calendar/src/components/ui/**"],
        rules: { "typescript/no-unsafe-type-assertion": "off" },
      },
      { files: ["apps/calendar/**"], rules: { "react-hooks/rules-of-hooks": "error" } },
      // Printing is a repository script's job.
      { files: ["scripts/**"], rules: { "no-console": "off" } },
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
