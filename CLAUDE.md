# Pandora Bingo — Shared Claude Instructions

Two people build this project, **Dre** and **Chad**. Neither of them is a
professional programmer, and each works through their own Claude Code on
their own laptop. This file is shared through git, so both Claudes follow the
same rules. Explain what you're doing in plain language, and do the git work
for whoever you're helping instead of asking them to type commands.

Full architecture, stack, and known issues (imported automatically):
@pandora-bingo-CLAUDE.md

## 1. Start of every session
1. **Pull first.** Run `git pull` on `main` (or on the current branch) before
   changing anything, so you're working on top of the other person's latest
   work. If there are uncommitted local changes, say so and ask before pulling.
2. **Read `DEV_PLAN_pandora-bingo.md` in full.** It's the source of truth for
   status, the session plan, and the dated Delivery Log. Also skim
   `README_pandora-bingo.md`. These stay more current than any one person's
   memory.
3. Check open GitHub Issues/PRs (`gh issue list`, `gh pr list`) to see what the
   other person is working on, and avoid working in the same area at the same
   time.

## 2. Branches and pull requests — `main` is LIVE
- **Every push to `main` auto-deploys to Railway production**
  (`https://pandora-bingo.up.railway.app`), and each redeploy restarts the
  server, which drops any rooms in progress. Don't push straight to `main`.
- For every piece of work: create a branch (`feature/<short-name>` or
  `fix/<short-name>`), commit there, push the branch, and open a PR with `gh pr
  create`. The PR description should say what changed, how it was checked,
  and what still needs testing on a real phone.
- The **other** person reviews and approves before merging. Claude never merges
  a PR unless the person it's working with explicitly asks for that specific PR.
- **Chad is a collaborator** (GitHub `chillyc76`, write access, invited
  2026-12-31). His review counts: Dre's PRs go to Chad, and Chad's go to Dre.
  If Chad hasn't accepted the invite yet, or can't review a PR, Dre may approve
  their own PR, and Claude still merges only when Dre explicitly asks for that
  specific PR.
- **Never** force-push, `git reset --hard`, rebase shared branches, or delete
  someone else's branch. If git seems to need one of these, stop, explain the
  situation in plain words, and let the humans decide.
- If a merge conflict comes up, explain which files and whose changes collide
  before resolving anything. When in doubt, keep both people's work.
- Commit small and often, and push the branch at the end of every session, so
  work never sits only on one laptop.

## 3. Testing — real phones are the real test
- `npm run build` passing is necessary but **not sufficient**, especially for
  layout/UI changes. Emulators and code review have repeatedly missed real
  mobile bugs (see the fire-pit playtest in the DEV_PLAN).
- For UI changes, run the dev server (`bash start.sh`; backend on port 3009,
  Vite on 5174) and ask the person to test on their phone. Dre reaches his
  laptop over Tailscale, and Chad should use his own laptop's
  Tailscale/LAN address. Expect a few rounds of screenshot, fix, and re-test.
- **Ship without waiting for a phone test, but be honest about it.** Don't block
  progress waiting for on-device testing. Mark the work shipped and explicitly
  flag what is still unverified. Only call something "device-confirmed" when a
  person has said in the conversation that they tested it on a real device.
  Never infer or assume a test passed. Say *how* something was checked
  (build, scripted socket test, curl against production) versus a real-device result.

## 4. End of every session — leave a handoff
The other person's Claude starts with none of your context. Before ending:
1. Update the status marker on any DEV_PLAN session you touched.
2. Append a dated entry to the DEV_PLAN **Delivery Log** with who worked
   (Dre/Chad), what shipped, what was verified and how, and what's open next.
3. Commit and push (on the branch).

Both people add to the Delivery Log, so to avoid conflicts, only **append** new
entries at the bottom and don't rewrite each other's entries.

## 5. Secrets and privacy
- `.env` files (AudD key, Spotify credentials, etc.) are gitignored and must
  **never** be committed, pasted into issues/PRs, or printed in output. Keys
  are shared person-to-person privately (e.g. via a password manager), never
  through git, email, or chat.
- Railway environment variables are production config. Don't change them
  without the person explicitly asking.
- Screenshots used to show bugs: crop out personal info (keyboard autofill
  bars with card numbers, notifications) before saving them anywhere in the
  repo. `docs/` is gitignored for local scratch screenshots.
- Before any `git add`, check `git status` and add specific files, never
  `git add -A` / `git add .` blindly.

## 6. Current context worth knowing
- Public beta target is **~June 2027** (postponed from December 2026 on
  2026-11-27). Scope is unchanged, only the deadline relaxed.
- Music detection is **AudD only** for the public/phone-first build (Spotify's
  terms ban games, so Spotify stays family-only behind `SPOTIFY_ENABLED`). See
  `MUSIC_SOURCE_ASSESSMENT_pandora-bingo.md` and the DEV_PLAN Delivery Log.
- No database exists. Durable storage is the Railway `/data` volume via
  `server/dataDir.js`.
