# Lab: package the app in a container and publish it to GitHub

You type everything here yourself. Each step has a goal, something to do, and a question to answer
before you move on. The finished files are at the bottom, for when you are stuck.

**What you are building:** an image that reads one `stats.json` and draws the card. It has no
network, no root user and no access to your history.

> This lab builds the first, card-only version. The `Dockerfile` in the repo now holds the whole app, video
> included, and `run.sh` runs it. Both grew out of the steps below, so do the lab in a copy of the project folder.

Run every command from the project folder.

## Step 1: do it the simple way first

**Goal:** see what a quick Dockerfile gets wrong.

Create a file called `Dockerfile`:

```dockerfile
FROM node:22
WORKDIR /app
COPY . .
RUN npm install
RUN npm run build
CMD ["node", "dist/cli.js", "--help"]
```

Build it, run it, then look inside:

```bash
docker build -t cc-wrap:naive .
```

```bash
docker run --rm cc-wrap:naive
```

```bash
docker images cc-wrap
```

```bash
docker run --rm cc-wrap:naive ls output
```

```bash
docker run --rm cc-wrap:naive id -un
```

It works, but it is over 1 GB, it runs as `root`, and `output` contains **your real stats**.

> **Question 1:** if you had pushed this image and then deleted `stats.json` in a later Dockerfile
> line, would people still be able to get the file? Why?

## Step 2: control what goes in

**Goal:** make a leak impossible, not just unlikely.

`docker build` sends the whole folder to the builder. A `.dockerignore` file limits that. Block
everything, then allow only what the build needs. Create `.dockerignore`:

```text
*
!package.json
!package-lock.json
!tsconfig.json
!src
!LICENSE
```

Rebuild with a new tag and look again:

```bash
docker build -t cc-wrap:ignore .
```

```bash
docker run --rm cc-wrap:ignore ls
```

`output` is gone.

> **Question 2:** why is "block everything, allow a few" safer than listing the files to block?

## Step 3: split building from running

**Goal:** ship only what is needed to run.

The compiler is needed to build but not to run. With two stages, the first one builds and the
second one copies just the results. Replace your `Dockerfile` using these hints:

1. Start with `FROM node:22-bookworm-slim AS build`.
2. Copy `package.json` and `package-lock.json`, then run `npm ci`.
3. After that, copy `tsconfig.json` and `src`.
4. Run the build, then remove the development packages with `npm prune --omit=dev`.
5. Begin the second stage with another `FROM node:22-bookworm-slim`.
6. Use `COPY --from=build` to bring over `package.json`, `node_modules` and `dist`.

Try it before you look at the answer below. Then build and compare sizes:

```bash
docker build -t cc-wrap:dev .
```

```bash
docker images cc-wrap
```

It should be roughly 250 MB instead of 1.2 GB.

Now add a blank line to `src/clock.ts` and build again. The `npm ci` step says `CACHED`.

> **Question 3:** what would happen to that cache if you copied `src` before running `npm ci`?

## Step 4: drop root and set the command

**Goal:** make the container behave like a command, with as little power as possible.

Add these near the end of the second stage:

```dockerfile
USER node
ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/cli.js"]
CMD ["--help"]
```

`ENTRYPOINT` is the program. `CMD` is the default argument, replaced by whatever you type after the
image name.

```bash
docker build -t cc-wrap:dev .
```

```bash
docker run --rm cc-wrap:dev
```

> **Question 4:** which of the two is replaced when you run
> `docker run cc-wrap:dev card --stats x.json`?

## Step 5: run it locked down

**Goal:** draw a card while giving the container almost nothing.

`fixtures/demo.json` holds made-up stats, so this is safe to share.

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
  cc-wrap:dev card --stats /in/stats.json --out /out
```

```bash
open output/container/card.png
```

| Option | What it does |
|---|---|
| `--network none` | No internet, so data cannot be sent anywhere |
| `--read-only` | The container cannot change its own files |
| `--cap-drop ALL` | Removes special Linux powers |
| `--security-opt no-new-privileges` | Stops a program from gaining more power |
| `--user` | Files it creates belong to you |
| `:ro` | The stats can be read but not changed |

Don't take the network claim on trust. Test it with and without the option:

```bash
docker run --rm --network none --entrypoint node cc-wrap:dev -e 'fetch("https://example.com").then(() => console.log("reached"), () => console.log("blocked"))'
```

```bash
docker run --rm --entrypoint node cc-wrap:dev -e 'fetch("https://example.com").then(() => console.log("reached"), () => console.log("blocked"))'
```

The first prints `blocked` and the second prints `reached`.

> **Question 5:** the full app reads your history, git and AWS login. Why does that part run on your
> Mac instead of in this container?

## Step 6: build for Intel as well

**Goal:** make it work on other people's computers.

Your Mac builds ARM images. Most cloud servers and many PCs use Intel (`amd64`).

```bash
docker build --platform linux/amd64 -t cc-wrap:amd64 .
```

```bash
docker run --rm --platform linux/amd64 cc-wrap:amd64
```

When we publish the image itself, one build command will make both and store them under one tag.

## Step 7: document it

**Goal:** a stranger can run it from your README alone.

Add a section called "Run the card in a container" to `README.md`, in your own words. Cover:

- what the container does, and what it cannot see
- the build command and the run command
- why the network is switched off

To test it, open a new terminal, follow only what you wrote, and fix whatever trips you up.

## Step 8: publish the code to GitHub

**Goal:** a public repo with nothing private in it.

You need the [GitHub CLI](https://cli.github.com), signed in to the account that will own the repo:

```bash
gh auth status
```

Create the local repo:

```bash
git init -b main
```

Every commit shows a name and email address to everyone. Check yours:

```bash
git config user.name; git config user.email
```

To change them for this repo only, use `git config user.name` and `git config user.email` followed by the
new value. GitHub gives you a private `noreply` address under Settings, Emails.

Check for client names, using the private alias list described in the README. Then run the tests. Both must pass:

```bash
npm run check:leaks
```

```bash
npm run typecheck && npm test
```

Read the list of files before you commit. You should **not** see `output`, `node_modules` or any
alias file:

```bash
git add -A && git status --short
```

```bash
git commit -m "Add stats extractor, alias guardrail, share card and container"
```

The next command makes the repo **public** and uploads your code:

```bash
gh repo create cc-wrap --public --source=. --remote=origin --push
```

Finally, block force-pushes and branch deletion. `gh` fills in `{owner}` and `{repo}` for you:

```bash
gh api --method POST "repos/{owner}/{repo}/rulesets" --input - <<'JSON'
{
  "name": "protect-main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/main"], "exclude": [] } },
  "rules": [{ "type": "deletion" }, { "type": "non_fast_forward" }]
}
JSON
```

> **Question 6:** `.gitignore` and `.dockerignore` both keep files out. Why do you need both?

## Clean up

The first image contains your real stats, so remove it:

```bash
docker rmi cc-wrap:naive cc-wrap:ignore cc-wrap:amd64
```

## Answer: the finished Dockerfile

<details>
<summary>Open this only after you have tried step 3 and step 4</summary>

```dockerfile
# Stage 1: has the compiler and everything needed to build. Thrown away afterwards.
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Dependencies change rarely, so they get their own layer. Editing src/ will not reinstall them.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Stage 2: only what is needed to run.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY LICENSE ./

# The base image already has this unprivileged user.
USER node

ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/cli.js"]
CMD ["--help"]
```

</details>
