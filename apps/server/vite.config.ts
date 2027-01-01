import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // `@effect/vitest` imports `vitest`; it must be the runner Vite+ ships, so the package is
    // bundled with the tests and its import points there.
    alias: { vitest: "vite-plus/test" },
    server: { deps: { inline: ["@effect/vitest"] } },
  },
});
