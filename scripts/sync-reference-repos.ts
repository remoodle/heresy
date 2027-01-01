// Fetches the read-only reference checkouts under `.repos/` (ignored by git): Effect at the
// version this workspace installs, so its source and `LLMS.md` match what the code imports, and
// t3code, whose `apps/server` is the model for `apps/server` here.
//
//   node scripts/sync-reference-repos.ts [id ...]

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const reposDir = join(root, ".repos");

function catalogVersion(name: string): string {
  const workspace = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8");
  const version = new RegExp(`^  "?${name}"?: "?([^"\\s]+)"?$`, "m").exec(workspace)?.[1];
  if (version === undefined) {
    throw new Error(`No "${name}" in the pnpm-workspace.yaml catalog.`);
  }
  return version;
}

const repos = [
  {
    id: "effect",
    url: "https://github.com/Effect-TS/effect.git",
    ref: `effect@${catalogVersion("effect")}`,
    drop: [],
  },
  {
    id: "t3code",
    url: "https://github.com/pingdotgg/t3code.git",
    ref: "main",
    // Its own vendored references: another Effect version, which must not be read as ours.
    drop: [".repos"],
  },
];

const requested = process.argv.slice(2);
const unknown = requested.filter((id) => !repos.some((repo) => repo.id === id));
if (unknown.length > 0) {
  throw new Error(`Unknown reference repo: ${unknown.join(", ")}. Known: effect, t3code.`);
}

mkdirSync(reposDir, { recursive: true });
for (const repo of repos) {
  if (requested.length > 0 && !requested.includes(repo.id)) {
    continue;
  }
  console.log(`${repo.id}: ${repo.ref}`);
  // Clone beside the target so the final rename stays on one filesystem.
  const temp = mkdtempSync(join(reposDir, `.sync-${repo.id}-`));
  try {
    const checkout = join(temp, "checkout");
    execFileSync(
      "git",
      ["clone", "--quiet", "--depth=1", "--no-tags", `--branch=${repo.ref}`, repo.url, checkout],
      { stdio: "inherit" },
    );
    for (const path of [".git", ...repo.drop]) {
      rmSync(join(checkout, path), { recursive: true, force: true });
    }
    const target = join(reposDir, repo.id);
    rmSync(target, { recursive: true, force: true });
    renameSync(checkout, target);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
