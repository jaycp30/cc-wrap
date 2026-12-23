#!/bin/bash
# Makes your year in Claude Code with Docker, so nothing else has to be installed.
#
#   ./run.sh                    stats, card and video, then a page that shows them
#   ./run.sh --no-video         stats and card only, which is much faster
#   ./run.sh --year 2026        another year
#   ./run.sh --claude-only      leave out models used in other tools
#   ./run.sh --ai-captions      let Claude write the captions, without asking first
#   ./run.sh --no-ai-captions   use the built-in captions, without asking first
#   ./run.sh --tone dry         how Claude's captions sound: warm, dry or hype
#   ./run.sh --no-page          don't open the page at the end
#
# The app runs in a container with no network, which can only read what it is given. Claude's captions
# are asked for here, outside the container, with your own claude command, so your Claude login never goes in.
# This script runs on the bash 3.2 that macOS ships, so it avoids newer features.
set -euo pipefail
# Compare names byte by byte. In other languages, macOS's sort treats different Japanese, Chinese or
# Korean folder names as the same one and drops all but the first.
export LC_ALL=C

HERE="$(cd "$(dirname "$0")" && pwd -P)"
if [ -f "$HERE/Dockerfile" ] && [ -d "$HERE/video" ] && [ -z "${CC_WRAP_IMAGE:-}" ]; then
  # Inside the repository, the image is built from the code that is there.
  IMAGE=cc-wrap
  BUILD=yes
  OUT="$HERE/output"
else
  # On its own, the script downloads the finished image.
  IMAGE="${CC_WRAP_IMAGE:-}"
  BUILD=no
  OUT="$(pwd -P)/cc-wrap-output"
fi
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

stop() { echo "$1" >&2; exit 1; }

# With "curl ... | bash", the questions below would read their answers from the script itself, and a blank
# line would count as a yes. BASH_SOURCE is only set when the script runs from a file.
[ -n "${BASH_SOURCE[0]:-}" ] || stop "Save this script first, and then run it: bash run.sh"

# --- Options -------------------------------------------------------------------------------------
# Only options that work offline are passed on. The rest get an explanation instead of a strange error.
options=()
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
    --tone)
      case "${2:-}" in warm|dry|hype) tone="$2" ;; *) stop "Add a tone: --tone warm, --tone dry or --tone hype." ;; esac
      shift ;;
    --year) [ $# -ge 2 ] || stop "Add a year, such as --year 2026."; options+=("$1" "$2"); shift ;;
    --help|-h) sed -n '2,/^# The app runs/{/^# The app runs/!s/^# \{0,1\}//p;}' "$0"; exit 0 ;;
    --bedrock-region) stop "$1 needs the internet and your login, and the container has neither. Use npm start for that." ;;
    *) stop "run.sh doesn't know \"$1\". Try ./run.sh --help. npm start has more options." ;;
  esac
  shift
done

[ "$video" = yes ] || captions=no

# --- Checks --------------------------------------------------------------------------------------
# Asks the hardware, because uname says x86_64 in a terminal that runs under Rosetta.
[ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || stop "This only works on Macs with Apple silicon for now."
command -v docker >/dev/null || stop "Docker is missing. Install OrbStack or Docker Desktop, open it, and try again."
docker info >/dev/null 2>&1 || stop "Docker isn't running. Open OrbStack or Docker Desktop, whichever you use, and try again."
[ -n "$IMAGE" ] || stop "Run this from the cc-wrap folder you got from GitHub, or set CC_WRAP_IMAGE to the image to use."
[ -d "$CLAUDE_DIR/projects" ] || stop "No Claude Code history was found in $CLAUDE_DIR."

# --- What to share -------------------------------------------------------------------------------
work="$(mktemp -d)"
viewer=""
clean_up() {
  [ -z "$viewer" ] || docker stop -t 1 "$viewer" >/dev/null 2>&1 || true
  rm -rf "${work:?}"
}
trap clean_up EXIT
trap 'exit 130' INT TERM

# Everything keeps the same path inside the container, because the history stores full paths.
mounts=()
quote() { printf '"%s"' "$(printf '%s' "$1" | sed 's/"/""/g')"; }
# Shares one file or folder read-only, if it exists. A second path is where the container sees it.
# Docker reads this as CSV, so the quotes keep paths with a comma in one piece. It refuses the same
# path twice, so repeats are skipped.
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

# Git settings say which email address is yours. They can load more files, for example a second
# address for one folder. Without those files, commits would go missing without a warning.
share_git_config() {
  local config="$1" extra
  [ -f "$config" ] || return 0
  [[ "$shared" == *$'\n'"$config"$'\n'* ]] && return 0
  share "$config"
  # Only [include] and [includeIf] load files. Other sections can have a "path" that means something else.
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

# Codex and opencode keep messages, and opencode even login tokens, in the same database as the
# numbers we need. So the container gets a new database with only model names, times and token counts.
# It is made from a private copy, so the tool's own file is never locked or changed.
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
    # The file name carries a version number, such as state_5.sqlite. The newest one is in use.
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
    # Kiro keeps its messages beside the session.json files, and those hold titles and folder names. So here too,
    # the container gets new files with only the model and the time. JXA, which is part of macOS, reads the JSON.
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

# --- Repositories, for counting commits ----------------------------------------------------------
# The history names every folder Claude worked in. For each one that is in a repository, prints the
# folder that holds the git history, a tab, and the folder with the .git. They differ for linked
# worktrees and submodules, whose .git is a small file that points into another repository.
# The search for .git follows the same steps as src/projects.ts.
find_repos() {
  local dir target owner
  mkdir "$work/found"
  # Four searches at once, because a year of history can be several gigabytes. Each has its own
  # output file, so their lines can't get mixed up. -a reads files with stray binary characters.
  # The slash after "projects" matters: without it, find doesn't follow a linked folder.
  # shellcheck disable=SC2016  # The quoted part runs in the inner shell.
  find "$CLAUDE_DIR/projects/" -name '*.jsonl' -print0 \
    | xargs -0 -P 4 -n 25 sh -c 'grep -ahoE "\"cwd\":\"/[^\"]*\"" "$@" | sort -u > "$(mktemp "$0/XXXXXX")"' "$work/found"
  find "$work/found" -type f -exec cat {} + \
    | sed -e 's/^"cwd":"//' -e 's/"$//' -e 's|/\.claude/worktrees/.*$||' \
    | grep '^/' \
    | sort -u \
    | grep -vE '^(/private)?/(tmp|var/folders)/' \
    | while IFS= read -r dir; do
        while [ "$dir" != / ] && [ ! -e "$dir/.git" ]; do dir="$(dirname "$dir")"; done
        [ "$dir" = / ] && continue
        owner="$dir"
        if [ -f "$dir/.git" ]; then
          target="$(sed -n 's/^gitdir:[[:space:]]*//p' "$dir/.git")"
          # A relative path starts from the folder that holds the .git file.
          case "$target" in /*) ;; *) target="$(cd "$dir" && cd "$target" 2>/dev/null && pwd || true)" ;; esac
          case "$target" in */.git/*) owner="${target%%/.git/*}" ;; esac
        fi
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
echo "Everything is read-only, and the app has no internet access, so it can't send anything anywhere."
if [ ${#repos[@]} -gt 0 ]; then
  question='Press Enter to share all of them, or type the numbers to leave out, such as 2 5: '
else
  question='Press Enter to start: '
fi
while :; do
  printf '%s' "$question"
  # No answer at all, for example in a script, must not count as a yes.
  read -r answer || { echo; stop "Stopped, because nobody answered."; }
  answer="${answer//,/ }"
  problem=""
  # "read" with an array splits the answer without treating a * as a file pattern.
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

# --- Captions ------------------------------------------------------------------------------------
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
  # No answer at all is not a yes here either.
  read -r answer || { echo; answer=no; }
  case "$answer" in ""|[Yy]|[Yy][Ee][Ss]) captions=yes ;; *) captions=no ;; esac
fi

# --- Get the app ---------------------------------------------------------------------------------
echo
echo "Preparing the app. The first time, this takes a few minutes."
# The platform is spelled out because some people set another default for their other projects.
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
# macOS keeps the time zone as a link into a folder of zones, such as .../zoneinfo/Asia/Tokyo.
zone="$(readlink /etc/localtime)"

# macOS holds back every file in a protected folder until the user answers, so the app would just look stuck.
echo "If macOS asks whether OrbStack or Docker may open a folder such as Documents or Downloads, choose Allow. The app waits for your answer."

#   --read-only              the container can't change its own files
#   --cap-drop, --security-opt   no special powers, and no way to gain any
#   --user                   the files it makes belong to you
locked=(--rm --init --platform linux/arm64 --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)")

# Runs the app. Extra docker options come first, then --, then the app's own options.
#   --network none           no internet, so nothing can be sent anywhere
#   --mount type=volume      scratch space, deleted with the container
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

# Asks Claude on this Mac. The flags are the ones in src/captions.ts, where they are explained.
# macOS has no "timeout" command, so perl sets an alarm that also applies to the program it turns into.
ask_claude() {
  mkdir "$work/empty"
  (
    # An empty folder, so no project instructions are picked up.
    cd "$work/empty"
    perl -e 'alarm shift; exec @ARGV' 180 claude -p --model opus --effort medium --output-format json \
      --json-schema "$(cat "$work/captions/schema.json")" --system-prompt "$(cat "$work/captions/system.txt")" \
      --tools "" --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence \
      < "$work/captions/prompt.json"
  ) > "$work/captions/reply.json"
}

# The numbers and the card come first, in a run of their own. Whatever goes wrong with the video, those are kept.
mkdir "$work/captions"
request=()
[ "$captions" = no ] || request=(--caption-request /captions --tone "$tone")
app "${mounts[@]}" --mount "type=bind,$(quote "src=$work/captions"),dst=/captions" \
  -- --no-video ${request[@]+"${request[@]}"} ${options[@]+"${options[@]}"}

failed=no
if [ "$video" = yes ]; then
  # A video from an earlier run doesn't belong beside the new card.
  [ ! -f "$OUT/video.mp4" ] || mv -f "$OUT/video.mp4" "$OUT/video.previous.mp4"
  reply=()
  # Without a request there is nothing to ask. The app has said why.
  if [ -f "$work/captions/prompt.json" ]; then
    echo "Asking Claude for captions..."
    # If this fails, the app says why and uses the built-in captions.
    ask_claude || true
    reply=(--caption-reply /captions/reply.json)
  fi
  # This run needs only the numbers from the first, the answer, and the list of names to protect.
  names=()
  [ ! -f "$HOME/.config/cc-wrap/aliases.json" ] || names=(--mount "type=bind,$(quote "src=$HOME/.config/cc-wrap/aliases.json"),$(quote "dst=$HOME/.config/cc-wrap/aliases.json"),readonly")
  if ! app ${names[@]+"${names[@]}"} --mount "type=bind,$(quote "src=$work/captions"),dst=/captions,readonly" \
    -- video --stats "$OUT/stats.json" ${reply[@]+"${reply[@]}"}; then
    echo "The video could not be made, but your card is ready." >&2
    video=no
    failed=yes
  fi
fi

# --- Show the results ----------------------------------------------------------------------------
# A second container, because this one needs a network to be reached by your browser. It gets the finished
# files and nothing else, and only this computer can reach it. Docker picks a port that is free.
echo
echo "Your files are in ${OUT/#$HOME/~}"
if [ "$page" = no ]; then
  [ "$failed" = no ] || exit 1
  exit 0
fi
results=(--mount "type=bind,$(quote "src=$OUT/card.png"),dst=/results/card.png,readonly")
[ "$video" = no ] || results+=(--mount "type=bind,$(quote "src=$OUT/video.mp4"),dst=/results/video.mp4,readonly")
viewer="$(docker run -d "${locked[@]}" --publish 127.0.0.1::8080 "${results[@]}" "$IMAGE" show --out /results --host 0.0.0.0)"
port="$(docker port "$viewer" 8080 | head -1)" || stop "The page could not be opened, but your files are ready."
port="${port##*:}"
# The page needs a moment to start.
curl -s -o /dev/null --retry 20 --retry-delay 1 --retry-all-errors --max-time 5 "http://localhost:$port/" || true
echo "See them at http://localhost:$port"
echo "Press Ctrl+C here when you're done. Your files stay."
open "http://localhost:$port" || true
docker wait "$viewer" >/dev/null
[ "$failed" = no ] || exit 1
