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
      // Temporarily off while adopting @cloudflare/oxlint-config; each rule is
      // re-enabled (or justified) in its own follow-up commit.
      "typescript/no-non-null-assertion": "off",
      "import/no-namespace": "off",
      "@nkzw/no-instanceof": "off",
      "unicorn/consistent-function-scoping": "off",
      "unicorn/prefer-top-level-await": "off",
      "typescript/no-unsafe-type-assertion": "off",
      "unicorn/prefer-at": "off",
      "typescript/no-unsafe-member-access": "off",
      "unicorn/numeric-separators-style": "off",
      "typescript/consistent-type-imports": "off",
      "react/set-state-in-effect": "off",
      "typescript/only-throw-error": "off",
      "typescript/no-unsafe-argument": "off",
      "typescript/use-unknown-in-catch-callback-variable": "off",
      "react-hooks/exhaustive-deps": "off",
      "typescript/no-import-type-side-effects": "off",
      "react/button-has-type": "off",
      eqeqeq: "off",
      "unicorn/text-encoding-identifier-case": "off",
      "typescript/no-unsafe-assignment": "off",
    },
    overrides: [
      // The preset re-enables this for TypeScript files; temporarily off too.
      { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "typescript/only-throw-error": "off" } },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
});
