# Getting started on Pandora Bingo

For a new collaborator (written for Chad) who's setting up on their own
computer with their own Claude Code. You can hand this whole file to Claude
and say "set me up". It can do every step except making accounts and keys.

The rules both people's Claudes follow (branches, PRs, testing, handoffs) are
in [`CLAUDE.md`](./CLAUDE.md). Status and the plan are in
[`DEV_PLAN_pandora-bingo.md`](./DEV_PLAN_pandora-bingo.md).

---

## 1. What you need installed

| Tool | Version | Notes |
| --- | --- | --- |
| **git** | any recent | |
| **Node.js** | **22 LTS** (18+ works) | Dre runs v22. [nvm](https://github.com/nvm-sh/nvm) makes switching easy: `nvm install 22` |
| **npm** | comes with Node | |
| **GitHub CLI** (`gh`) | any recent | For opening PRs. Run `gh auth login` once. |
| **Claude Code** | latest | Run it from inside the repo folder so it picks up `CLAUDE.md`. |

No database, Docker, or Python needed. Game state lives in memory, and the
few saved files are plain JSON.

## 2. Get the code

You need write access to `bradyjaysmith-dre/pandora-bingo` (Dre adds you as
a collaborator, then you accept the email invite). Then:

```bash
git clone git@github.com:bradyjaysmith-dre/pandora-bingo.git
# or, without an SSH key set up on GitHub:
# gh repo clone bradyjaysmith-dre/pandora-bingo
cd pandora-bingo
npm run install:all      # installs server/ and client/ dependencies
```

## 3. Settings file (`server/.env`)

```bash
cp server/.env.example server/.env
```

**The app runs with this file left blank.** With no keys it uses Manual
"mark as played" mode, which is enough for most UI and game-logic work. Add
keys only when you need the feature they unlock. Every variable is explained
in [`server/.env.example`](./server/.env.example).

`server/.env` is gitignored. Never commit it, paste it into an issue or PR,
or send keys by chat or email. Share keys through a password manager.

### Which keys, and where they come from

| Variable | Needed for | Where to get it |
| --- | --- | --- |
| `AUDD_API_KEY` | Mic song recognition (the main music source) | **Get your own** at [audd.io](https://audd.io): free keyless mode works for a couple of tries a day; the paid Starter tier is about $5/month. Using your own key keeps your testing from using up production's monthly quota, which Dre pays for. If you'd rather use Dre's, ask him to share it via the password manager. |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Spotify music source (family-only, never public) | **Make your own** Spotify developer app (steps below). Free, takes 5 minutes. |
| `SPOTIFY_REDIRECT_URI` | Spotify login | Leave as `http://127.0.0.1:3009/auth/spotify/callback`. |
| `ADMIN_TOKEN`, `FEEDBACK_ADMIN_KEY` | Admin log / feedback pages | Optional. Locally, make up any random string. |

You **don't** need Railway access to develop. Production deploys
automatically when a PR is merged into `main`.

### Making your own Spotify developer app (optional)

1. Go to <https://developer.spotify.com/dashboard>, log in with your Spotify
   account, and click **Create app**.
2. Any name and description. **Redirect URI:**
   `http://127.0.0.1:3009/auth/spotify/callback` (exactly that, with
   `127.0.0.1`, not `localhost`). Tick **Web API**.
3. Open the app's **Settings** and copy the Client ID and Client secret into
   `server/.env`.
4. New apps are in Development mode, which only lets listed accounts log in.
   As the owner you're allowed. To let someone else connect their Spotify to
   your local copy, add them under **User Management**.

Skipping or controlling songs from the app needs Spotify Premium.

**Spotify on the live site** (`pandora-bingo.up.railway.app`) uses **Dre's**
Spotify app, not yours. To host a live game with Spotify, Dre has to add your
Spotify account's email to his app's User Management list.

## 4. Run it

```bash
bash start.sh          # backend on :3009, Vite dev server on :5174
bash start.sh logs     # follow the log
bash start.sh stop     # stop both
```

Open <http://localhost:5174>. Code changes reload automatically (frontend
instantly, backend on restart).

**If `start.sh` doesn't work on your system** (it's written for Linux/macOS;
on Windows use WSL or Git Bash), run the two halves in two terminals instead:

```bash
cd server && node index.js            # terminal 1
cd client && npx vite                 # terminal 2
```

Before opening a PR, make sure the production build passes:

```bash
npm run build
```

There are no automated tests. A passing build is required but not enough:
see "Testing on a phone".

## 5. Testing on a phone

This is a phone-first game, and many bugs only show up on a real phone.

- **Same Wi-Fi or Tailscale:** find your computer's address (`ip addr`,
  `ifconfig`, or the Tailscale app) and open `http://<that-address>:5174` on
  your phone.
- **The mic only works over HTTPS or on `localhost`.** Browsers block the
  microphone on a plain `http://192.168...` address, so AudD mic detection
  can't be tested on a phone against your local copy. Test mic features on
  the laptop's own browser at `http://localhost:5174`, or on the live site
  after a merge. Manual mode and everything else works fine from the phone.
- **Connect Spotify from the computer's own browser,** not the phone,
  because the login redirect returns to `127.0.0.1`.
- If the app looks tiny or desktop-width on an Android phone, Chrome's
  per-site "Request desktop site" is on. See `README_pandora-bingo.md` →
  PWA Troubleshooting.

Saved data from local games (`leaderboard.json`, `feedback.json`,
`pick-stats.json`, `audd-usage.json`, `logs/`) is written into `server/` and
is gitignored.

## 6. How we work: branches and pull requests

**`main` is live.** Every push to `main` deploys to production on Railway
and restarts the server, which ends any games in progress. So:

1. **Start of session:** `git checkout main && git pull`. Read
   `DEV_PLAN_pandora-bingo.md`. Check `gh pr list` / `gh issue list` to see
   what the other person is working on.
2. **Make a branch** for each piece of work: `feature/<short-name>` or
   `fix/<short-name>`.
3. **Commit small and often** on that branch. Before `git add`, check
   `git status` and add specific files. Never `git add -A` / `git add .`
   without looking first.
4. **Push the branch and open a PR** (`gh pr create`). Say what changed, how
   you checked it (build, phone, etc.), and what still needs a phone test.
5. **The other person reviews and approves**, then it's merged. Don't merge
   your own PR unless you've agreed to.
6. **End of session:** append a dated entry to the bottom of the DEV_PLAN
   **Delivery Log** (who, what shipped, how it was checked, what's next),
   commit, and push the branch.

Never force-push, `git reset --hard`, rebase a shared branch, or delete the
other person's branch. If git seems to need one of those, stop and talk it
over.

## 7. Where things are

| Path | What |
| --- | --- |
| `server/index.js` | Express + Socket.io server, all routes and socket events |
| `server/game.js` | Game rules, modes, scoring, matching |
| `server/audd.js`, `server/audd-usage.js` | AudD recognition proxy and monthly budget guard |
| `server/spotify.js` | Spotify OAuth and polling |
| `server/bingo-pools.js` | Bingo Night theme song pools |
| `client/src/App.jsx` | Top-level client screens |
| `client/src/components/` | Screens: Home, Lobby, Pick, Game, End, BingoNight |
| `client/src/theme.css`, `client/src/theme.js` | Skins and colour tokens |
| `pandora-bingo-CLAUDE.md` | Architecture notes and known issues |
| `README_pandora-bingo.md` | Features, game rules, changelog |
