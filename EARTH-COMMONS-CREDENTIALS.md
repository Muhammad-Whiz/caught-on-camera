# CAUGHT ON CAMERA restore sheet (committed so sandbox recycles can restore in one step)
# Do NOT paste these into public channels.
# NOTE: this sandbox was repurposed 2026-11-26 from the archived EARTH COMMONS build to the
# CAUGHT ON CAMERA CCTV portal per owner directive. Earth Commons secrets remain in git
# history (github.com/Muhammad-Whiz/earth-commons, commit f55daf7 tree) and on Vercel env vars.

## Sandbox .env (restore after every recycle)
DATABASE_URL=file:/home/z/my-project/db/coc.db
VERCEL_TOKEN=vcp_0ZPgC3PFRwu598rQZQyF9aPcu9TaNJu1iGZkZqFBxF1SRFhHvt4eQ7tT
NEXTAUTH_SECRET=coc-setup-7f4be21ac9d84e05b3a6f1c2d8e90a47b6c5d4e3f2a1b0c9
NEXTAUTH_URL=http://localhost:3000
APP_ENCRYPTION_KEY=a3f1c9e87b2d405687c9e1f3a5b7d902c4e6f8a1b3d5f7092468acebd013579b

## Restore steps (run in order)
1. Write the .env block above to /home/z/my-project/.env
2. bun run db:generate
3. bun run db:push   (env-aware: sqlite in sandbox, postgres in prod; prod tables are also created by the runtime DDL guard src/lib/db-bootstrap.ts on first request)
4. node scripts/seed-coc.mjs   (sandbox DB is wiped on recycle; seeds the sample campus + admin-less state, real accounts are created through the first-run setup screen)
5. (nohup bun run dev > /dev/null 2>&1 &) ; verify curl localhost:3000/api/health
6. BEFORE ANY DEPLOY verify the link, else vercel silently deploys into the wrong project: cat .vercel/project.json must show projectName caught-on-camera and projectId prj_sgCA0fxyFXNeDyk4EiH19TnWLQyk is the EARTH COMMONS id, NOT this one; the correct caught-on-camera id is prj_6yU65DTRJM81SrdzXVCMNFC5SM4H; run: rm -rf .vercel && npx vercel link --yes --project caught-on-camera --token=$VERCEL_TOKEN
7. CRITICAL shell-env trap (cost an hour on 2026-12-01): a previously exported DATABASE_URL in the persistent bash session OVERRIDES .env for prisma CLI and bun. If prisma reports a database you did not configure, run: unset DATABASE_URL, then re-run the push. The absolute path in .env removes the relative-path ambiguity; keep it absolute.

## Production env vars (set on Vercel 2026-12-01, stored as hidden secrets)
- NEXTAUTH_SECRET: fresh random value, set via vercel env add (regenerate the same way if lost; sandbox .env keeps its own dev value, they do not need to match)
- APP_ENCRYPTION_KEY: fresh 32-byte hex, set via vercel env add (regenerate the same way if lost)
- NEXTAUTH_URL: pre-set to https://caught-on-camera-ruby.vercel.app as a guess following the earth-commons-ruby pattern; VERIFY against the real assigned production domain after the first deploy and PATCH it if different, else sign-in callbacks will break
- DATABASE_URL: STILL MISSING, owner-provided Postgres required

## Production facts
- Vercel project: caught-on-camera (created 2026-11-26 on the same team, orgId team_XfleH6xJ5AKbsnNtcu16KSeU)
- Deploy command: npx vercel deploy --prod --yes --token=$VERCEL_TOKEN (GitHub auto-deploy not configured)
- Production database: NOT YET PROVIDED. The owner must supply a Postgres connection string (Supabase or similar) and it must be set on Vercel as DATABASE_URL (and optionally DIRECT_URL). Until then prod shows the honest setup screen; no fake data.
- APP_ENCRYPTION_KEY (32-byte hex) encrypts stored camera/NVR credentials server-side (AES-256-GCM). Must match between sandbox and prod if credential records are migrated; each environment can also use its own key.
- NEXTAUTH_SECRET and NEXTAUTH_URL must be set on Vercel for production sessions.

## CAUGHT ON CAMERA facts (added 2026-11-26)
- Production: https://caught-on-camera-iota.vercel.app (Vercel project caught-on-camera, prj_6yU65DTRJM81SrdzXVCMNFC5SM4H, same team)
- Production env vars set: NEXTAUTH_SECRET, APP_ENCRYPTION_KEY (must match sandbox values above for credential records to unseal), NEXTAUTH_URL=https://caught-on-camera-iota.vercel.app
- Production DATABASE_URL: NOT SET YET. Owner must provide a Postgres connection string; until then prod shows the honest "Database connection required" screen. The schema self-provisions on first request via src/lib/db-bootstrap.ts.
- Sandbox admin: admin@caughtoncamera.test / coc-admin-pass-2026 (stored in scripts/tmp/.coc-admin, gitignored). First-run setup locks itself once a user exists.
- .vercelignore excludes .env from uploads (verified: a stray local .env briefly leaked into the runtime env of the first deploys; fixed and redeployed clean).
