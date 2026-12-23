# cc-wrap

An unofficial year in review for Claude Code, made from the history already on your computer.

It makes a still share card and a 60-second video.

## Run it with Docker

This is the easy way. You need a Mac with Apple silicon, and [OrbStack](https://orbstack.dev) or
[Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running. You don't need Node or FFmpeg.

Download the script:

```bash
curl -fsSLO https://raw.githubusercontent.com/jaycp30/cc-wrap/main/run.sh
```

Then run it. Don't pipe it straight into bash, because it asks you questions:

```bash
bash run.sh
```

It asks two questions: which repositories from your Claude Code history it may read, and whether Claude may write the
captions. Then it writes `stats.json`, `card.png` and `video.mp4` to a new folder, `cc-wrap-output/`, and opens a page on
your computer that shows them. The first run also downloads the app, which is about 460 MB and takes 1.8 GB of disk
space. After that the video takes a few minutes. For the stats and card only, use `bash run.sh --no-video`.
`bash run.sh --help` lists every option.

If you clone the repository and run `./run.sh` there, it builds the app from the code instead of downloading it, and
writes to `output/`.

You don't have to log in to anything. Commits are counted from the repositories on your computer, not from GitHub. The
captions come from the `claude` command you already use. The script runs it outside the container, so your Claude login
never goes in.

The app can't send your data anywhere, because its container has no network. It can only read what the script shares:

- your Claude Code history (`~/.claude/projects` and `stats-cache.json`)
- the `.git` folder of each repository you agree to. That holds everything you committed, staged or stashed, but not
  your other changes, or ignored files such as `.env`. It also holds that repository's git settings, and some people have
  a token saved there.
- your git settings, to know which commits are yours
- your alias file, if you made one (see "Hide client names")
- from Codex, opencode and Kiro, only model names, times and token counts, in a copy without your messages or logins.
  `--claude-only` leaves out all three.

All of it is read-only. The app can only write to that results folder, and to a temporary folder for the caption request.

The page runs in a second container that gets the finished card and video and nothing else. Only your computer can open it.

If you leave out a repository, its commits aren't counted, and its subfolders may count as separate projects. Its
submodules and linked worktrees are left out with it.

The first time, macOS may ask whether OrbStack or Docker can open a folder such as Documents or Downloads. Choose Allow. Until you
answer, the app waits at "Reading transcripts" and looks stuck. You can change your answer later in System Settings,
under Privacy & Security, Files and Folders.

## Run it with Node

This is faster, and it can also count Amazon Bedrock calls. You need Node 22.18 or newer, and FFmpeg for
the video (`brew install ffmpeg` on a Mac).

```bash
npm run setup
```

```bash
npm start
```

This writes `stats.json`, `card.png` and `video.mp4` to `output/`. The video takes about a minute. The first time, the
renderer may also download a browser to draw with.

If you only want the card, run `npm ci` instead of the setup, and `npm start -- --no-video`. To see every option, run
`npm start -- --help`.

To make the video again from saved stats:

```bash
npm start -- video --stats output/stats.json
```

The music is written in code (`video/shared/score.js`), so it has no licence to worry about and its beat always lands on
the scene changes. The story also works on mute.

To see the results on a page, run `npm start -- show`.

## Captions written by Claude

The video has built-in captions, and Claude can write its own version of ten of them. `./run.sh` asks if you want that.
With Node, you turn it on:

```bash
npm start -- --ai-captions --tone dry
```

The tone can be `warm`, `dry` or `hype`. This uses the `claude` command and your own login, so it counts towards your
plan. Every line is checked before it is used, and a line that fails is replaced by the built-in one.

The captions are saved in `output/captions.json`, so you can make the video again without asking Claude. They only work
with the stats they were written for, because the lines contain numbers:

```bash
npm start -- video --stats output/stats.json --captions output/captions.json
```

## Hide client names

Projects appear as "Project 1", "Project 2" and so on unless you name them. To choose the labels,
create `~/.config/cc-wrap/aliases.json`:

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

Well-known public skills and MCP servers, such as `docx` and GitHub, are shown by name, and so are the sub-agents
built into Claude Code. Any other appears as "Private skill 1", "Private MCP 1" or "Private sub-agent 1", because
those names often mention a client. After each run, the app lists the hidden names in your terminal so you can decide.

Keep this file out of any repository, because it holds the real names.

## What leaves your computer

Nothing, unless you let Claude write the captions. Then Claude receives your totals, names the video may show, such as models and tools,
and the built-in captions. It never sees transcripts, code, folder names or hidden names.

`stats.json` holds only numbers, dates, names of public models, tools, skills,
MCP servers and sub-agents, your aliases, and any names you chose to show. With `--bedrock-region`, the app asks
your own AWS account for call counts. That uses the AWS CLI and your login, and CloudWatch may charge a small amount.

## Where the numbers come from

| Number | Source |
|---|---|
| Days, sessions, tokens, models | `~/.claude/projects`, counting each reply once |
| Older days | `~/.claude/stats-cache.json`, which has no token detail |
| Commits | Your local git repositories: your commits that name Claude as co-author, or that Claude made in a session |
| Pull requests | Links recorded in Claude Code sessions |
| Other models | Codex, opencode and Kiro history on this computer, and optionally Amazon Bedrock |

Claude Code deletes transcripts after 30 days by default. To keep more, raise `cleanupPeriodDays`
in its settings.

## Licence

MIT. The bundled fonts are under the SIL Open Font License, and resvg-js is under MPL-2.0. The Docker image contains more
of other people's software, which [THIRD-PARTY.md](THIRD-PARTY.md) lists with their licences.

Not affiliated with or endorsed by Anthropic.
