# Getting started on Pandora Bingo (Windows)

This guide is for a new collaborator (written for Chad) setting up on a
**Windows** computer, with no programming setup experience needed. Do the
parts in order. Each part says what it's for, then gives the steps.

**Once Claude Code is installed (Part 4), it can do the rest for you.** You
can open Claude in the project folder and say: *"Read CONTRIBUTING.md and help
me finish setting up."* It will run the commands and explain each one. You
still have to create accounts and click through installers yourself.

How to read the commands below:
- Each grey box is **one command**. Copy it, paste it into the window named
  in the step, and press **Enter**.
- Wait for each command to finish (the cursor comes back) before the next.
- A window that says "PowerShell" is fine for everything in this guide.
  To open one: press the **Windows key**, type `PowerShell`, press **Enter**.

---

## Part 1. Accounts (already done for Chad)

Nothing to do here, just know what you'll sign in with later:

- **GitHub:** your account `chillyc76` is already a collaborator on the
  project, so you can upload changes to it.
- **Claude:** your paid Claude account is what Claude Code signs in with.
- **Spotify:** Dre has added your Spotify account to the game's Spotify app,
  so you can connect Spotify on the live site and on your own computer.

---

## Part 2. Install Git (the tool that tracks changes)

1. Open PowerShell (Windows key, type `PowerShell`, Enter).
2. Install Git:

   ```powershell
   winget install --id Git.Git -e --source winget
   ```

   If it asks you to agree to terms, type **Y** and press Enter.
   If `winget` isn't recognised, download the installer from
   <https://git-scm.com/download/win> instead and run it. **Keep every option at
   its default**; just click Next until it finishes.
3. **Close PowerShell and open a new one** (new installs only show up in new
   windows).
4. Check it worked. This should print a version number:

   ```powershell
   git --version
   ```

5. Tell Git your name (replace with your own, keep the quotes):

   ```powershell
   git config --global user.name "Your Name"
   ```

6. Tell Git your email. Use the same email as your GitHub account:

   ```powershell
   git config --global user.email "you@example.com"
   ```

---

## Part 3. Install Node.js (runs the app) and the GitHub CLI

1. Go to <https://nodejs.org/en/download>.
2. Pick **version 22** (the "v22.x" LTS line, which is what Dre uses), choose
   **Windows Installer (.msi)**, download and run it. Keep the defaults. If it
   offers to install "Tools for Native Modules", you can leave that unticked.
3. Install the GitHub CLI (lets you sign in to GitHub and open pull requests
   from the command line):

   ```powershell
   winget install --id GitHub.cli -e --source winget
   ```

   (Without winget: download from <https://cli.github.com> and run it.)
4. **Close PowerShell and open a new one.**
5. Check Node. It should print `v22.` something:

   ```powershell
   node --version
   ```

6. Sign in to GitHub:

   ```powershell
   gh auth login
   ```

   Answer the questions with the arrow keys and Enter:
   - Where do you use GitHub? → **GitHub.com**
   - Preferred protocol? → **HTTPS**
   - Authenticate Git with your GitHub credentials? → **Yes**
   - How would you like to authenticate? → **Login with a web browser**

   It shows a one-time code. Press Enter, paste the code in the browser page
   that opens, and approve.

---

## Part 4. Install Claude Code

1. In PowerShell, run:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

   (If that fails, follow the Windows steps at
   <https://code.claude.com/docs/en/setup>.)
2. Close PowerShell and open a new one.
3. Check it installed:

   ```powershell
   claude --version
   ```

You'll start Claude in Part 6, after the project is downloaded. The first time
it runs, it opens a browser: log in with your paid Claude account.

---

## Part 5. Download the project

1. Go to your home folder:

   ```powershell
   cd $HOME
   ```

2. Make a folder for projects (skip if you already have one):

   ```powershell
   mkdir projects
   ```

3. Go into it:

   ```powershell
   cd projects
   ```

4. Download (clone) the project:

   ```powershell
   gh repo clone bradyjaysmith-dre/pandora-bingo
   ```

5. Go into the project folder. **Every command from here on runs inside this
   folder**:

   ```powershell
   cd pandora-bingo
   ```

6. Install the app's building blocks (takes a minute or two; warnings are
   normal):

   ```powershell
   npm run install:all
   ```

   If PowerShell says *"running scripts is disabled on this system"*, run this
   once, answer **Y**, then retry the line above:

   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

7. Create your settings file by copying the template:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

   **The app works with this file left as-is.** Without keys it uses Manual
   "mark as played" mode, which is enough for most work. See Part 9 to add
   keys later.

---

## Part 6. Run the app

The app has two halves that run at the same time, each in its own window:
the **server** (game logic) and the **client** (the web page).

1. In your current PowerShell window (inside `pandora-bingo`), start the
   server:

   ```powershell
   npm run server
   ```

   When it says `Pandora Bingo server running on port 3009`, it's up. Leave
   this window open.
   If Windows asks whether to allow Node.js on networks, tick **Private
   networks** and click **Allow** (that's what lets your phone connect later).
2. Open a **second** PowerShell window and go to the project folder:

   ```powershell
   cd $HOME\projects\pandora-bingo
   ```

3. Start the client:

   ```powershell
   npm run client
   ```

4. Open <http://localhost:5174> in your web browser. You should see the game.
   Changes you make to the code show up after saving (refresh the page if
   needed; restart the server window for server changes).
5. **To stop:** click into each window and press **Ctrl + C**. If it asks
   "Terminate batch job (Y/N)?", type **Y** and press Enter.

Next time, you only need Part 6: two windows, `npm run server` in one,
`npm run client` in the other.

### Start Claude Code

Open a third PowerShell window and run these two commands:

```powershell
cd $HOME\projects\pandora-bingo
```

```powershell
claude
```

Claude reads the project's `CLAUDE.md` automatically, which tells it how
Dre and you work together. A good first message: *"I'm Chad, I'm new. Read
CONTRIBUTING.md and DEV_PLAN_pandora-bingo.md and tell me where things
stand."*

### Linux-only files you can ignore

- **`start.sh`** is Dre's one-command launcher for Linux. On Windows use the
  two windows above instead (`npm run dev` calls `start.sh`, so skip that one
  too).
- **`archive.sh`** is Dre's personal snapshot script. Not needed.
- Some docs mention paths like `/tmp/pandora.log` or `~/projects/...`. Those
  are Dre's Linux paths. Yours is `C:\Users\<you>\projects\pandora-bingo`.

---

## Part 7. Making a change: branch, then pull request

**The most important rule: `main` is the live game.** Anything that lands on
`main` goes straight to <https://pandora-bingo.up.railway.app> within minutes,
and restarts the server, which ends any games in progress. So nobody changes
`main` directly. Instead:

- you make a **branch** (your own copy to work on),
- you open a **pull request** ("PR": a request to add your branch to `main`),
- the other person looks it over and approves, then it's merged.

**Easiest way: ask Claude.** Say *"start a branch for X"*, and when you're done,
*"commit this and open a PR"*. Claude does the git commands and explains
them. The commands below are what it runs, so you know what's happening.

1. Start from the latest version of `main`:

   ```powershell
   git checkout main
   ```

   ```powershell
   git pull
   ```

2. Make a branch. Name it `feature/` or `fix/` plus a short description:

   ```powershell
   git checkout -b feature/my-change
   ```

3. Make your changes and test them (Part 6).
4. See what changed:

   ```powershell
   git status
   ```

5. Add the specific files you changed, by name (never `git add .` without
   checking `git status` first, so nothing private sneaks in):

   ```powershell
   git add client/src/components/HomeScreen.jsx
   ```

6. Save a snapshot (a "commit") with a short note:

   ```powershell
   git commit -m "Describe what you changed"
   ```

7. Upload your branch to GitHub:

   ```powershell
   git push -u origin feature/my-change
   ```

8. Open the pull request. It asks for a title and description: say what you
   changed, how you tested it, and what still needs testing on a phone:

   ```powershell
   gh pr create
   ```

9. Send Dre the link it prints. **Don't merge your own PR** unless you've
   both agreed to. Dre merges after reviewing.

At the end of each session, also add a dated note to the bottom of the
**Delivery Log** in `DEV_PLAN_pandora-bingo.md` (who, what you did, how you
tested it, what's next). Claude knows to do this.

**Never** use `git push --force`, `git reset --hard`, or delete someone else's
branch. If git ever seems to need one of those, stop and message Dre.

---

## Part 8. Testing on your phone

This is a phone-first game, and many bugs only show up on a real phone.

1. Have the app running (Part 6). Your phone must be on the **same Wi-Fi**
   as your computer (or both on Tailscale).
2. Find your computer's address:

   ```powershell
   ipconfig
   ```

   Look for **IPv4 Address** under your Wi-Fi adapter, like `192.168.1.23`.
3. On your phone's browser, open `http://<that address>:5174`, for example
   `http://192.168.1.23:5174`.

Good to know:
- If the phone can't connect, the Windows firewall is the usual cause. Make
  sure Node.js was allowed on **Private networks** (Part 6) and that your
  Wi-Fi is set to *Private* in Windows network settings.
- **The microphone only works on `https://` sites or on `localhost`.** So
  song recognition by mic won't work on the phone against your computer.
  Test mic features in your computer's own browser at `http://localhost:5174`,
  or on the live site after a merge. Everything else works from the phone.
- If the app looks tiny or desktop-sized on an Android phone, Chrome's
  "Request desktop site" setting is on for this site. See
  `README_pandora-bingo.md` → PWA Troubleshooting.

---

## Part 9. Optional keys (add later, only if you need them)

Keys go in `server\.env` (open it in any text editor, such as Notepad or VS
Code). Every setting is explained inside `server\.env.example`. After editing,
stop and restart the server window.

**Never put keys in a commit, a PR, an issue, or a chat/email.** `server\.env`
is already set up so git ignores it. Share keys only through a password
manager.

| Setting | What it unlocks | Where to get it |
| --- | --- | --- |
| `AUDD_API_KEY` | Song recognition by microphone | **Get your own** at <https://audd.io>. Without a key you get a couple of free tries a day; the paid tier is about $5/month. Your own key keeps your testing from using up the live game's monthly allowance, which Dre pays for. Or ask Dre to share his through the password manager. |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Spotify as a music source (family games only, never public) | **From Dre**, through the password manager. These belong to the game's Spotify app, which already allows your Spotify account. |
| `ADMIN_TOKEN`, `FEEDBACK_ADMIN_KEY` | Admin pages | Not needed. Locally, make up any random text if you want them. |

You **don't** need access to Railway (the hosting site). Merged PRs deploy
automatically.

### Using Spotify on your computer

1. Put the two Spotify values from Dre into `server\.env`. Leave
   `SPOTIFY_REDIRECT_URI` as it is.
2. Spotify's login always sends you back to `http://127.0.0.1:3009`, the
   server's own address, not the `5174` page you normally use. That address
   shows the **built** version of the app, so build it first:

   ```powershell
   npm run build
   ```

3. Start the server (`npm run server`). You don't need the client window for
   this.
4. Open <http://127.0.0.1:3009> on the same computer (not your phone),
   start a game as host, and connect Spotify there.
5. After changing client code, run `npm run build` again to see the change on
   `3009`.

Skipping or controlling songs from the app needs Spotify Premium.

On the live site (<https://pandora-bingo.up.railway.app>) Spotify works with
no setup: just connect when hosting.

---

## Where things are in the code

| Path | What |
| --- | --- |
| `server/index.js` | Server: all web routes and real-time game events |
| `server/game.js` | Game rules, modes, scoring, song matching |
| `server/audd.js`, `server/audd-usage.js` | Mic song recognition and its monthly budget |
| `server/spotify.js` | Spotify login and now-playing |
| `server/bingo-pools.js` | Bingo Night theme song lists |
| `client/src/App.jsx` | Top level of the web page |
| `client/src/components/` | Screens: Home, Lobby, Pick, Game, End, BingoNight |
| `client/src/theme.css`, `client/src/theme.js` | Colours and skins |
| `CLAUDE.md` | Rules both people's Claudes follow |
| `DEV_PLAN_pandora-bingo.md` | Status, plan, and the Delivery Log |
| `pandora-bingo-CLAUDE.md` | Architecture notes and known issues |
| `README_pandora-bingo.md` | Features, game rules, history |

Before opening a PR, Claude should also check the production build passes:

```powershell
npm run build
```
