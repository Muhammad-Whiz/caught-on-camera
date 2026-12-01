// CAUGHT ON CAMERA, env-aware db push
// The canonical prisma/schema.prisma targets Postgres (DATABASE_URL). The sandbox
// runs SQLite via prisma/schema.sqlite.prisma with DATABASE_URL=file:./db/coc.db,
// so a bare `prisma db push` with the postgres schema would fail before `next dev`
// ever started on every sandbox boot. This wrapper picks the schema by URL protocol
// so one command works in both worlds.
import { execSync } from "node:child_process";

const url = process.env.DATABASE_URL ?? "";
const schema = url.startsWith("file:")
  ? "prisma/schema.sqlite.prisma"
  : "prisma/schema.prisma";

console.log(`db:push: DATABASE_URL=${url ? url.split("@")[0].split("//")[0] + "..." : "(missing)"}`);
console.log(`db:push: using ${schema}`);
execSync(`npx prisma db push --accept-data-loss --schema ${schema}`, { stdio: "inherit" });
