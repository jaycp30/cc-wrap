# cc-wrap

Your year in Claude Code as a share card and a 60-second video, made from the history already on your computer.

Unofficial. Not affiliated with or endorsed by Anthropic.

## Run it with Docker

You need a Mac with Apple silicon and either [OrbStack](https://orbstack.dev) or
[Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running.

```bash
curl -fsSLO https://raw.githubusercontent.com/jaycp30/cc-wrap/v0.3.1/run.sh
```

```bash
bash run.sh
```

Don't pipe the script straight into bash. It asks which repositories it may read and whether Claude may write the
captions, so it needs your keyboard.

Your card comes first, and a page opens. Pick a design and music there, and the app makes your video, which takes a few
minutes. The results go to a new folder called `cc-wrap-output`: `stats.json`, `card.png` and `video.mp4`.

The first run downloads about 480 MB, which takes 1.8 GB of disk space. If you only want the card, use
`bash run.sh --no-video`. `bash run.sh --help` lists the other options.

The image is public on Amazon ECR: [gallery.ecr.aws/h1s5q4n8/cc-wrap](https://gallery.ecr.aws/h1s5q4n8/cc-wrap). `run.sh`
downloads the exact image it was released with, so you don't need to pull it or have an AWS account. For a newer version,
download `run.sh` again.

### Designs and music

| Designs | Music |
|---|---|
| `pink`, `arcade`, `flyer`, `mint`, `sunny`, `cinematic`, `anime`, `chronicle` | `punk-10`, `punk-8`, `punk-4`, `8bit-8`, `8bit-1`, `8bit-4`, `techno-7`, `techno-4`, `techno-9`, `pop-2`, `pop-3`, `march-1`, `march-3`, `original` |

`cinematic` is a 3D film, `anime` is a painted one, and `chronicle` is a small tiled world on old paper. They take 4 to
8 minutes to make, longer than the others.

You can hear each song on the page before you choose, and make as many mixes as you like. A new song for a design you
already made takes seconds. `video.mp4` is always the last mix, so save the ones you want to keep from the page.

"Surprise me" writes a new pop-punk, 8-bit, Tokyo techno, anime pop or fantasy march song. Every song has a number, and
the same number always gives the same song. To get one again, or to skip the page:

```bash
bash run.sh --design arcade --music punk-4821 --no-page
```

If macOS asks whether OrbStack or Docker can open a folder such as Documents or Downloads, choose Allow. Until you answer,
the app looks stuck at "Reading transcripts". You can change your answer in System Settings, under Privacy & Security,
Files and Folders.

If you clone the repository and run `./run.sh` there, it builds the app from the code and writes to `output/`.

### Where your projects can be

Anywhere on your Mac. Claude Code records the folder of every session, so the app looks for your repositories there and
lists them before it reads any.

- If you moved, renamed or deleted a project, its sessions and tokens still count, but its commits usually don't.
- A folder without git has no commits to count. Everything else works.
- Work in a temporary folder such as `/tmp` counts towards sessions and tokens, but not towards projects or commits.
- If your Claude Code history isn't in `~/.claude`, set `CLAUDE_CONFIG_DIR` to its folder before you run the script.

Docker Desktop can only read folders on its file sharing list, which includes `/Users` and `/Volumes` by default. If you
see "Mounts denied", add your folder in its settings, under Resources, File sharing. You can also run the script again and
type that repository's number to leave it out.

### What it can read

You don't log in to anything. The app counts commits from the repositories on your computer, and the captions come from
your own `claude` command, which runs outside the container. Your Claude login never goes in.

The container that reads your data has no network. It gets read-only access to:

- your Claude Code history (`~/.claude/projects` and `stats-cache.json`)
- the `.git` folder of each repository you agree to, which holds everything you committed, staged or stashed. Your other
  changes and ignored files such as `.env` stay out. The folder also holds that repository's git settings, and some people
  have a token saved there.
- your git settings, to know which commits are yours
- your alias file, if you made one (see "Hide client names")
- model names, times and token counts from Codex, opencode and Kiro, copied without your messages or logins. Use
  `--claude-only` to leave these out.

It can write to the results folder and to a temporary folder for the caption request.

The page runs in a second container. That one has a network, because your browser has to reach it, but it gets only the
card and the video, never your history. It can't start anything itself. It writes down the names of the design and song you
picked, `run.sh` checks them, and the video is made in the container without a network. Nobody can open the page from
another computer, and other websites can't press its buttons.

If you leave out a repository, its commits aren't counted, and its subfolders may count as separate projects. Its
submodules and linked worktrees are left out too. A repository whose `.git` is a link to another folder is always left out.

## Run it with Node

This is faster and can also count Amazon Bedrock calls. You need Node 22.18 or newer, and FFmpeg for the video
(`brew install ffmpeg` on a Mac).

```bash
npm run setup
```

```bash
npm start
```

The results go to `output/`. The video takes about a minute. The renderer may download a browser the first time.

If you only want the card, run `npm ci` instead of the setup, then `npm start -- --no-video`. `npm start -- --help` lists
every option, and `npm start -- show` puts the results on a page at `localhost`.

To make the video again from saved stats:

```bash
npm start -- video --stats output/stats.json
```

Add `--design` and `--music` to change the mix. The page with the buttons only comes with `run.sh`.

The music is calculated by the code in `video/shared/music`, without recordings or samples, and puts a beat on every scene
change. The video also makes sense with the sound off.

## Captions written by Claude

The video comes with captions, and Claude can rewrite ten of them. `run.sh` asks if you want that. With Node, you turn it
on:

```bash
npm start -- --ai-captions --tone dry
```

The tone can be `warm`, `dry` or `hype`. It uses your own Claude login and counts towards your plan. The app checks every
line and goes back to its own if one fails.

Claude's captions are saved in `output/captions.json`, so you can make the video again without asking. The lines contain
numbers, so they only work with the stats they were written for:

```bash
npm start -- video --stats output/stats.json --captions output/captions.json
```

## Hide client names

Projects appear as "Project 1", "Project 2" and so on unless you name them. To choose the labels, create
`~/.config/cc-wrap/aliases.json`:

```json
{
  "aliases": [
    { "alias": "client-xyz", "folders": ["~/work/acme"], "names": ["Acme Corp"] },
    { "alias": "my-app", "folders": ["~/code/my-app"] }
  ],
  "myEmails": []
}
```

- `folders`: every project inside them gets the alias.
- `names`: if one appears in anything about to be exported, the export stops.
- `caseSensitive`: set to `true` for a name that is also an ordinary word.
- `myEmails`: other git addresses you commit with.
- `showNames`: skills, MCP servers and sub-agents you agree to show, as `"real name": "label"`.

The app shows well-known public skills and MCP servers by name, such as `docx` and GitHub, and the sub-agents built into
Claude Code. Your own often mention a client, so they become "Private skill 1", "Private MCP 1" or "Private sub-agent 1".
After each run, your terminal lists the hidden names so you can decide which to show.

Keep this file out of any repository, because it holds the real names.

## What leaves your computer

Nothing, unless you let Claude write the captions. Claude then gets your totals, the built-in captions, and names the
video may show, such as models and tools. It never sees transcripts, code, folder names or hidden names.

`stats.json` holds numbers, dates, your aliases, and the names of public models, tools, skills, MCP servers and
sub-agents, plus any names you chose to show.

With `--bedrock-region`, the app asks your own AWS account for call counts, using the AWS CLI and your login. CloudWatch
may charge a small amount.

## Where the numbers come from

| Number | Source |
|---|---|
| Days, sessions, tokens, models | `~/.claude/projects`, counting each reply once |
| Older days | `~/.claude/stats-cache.json`, which has no token detail |
| Commits | Your local git repositories: your commits that name Claude as co-author, or that Claude made in a session |
| Pull requests | Links recorded in Claude Code sessions |
| Other models | Codex, opencode and Kiro history on this computer, and optionally Amazon Bedrock |

Claude Code deletes transcripts after 30 days by default. To keep more, raise `cleanupPeriodDays` in its settings.

## How it was made

| Job | What was used |
|---|---|
| Design, code, animation and music | Claude Opus 5.6 |
| Questioning the plan before any code | Three Claude Fable helpers: product, engineering and privacy |

The video was built mainly with the Claude Code skills `hyperframes`, `hyperframes-core` and `hyperframes-creative`, with
some guidance from `hyperframes-animation` and `hyperframes-cli`. `handoff-prompt` carried the work between sessions.

[HyperFrames](https://www.npmjs.com/package/hyperframes) turns web pages into video. In those pages, GSAP moves things and
Three.js draws the token dots. FFmpeg makes the MP4.

## What's in this repository

```text
cc-wrap/
├── run.sh            runs everything in Docker, and asks what it may read first
├── Dockerfile        builds the image
├── src/              reads your history, counts it, and makes the card and the page
│   └── sources/      Codex, opencode, Kiro and Amazon Bedrock
├── video/            the video
│   ├── zine/         the 13 scenes of the printed designs
│   ├── cinema/       the 13 scenes of the cinematic design, in 3D
│   ├── anime/        the 13 scenes of the anime design
│   ├── chronicle/    the 13 scenes of the chronicle design, in 3D
│   ├── shared/       captions, timing, designs and music
│   ├── stills/       pictures on the design buttons
│   └── scripts/      prepares the video files, pictures and song previews
├── test/             automated tests
├── fixtures/         made-up stats for a demo
├── scripts/          checks for private names before a push
├── prompts/          instructions given to Claude for the video and captions
└── docs/             a hands-on container exercise
```

The tests use made-up data. After `npm run setup`, run them with:

```bash
npm test
```

## Licence

MIT. The bundled fonts are under the SIL Open Font License, and resvg-js is under MPL-2.0. The Docker image contains more
third-party software, listed with its licences in [THIRD-PARTY.md](THIRD-PARTY.md).
