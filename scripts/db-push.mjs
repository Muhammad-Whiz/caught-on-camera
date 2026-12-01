// CAUGHT ON CAMERA, env-aware db push
// The canonical prisma/schema.prisma targets Postgres (DATABASE_URL). The sandbox
// runs SQLite via prisma/schema.sqlite.prisma with DATABASE_URL=file:...db/coc.db,
// so a bare `prisma db push` with the postgres schema would fail before `next dev`
// ever started on every sandbox boot. This wrapper picks the schema by URL protocol
// so one command works in both worlds.
// 2026-12-01 fix: when the shell has no exported DATABASE_URL (clean shell; the
// old behavior silently chose the postgres schema and then failed validation
// against the .env file: URL), fall back to reading DATABASE_URL out of .env.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

function envUrl() {
  const fromEnv = process.env.DATABASE_URL;
  if (fromEnv) return { url: fromEnv, source: "shell" };
  try {
    const line = readFileSync(".env", "utf8")
      .split("\n")
      .find((l) => l.startsWith("DATABASE_URL="));
    if (line) return { url: line.slice("DATABASE_URL=".length).trim(), source: ".env" };
  } catch {}
  return { url: "", source: "missing" };
}

const { url, source } = envUrl();
const schema = url.startsWith("file:")
  ? "prisma/schema.sqlite.prisma"
  : "prisma/schema.prisma";

console.log(`db:push: DATABASE_URL from ${source} (${url ? url.split("@")[0].split("//")[0] + "..." : "missing"})`);
console.log(`db:push: using ${schema}`);
execSync(`npx prisma db push --accept-data-loss --schema ${schema}`, { stdio: "inherit" });
