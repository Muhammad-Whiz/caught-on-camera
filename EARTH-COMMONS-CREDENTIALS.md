# CAUGHT ON CAMERA restore sheet (committed so sandbox recycles can restore in one step)
# All literal secret VALUES live in COC-SECRETS.local.md (gitignored + vercelignored).
# This committed file holds placeholders and process only. Do NOT paste values into
# this file or public channels. (Sanitized 2026-12-01 before the GitHub push.)

## Sandbox .env (restore after every recycle; values in COC-SECRETS.local.md)
DATABASE_URL=file:/home/z/my-project/db/coc.db
VERCEL_TOKEN=(in COC-SECRETS.local.md)
NEXTAUTH_SECRET=(sandbox dev value in COC-SECRETS.local.md; prod Vercel value is separate)
NEXTAUTH_URL=http://localhost:3000
APP_ENCRYPTION_KEY=(in COC-SECRETS.local.md; prod Vercel value must match if credential records migrate)

## Restore steps (run in order)
1. Write the .env block above (values from COC-SECRETS.local.md) to /home/z/my-project/.env
2. bun run db:generate
3. bun run db:push   (env-aware: sqlite in sandbox, postgres in prod; prod tables are also created by the runtime DDL guard src/lib/db-bootstrap.ts on first request)
4. No seed script exists and none is needed: the sample campus installs through the first-run setup screen (src/lib/sample-campus.ts, installSampleCampus), real accounts are created through that same screen, and POST /api/sample {action: install|purge} manages it later. (2026-12-01: removed the stale scripts/seed-coc.mjs reference.)
5. Launch with the shell-env trap neutralized: env -u DATABASE_URL bash -c '(nohup bun run dev > /dev/null 2>&1 &)' ; verify curl localhost:3000/api/health
6. BEFORE ANY DEPLOY verify the link, else vercel silently deploys into the wrong project: cat .vercel/project.json must show projectName caught-on-camera and projectId prj_6yU65DTRJM81SrdzXVCMNFC5SM4H; prj_sgCA0fxyFXNeDyk4EiH19TnWLQyk is the EARTH COMMONS id, NOT this one. Relink: rm -rf .vercel && npx vercel link --yes --project caught-on-camera --token=$VERCEL_TOKEN
7. CRITICAL shell-env trap (cost an hour on 2026-12-01): a previously exported DATABASE_URL in the persistent bash session OVERRIDES .env for prisma CLI and bun. If prisma reports a database you did not configure, run: env -u DATABASE_URL ..., then re-run. The absolute path in .env removes relative-path ambiguity; keep it absolute.
8. Background processes spawned from a single Bash tool call are killed when the call ends: launch the dev server at the top of each tool call that needs it and health-check inside the same call.

## Production env vars (Vercel project caught-on-camera)
- NEXTAUTH_SECRET: fresh random value, set via vercel env add (regenerate the same way if lost; sandbox keeps its own dev value, they do not need to match)
- APP_ENCRYPTION_KEY: fresh 32-byte hex, set via vercel env add (regenerate the same way if lost)
- NEXTAUTH_URL: must equal the real stable production domain (verify after deploy, PATCH if wrong, else sign-in callbacks break)
- DATABASE_URL: owner Supabase Postgres (provided 2026-12-01; connection strings in COC-SECRETS.local.md; pooled URL for runtime, session pooler for schema ops)

## Production facts
- Vercel project: caught-on-camera (created 2026-11-26, orgId team_XfleH6xJ5AKbsnNtcu16KSeU, projectId prj_6yU65DTRJM81SrdzXVCMNFC5SM4H)
- Deploy command: npx vercel deploy --prod --yes --token=$VERCEL_TOKEN
- Production database: Supabase Postgres (owner-provided 2026-12-01; schema created via canonical prisma db push plus the runtime DDL guard as fallback)
- APP_ENCRYPTION_KEY (32-byte hex) encrypts stored camera/NVR credentials server-side (AES-256-GCM). Sandbox and prod use the same key so sealed records stay portable.
- GitHub: private repo Muhammad-Whiz/caught-on-camera (PAT in COC-SECRETS.local.md). EARTH COMMONS also moved to private per owner instruction on 2026-12-01.
- Supabase keys (secret key, publishable key, db password) live only in COC-SECRETS.local.md.
- Sandbox admin: admin@caughtoncamera.test / password in COC-SECRETS.local.md (stored in scripts/tmp/.coc-admin, gitignored). First-run setup locks itself once a user exists.
- .vercelignore excludes .env, COC-SECRETS.local.md and EARTH-COMMONS-CREDENTIALS.md from uploads (a stray local .env briefly leaked into runtime env of the first deploys; fixed and redeployed clean).
