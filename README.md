# cc-wrap

An unofficial year in review for Claude Code, made from the history already on your computer.

It makes a still share card and a 60-second video.

## Run it

You need Node 22.18 or newer, and FFmpeg for the video (`brew install ffmpeg` on a Mac).

```bash
npm run setup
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

## Captions written by Claude

The video has built-in captions. To let Claude write its own version of ten of them:

```bash
npm start -- --ai-captions --tone dry
```

The tone can be `warm`, `dry` or `hype`. This uses the `claude` command and your own login, so it counts towards your
plan. Every line is checked before it is used, and a line that fails is replaced by the built-in one.

The captions are saved in `output/captions.json`. You can edit them and make the video again. They only work with the
stats they were written for, because the lines contain numbers:

```bash
npm start -- video --stats output/stats.json --captions output/captions.json
```

## Run the card in a container

The container reads one `stats.json` and draws `card.png`. It can't see your Claude Code history, your
repositories or your AWS login, and it has no network access. You need Docker.

Build the image:

```bash
docker build -t cc-wrap .
```

Draw a card from the made-up demo stats:

```bash
mkdir -p output/container
```

```bash
docker run --rm \
  --network none \
  --read-only \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" \
  -v "$PWD/fixtures/demo.json:/in/stats.json:ro" \
  -v "$PWD/output/container:/out" \
  cc-wrap card --stats /in/stats.json --out /out
```

The card is saved to `output/container/card.png`.

To use your own stats, run `npm start` first. That part reads your history, so it runs outside the container
and needs Node (see "Run it"). Then use the same command, but replace `fixtures/demo.json` with
`output/stats.json`.

The network is off because drawing a card doesn't need it, and without it the container can't send your
stats anywhere.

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

Nothing by default. With `--ai-captions`, Claude receives your totals, names the video may show, such as models and tools,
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

MIT. The bundled fonts are under the SIL Open Font License, and resvg-js is under MPL-2.0.

Not affiliated with or endorsed by Anthropic.
