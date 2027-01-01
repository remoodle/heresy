import { defineConfig } from "drizzle-kit";

// `vp run db:generate` writes a migration from the schema. The server applies pending migrations
// when it starts (src/persistence/Database.ts).
export default defineConfig({
  schema: "./src/persistence/schema.ts",
  out: "./migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "./remoodle.db",
  },
});
