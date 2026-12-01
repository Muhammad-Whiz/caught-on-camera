// CAUGHT ON CAMERA, sandbox DB switcher
// Generates prisma/schema.sqlite.prisma from the canonical prisma/schema.prisma
// (identical except the datasource block), then the caller pushes and regenerates
// the Prisma client. Production keeps the canonical Postgres schema.
//
// Usage: node scripts/prisma-sqlite.mjs
import { readFileSync, writeFileSync } from "node:fs";

const SRC = "prisma/schema.prisma";
const OUT = "prisma/schema.sqlite.prisma";

let schema = readFileSync(SRC, "utf8");
const sqliteDatasource = `datasource db {
 provider = "sqlite"
 url = env("DATABASE_URL")
}`;

const replaced = schema.replace(
 /datasource db \{[\s\S]*?\}/,
 sqliteDatasource
);
if (replaced === schema) {
 console.error("datasource block not found, check prisma/schema.prisma");
 process.exit(1);
}
// guard: SQLite variant must not carry postgres-only datasource bits
if (/directUrl/.test(replaced)) {
 console.error("directUrl survived the swap, aborting");
 process.exit(1);
}
writeFileSync(OUT, replaced);
console.log(`wrote ${OUT} from ${SRC}`);
