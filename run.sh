#!/bin/bash
# Makes your year in Claude Code with Docker, so nothing else has to be installed.
#
#   ./run.sh                    stats and card, then a page where you pick a design and music for the video
#   ./run.sh --no-video         stats and card only, which is much faster
#   ./run.sh --year 2026        another year
#   ./run.sh --claude-only      leave out models used in other tools
#   ./run.sh --ai-captions      let Claude write the captions, without asking first
#   ./run.sh --no-ai-captions   use the built-in captions, without asking first
#   ./run.sh --tone dry         how Claude's captions sound: warm, dry or hype
#   ./run.sh --design arcade    how the video looks: pink, arcade, flyer, mint, sunny, cinematic, anime or chronicle
#   ./run.sh --music 8bit-8     original, random, or a style and song number, such as punk-10
#   ./run.sh --no-page          make the video straight away and don't open the page
set -euo pipefail
# In other languages, sort drops some Japanese, Chinese and Korean names.
export LC_ALL=C

HERE="$(cd "$(dirname "$0")" && pwd -P)"
if [ -f "$HERE/Dockerfile" ] && [ -f "$HERE/src/cli.ts" ] && [ -z "${CC_WRAP_IMAGE:-}" ]; then
  IMAGE=cc-wrap
  BUILD=yes
  OUT="$HERE/output"
else
  # The exact image this script was released with, so nobody can swap it later.
  IMAGE="${CC_WRAP_IMAGE:-public.ecr.aws/h1s5q4n8/cc-wrap@sha256:2ea4087e3e111c49413a774fc50cc3087d83f703150401db12d3a54fde1f41c5}"
  BUILD=no
  OUT="$(pwd -P)/cc-wrap-output"
fi
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

stop() { echo "$1" >&2; exit 1; }

# A piped script would answer its own questions.
[ -n "${BASH_SOURCE[0]:-}" ] || stop "Save this script first, and then run it: bash run.sh"

options=()
mix=()
tone=warm
captions=ask
video=yes
page=yes
while [ $# -gt 0 ]; do
  case "$1" in
    --no-video) video=no ;;
    --claude-only) options+=("$1") ;;
    --ai-captions) captions=yes ;;
    --no-ai-captions) captions=no ;;
    --no-page) page=no ;;
    --design|--music)
      [[ "${2:-}" =~ ^[a-z0-9][a-z0-9-]{0,19}$ ]] || stop "Add a name after $1. ./run.sh --help lists them."
      mix+=("$1" "$2"); shift ;;
    --tone)
      case "${2:-}" in warm|dry|hype) tone="$2" ;; *) stop "Add a tone: --tone warm, --tone dry or --tone hype." ;; esac
      shift ;;
    --year) [ $# -ge 2 ] || stop "Add a year, such as --year 2026."; options+=("$1" "$2"); shift ;;
    --help|-h) sed -n '2,/^set -e/s/^# \{0,1\}//p' "$0"; exit 0 ;;
    --bedrock-region) stop "$1 needs the internet and your login, and the container has neither. Use npm start for that." ;;
    *) stop "run.sh doesn't know \"$1\". Try ./run.sh --help. npm start has more options." ;;
  esac
  shift
done

[ "$video" = yes ] || captions=no

# uname says x86_64 under Rosetta.
[ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || stop "This only works on Macs with Apple silicon for now."
command -v docker >/dev/null || stop "Docker is missing. Install OrbStack or Docker Desktop, open it, and try again."
docker info >/dev/null 2>&1 || stop "Docker isn't running. Open OrbStack or Docker Desktop, whichever you use, and try again."
[ -d "$CLAUDE_DIR/projects" ] || stop "No Claude Code history was found in $CLAUDE_DIR."
[ ! -L "$OUT" ] || stop "$OUT is a link to another folder. Remove it, or run this script somewhere else."

work="$(mktemp -d)"
viewer=""
asking=""
clean_up() {
  [ -z "$asking" ] || kill "$asking" 2>/dev/null || true
  [ -z "$viewer" ] || docker stop -t 1 "$viewer" >/dev/null 2>&1 || true
  chmod -R u+rwX "$work" 2>/dev/null || true
  rm -rf "${work:?}"
}
trap clean_up EXIT
trap 'exit 130' INT TERM

# The container may leave a link where a file should be, and a link can point at any file on this Mac.
real_file() { [ -f "$1" ] && [ ! -L "$1" ]; }

mounts=()
# Docker reads mounts as CSV.
quote() { printf '"%s"' "$(printf '%s' "$1" | sed 's/"/""/g')"; }
shared=$'\n'
share() {
  local seen_as="${2:-$1}"
  if [ -e "$1" ] && [[ "$shared" != *$'\n'"$seen_as"$'\n'* ]]; then
    shared+="$seen_as"$'\n'
    mounts+=(--mount "type=bind,$(quote "src=$1"),$(quote "dst=$seen_as"),readonly")
  fi
}

share "$CLAUDE_DIR/projects"
share "$CLAUDE_DIR/stats-cache.json"
share "$HOME/.config/cc-wrap/aliases.json"

# Git settings can load more files, which may hold a second email address.
share_git_config() {
  local config="$1" extra
  [ -f "$config" ] || return 0
  [[ "$shared" == *$'\n'"$config"$'\n'* ]] && return 0
  share "$config"
  while IFS= read -r extra; do
    # shellcheck disable=SC2088  # The ~ here is text from the file.
    case "$extra" in
      "~/"*) extra="$HOME/${extra#\~/}" ;;
      /*) ;;
      *) extra="$(dirname "$config")/$extra" ;;
    esac
    share_git_config "$extra"
  done < <(awk '
    /^[[:space:]]*\[/ { loads = tolower($0) ~ /^[[:space:]]*\[include(if[[:space:]]|\])/ }
    loads && tolower($0) ~ /^[[:space:]]*path[[:space:]]*=/ {
      sub(/^[^=]*=[[:space:]]*/, ""); sub(/[[:space:]]+$/, ""); gsub(/^"|"$/, ""); print
    }' "$config")
}
share_git_config "$HOME/.gitconfig"
share_git_config "${XDG_CONFIG_HOME:-$HOME/.config}/git/config"

# These databases also hold messages and logins, so the app gets a copy with only the numbers.
share_database() {
  local name="$1" path="$2" query="$3"
  [ -f "$path" ] || return 0
  if cp "$path" "$work/$name.db" \
    && { [ ! -f "$path-wal" ] || cp "$path-wal" "$work/$name.db-wal"; } \
    && /usr/bin/sqlite3 "$work/$name.db" "attach '$work/$name-numbers.db' as numbers; $query" >/dev/null 2>&1; then
    share "$work/$name-numbers.db" "$path"
    tools+=", $name"
  else
    echo "Skipped $name, because its history could not be read." >&2
  fi
}

tools=""
case " ${options[*]-} " in
  *" --claude-only "*) ;;
  *)
    newest=-1
    for file in "$HOME"/.codex/state_*.sqlite; do
      number="${file##*/state_}"
      number="${number%.sqlite}"
      if [[ "$number" =~ ^[0-9]+$ ]] && [ "$number" -gt "$newest" ]; then newest="$number"; fi
    done
    share_database Codex "$HOME/.codex/state_$newest.sqlite" \
      "create table numbers.threads as select model, created_at, tokens_used from main.threads;"
    share_database opencode "$HOME/.local/share/opencode/opencode.db" \
      "create table numbers.message as select time_created, json_object('role', json_extract(data, '\$.role'),
        'modelID', json_extract(data, '\$.modelID'), 'tokens', json_object('output', json_extract(data, '\$.tokens.output'))) as data
        from main.message;"
    if [ -d "$HOME/.kiro/sessions" ]; then
      mkdir "$work/kiro"
      if find "$HOME/.kiro/sessions" -name session.json -type f -print0 \
        | xargs -0 osascript -l JavaScript -e '
          ObjC.import("Foundation");
          function run(paths) {
            const text = (path) => $.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null).js;
            return paths.map((path) => { const { modelId, createdAt } = JSON.parse(text(path)); return JSON.stringify({ modelId, createdAt }); }).join("\n");
          }' > "$work/kiro.jsonl" 2>/dev/null; then
        number=0
        while IFS= read -r line; do
          [ -n "$line" ] || continue
          number=$((number + 1))
          mkdir "$work/kiro/$number"
          printf '%s\n' "$line" > "$work/kiro/$number/session.json"
        done < "$work/kiro.jsonl"
        share "$work/kiro" "$HOME/.kiro/sessions"
        tools+=", Kiro"
      else
        echo "Skipped Kiro, because its history could not be read." >&2
      fi
    fi
    ;;
esac

# Finds repositories the same way as src/projects.ts.
find_repos() {
  local dir target owner
  mkdir "$work/found"
  # Without the slash after "projects", find skips a linked folder.
  # shellcheck disable=SC2016  # The quoted part runs in the inner shell.
  find "$CLAUDE_DIR/projects/" -name '*.jsonl' -print0 \
    | xargs -0 -P 4 -n 25 sh -c 'grep -ahoE "\"cwd\":\"/[^\"]*\"" "$@" | sort -u > "$(mktemp "$0/XXXXXX")"' "$work/found"
  find "$work/found" -type f -exec cat {} + \
    | sed -e 's/^"cwd":"//' -e 's/"$//' -e 's|/\.claude/worktrees/.*$||' \
    | grep '^/' \
    | grep -v '[[:cntrl:]]' \
    | sort -u \
    | grep -vE '^(/private)?/(tmp|var/folders)/' \
    | while IFS= read -r dir; do
        while [ "$dir" != / ] && [ ! -e "$dir/.git" ]; do dir="$(dirname "$dir")"; done
        [ "$dir" = / ] && continue
        owner="$dir"
        if [ -f "$dir/.git" ]; then
          target="$(sed -n '1s/^gitdir:[[:space:]]*//p' "$dir/.git")"
          case "$target" in /*) ;; *) target="$(cd "$dir" && cd "$target" 2>/dev/null && pwd || true)" ;; esac
          case "$target" in */.git/*) owner="${target%%/.git/*}" ;; esac
        fi
        # A tab would add a folder that the list below doesn't show.
        [[ "$owner" == *[[:cntrl:]]* ]] && continue
        if [ -L "$dir/.git" ] || [ -L "$owner/.git" ]; then echo "$dir" >> "$work/linked"; continue; fi
        printf '%s\t%s\n' "$owner" "$dir"
      done \
    | sort -u
}

echo "Looking for the folders you used Claude Code in..."
find_repos > "$work/repos" || true
repos=()
while IFS= read -r repo; do repos+=("$repo"); done < <(cut -f 1 "$work/repos" | uniq)

echo
echo "The app will read your Claude Code history and your git settings${tools:+, and which models you used in${tools#,}}."
if [ ${#repos[@]} -gt 0 ]; then
  echo "To count your commits, it also needs the git history of these repositories:"
  echo
  for i in "${!repos[@]}"; do printf '  %3d  %s\n' $((i + 1)) "${repos[$i]/#$HOME/~}"; done
  echo
  echo "That includes their submodules and linked worktrees, every version of a file you committed, and their git"
  echo "settings. If you ever saved a password or token in those settings or in a commit, the app can see it too."
fi
if [ -f "$work/linked" ]; then
  echo "These are left out, because their .git is a link to another folder:"
  sort -u "$work/linked" | sed "s|^$HOME/|  ~/|"
fi
echo "Everything is read-only, and the part of the app that reads it has no internet access."
if [ ${#repos[@]} -gt 0 ]; then
  question='Press Enter to share all of them, or type the numbers to leave out, such as 2 5: '
else
  question='Press Enter to start: '
fi
while :; do
  printf '%s' "$question"
  read -r answer || { echo; stop "Stopped, because nobody answered."; }
  answer="${answer//,/ }"
  problem=""
  read -r -a numbers <<< "$answer"
  for number in ${numbers[@]+"${numbers[@]}"}; do
    if ! [[ "$number" =~ ^[1-9][0-9]{0,4}$ ]] || [ "$number" -gt ${#repos[@]} ]; then problem="$number"; fi
  done
  [ -z "$problem" ] && break
  echo "\"$problem\" is not a number in the list."
done

left_out=$'\n'
for number in ${numbers[@]+"${numbers[@]}"}; do left_out+="${repos[$((number - 1))]}"$'\n'; done
while IFS=$'\t' read -r owner dir; do
  [[ "$left_out" == *$'\n'"$owner"$'\n'* ]] && continue
  share "$owner/.git"
  share "$dir/.git"
done < "$work/repos"

if [ "$captions" != no ] && ! command -v claude >/dev/null; then
  echo
  echo "The claude command isn't installed here, so the video gets its built-in captions."
  captions=no
fi
if [ "$captions" = ask ]; then
  echo
  echo "Claude can write the video's captions, with your own Claude account. It would get your totals and the names"
  echo "the video shows, such as models, tools and skills. It never gets your history, code or folder names."
  printf 'Let Claude write them? [Y/n] '
  read -r answer || { echo; answer=no; }
  case "$answer" in ""|[Yy]|[Yy][Ee][Ss]) captions=yes ;; *) captions=no ;; esac
fi

echo
echo "Preparing the app. The first time, this takes a few minutes."
if [ "$BUILD" = yes ]; then
  docker build --platform linux/arm64 -t "$IMAGE" "$HERE" >"$work/build.log" 2>&1 \
    || { tail -20 "$work/build.log" >&2; stop "The app could not be built."; }
else
  if ! docker pull --platform linux/arm64 "$IMAGE"; then
    docker image inspect "$IMAGE" >/dev/null 2>&1 || stop "The app could not be downloaded."
    echo "Using the copy that was downloaded before."
  fi
fi

mkdir -p "$OUT"
zone="$(readlink /etc/localtime)"

echo "If macOS asks whether OrbStack or Docker may open a folder such as Documents or Downloads, choose Allow. The app waits for your answer."

locked=(--rm --init --platform linux/arm64 --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)")

app() {
  local extra=()
  while [ "$1" != -- ]; do extra+=("$1"); shift; done
  shift
  docker run "${locked[@]}" \
    --network none \
    --mount type=volume,dst=/tmp \
    --mount "type=bind,$(quote "src=$OUT"),$(quote "dst=$OUT")" \
    -e HOME="$HOME" -e CLAUDE_CONFIG_DIR="$CLAUDE_DIR" -e TZ="${zone##*/zoneinfo/}" \
    ${extra[@]+"${extra[@]}"} \
    "$IMAGE" "$@" --out "$OUT"
}

# Claude gets its instructions from a container that never saw anything private, so your history can't change them.
prepare_request() {
  local shape='^\{"type":"object","properties":\{("[a-z-]+":\{"type":"string"\},?)+\},"required":\[("[a-z-]+",?)+\],"additionalProperties":false\}$'
  real_file "$work/captions/prompt.json" && real_file "$work/captions/schema.json" || return 1
  [ "$(wc -c < "$work/captions/prompt.json")" -le 20000 ] && [ "$(wc -c < "$work/captions/schema.json")" -le 2000 ] || return 1
  # Claude Code opens files that a request names with an @, even without tools.
  ! grep -q '@' "$work/captions/prompt.json" || return 1
  schema="$(cat "$work/captions/schema.json")"
  [[ "$schema" =~ $shape ]] || return 1
  instructions="$(docker run "${locked[@]}" --network none "$IMAGE" caption-instructions --tone "$tone")" || return 1
}

# Same flags as src/captions.ts. macOS has no timeout command, so perl sets an alarm.
ask_claude() {
  cd "$work/empty"
  exec perl -e 'alarm shift; exec @ARGV' 180 claude -p --model opus --effort medium --output-format json \
    --json-schema "$schema" --system-prompt "$instructions" \
    --tools "" --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence \
    < "$work/captions/prompt.json" > "$work/reply/reply.json"
}

mkdir "$work/captions" "$work/reply" "$work/empty" "$work/pictures" "$work/requests" "$work/results"
request=()
[ "$captions" = no ] || request=(--caption-request /captions)
app "${mounts[@]}" --mount "type=bind,$(quote "src=$work/captions"),dst=/captions" \
  -- --no-video ${mix[@]+"${mix[@]}"} ${request[@]+"${request[@]}"} ${options[@]+"${options[@]}"}

if [ "$video" = yes ] && [ -e "$work/captions/prompt.json" ]; then
  if prepare_request; then
    echo "Asking Claude for captions..."
    ask_claude &
    asking=$!
  else
    echo "The request for Claude was not usable, so the video gets its built-in captions." >&2
  fi
fi

older=yes
failed=no
make_video() {
  local reply=() names=()
  if [ -n "$asking" ]; then
    wait "$asking" || true
    asking=""
  fi
  [ ! -f "$work/reply/reply.json" ] || reply=(--caption-reply /captions/reply.json)
  # Only the video from an earlier run is kept, not every mix tried in this one.
  if [ "$older" = yes ] && [ -f "$OUT/video.mp4" ]; then mv -fh "$OUT/video.mp4" "$OUT/video.previous.mp4"; fi
  older=no
  [ ! -f "$HOME/.config/cc-wrap/aliases.json" ] || names=(--mount "type=bind,$(quote "src=$HOME/.config/cc-wrap/aliases.json"),$(quote "dst=$HOME/.config/cc-wrap/aliases.json"),readonly")
  failed=no
  app ${names[@]+"${names[@]}"} --mount "type=bind,$(quote "src=$work/reply"),dst=/captions,readonly" \
    --mount "type=bind,$(quote "src=$work/pictures"),dst=/pictures" \
    -- video --stats "$OUT/stats.json" --pictures /pictures "$@" ${reply[@]+"${reply[@]}"} && real_file "$OUT/video.mp4" && return
  echo "The video could not be made, but your card is ready." >&2
  failed=yes
  return 1
}

if [ "$page" = no ]; then
  [ "$video" = no ] || make_video ${mix[@]+"${mix[@]}"} || true
  echo
  echo "Your files are in ${OUT/#$HOME/~}"
  [ "$failed" = no ] || exit 1
  exit 0
fi

# The page can't start Docker. It leaves the names of a design and a song, and this script makes the video.
report() {
  echo "$*" > "$work/results/status.new"
  mv "$work/results/status.new" "$work/results/status"
}

# A second container, because the page needs a network. It only gets the finished files.
real_file "$OUT/card.png" || stop "The app didn't make a card."
cp "$OUT/card.png" "$work/results/card.png"
shown=(--mount "type=bind,$(quote "src=$work/results"),dst=/results,readonly")
picker=()
if [ "$video" = yes ]; then
  shown+=(--mount "type=bind,$(quote "src=$work/requests"),dst=/requests")
  picker=(--requests /requests ${mix[@]+"${mix[@]}"})
fi
viewer="$(docker run -d "${locked[@]}" --publish 127.0.0.1::8080 "${shown[@]}" "$IMAGE" show --out /results --host 0.0.0.0 ${picker[@]+"${picker[@]}"})"
port="$(docker port "$viewer" 8080 | head -1)" || stop "The page could not be opened, but your files are ready."
port="${port##*:}"
curl -s -o /dev/null --retry 20 --retry-delay 1 --retry-all-errors --max-time 5 "http://localhost:$port/" || true
echo
echo "Your files go in ${OUT/#$HOME/~}"
if [ "$video" = yes ]; then
  echo "Your card is ready. Pick a design and music for your video at http://localhost:$port"
else
  echo "See your card at http://localhost:$port"
fi
echo "Press Ctrl+C here when you're done. Your files stay."
open "http://localhost:$port" || true

docker wait "$viewer" >/dev/null &
closed=$!
while :; do
  # Moved first, so the page can't swap the file between the check and the read.
  rm -rf "$work/pick" || true
  mv -f "$work/requests/mix" "$work/pick" 2>/dev/null || true
  if [ -f "$work/pick" ] && [ ! -L "$work/pick" ]; then
    read -r design music < <(head -c 100 "$work/pick") || true
    if [[ "$design $music" =~ ^[a-z0-9][a-z0-9-]{0,19}\ [a-z0-9][a-z0-9-]{0,19}$ ]]; then
      report making "$design" "$music"
      if make_video --design "$design" --music "$music"; then
        cp "$OUT/video.mp4" "$work/results/video.new"
        mv "$work/results/video.new" "$work/results/video.mp4"
        report ready "$design" "$music"
      else
        report failed "$design" "$music"
      fi
      continue
    fi
  fi
  kill -0 "$closed" 2>/dev/null || break
  sleep 1
done
[ "$failed" = no ] || exit 1
