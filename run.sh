#!/bin/bash
# Makes your year in Claude Code with Docker, so nothing else has to be installed.
#
#   ./run.sh                 stats, card and video
#   ./run.sh --no-video      stats and card only, which is much faster
#   ./run.sh --year 2026     another year
#   ./run.sh --claude-only   leave out models used in other tools
#
# The files are written to output/. The container has no network, and can only read what it is given.
# This script runs on the bash 3.2 that macOS ships, so it avoids newer features.
set -euo pipefail
# Compare names byte by byte. In other languages, macOS's sort treats different Japanese, Chinese or
# Korean folder names as the same one and drops all but the first.
export LC_ALL=C

IMAGE=cc-wrap
HERE="$(cd "$(dirname "$0")" && pwd -P)"
OUT="$HERE/output"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

stop() { echo "$1" >&2; exit 1; }

# --- Options -------------------------------------------------------------------------------------
# Only options that work offline are passed on. The rest get an explanation instead of a strange error.
options=()
while [ $# -gt 0 ]; do
  case "$1" in
    --no-video|--claude-only) options+=("$1") ;;
    --year) [ $# -ge 2 ] || stop "Add a year, such as --year 2026."; options+=("$1" "$2"); shift ;;
    --help|-h) sed -n '2,10s/^# \{0,1\}//p' "$0"; exit 0 ;;
    --ai-captions|--bedrock-region) stop "$1 needs the internet and your login, and the container has neither. Use npm start for that." ;;
    *) stop "run.sh doesn't know \"$1\". Try ./run.sh --help. npm start has more options." ;;
  esac
  shift
done

# --- Checks --------------------------------------------------------------------------------------
# Asks the hardware, because uname says x86_64 in a terminal that runs under Rosetta.
[ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || stop "This only works on Macs with Apple silicon for now."
command -v docker >/dev/null || stop "Docker is missing. Install OrbStack or Docker Desktop, open it, and try again."
docker info >/dev/null 2>&1 || stop "Docker isn't running. Open OrbStack or Docker Desktop, whichever you use, and try again."
[ -d "$CLAUDE_DIR/projects" ] || stop "No Claude Code history was found in $CLAUDE_DIR."

# --- What to share -------------------------------------------------------------------------------
work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT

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
    if [ -d "$HOME/.kiro/sessions" ]; then
      share "$HOME/.kiro/sessions"
      tools+=", Kiro"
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
  echo "That includes their submodules and linked worktrees, and every version of a file you committed."
fi
echo "Everything is read-only, and the app has no internet access, so nothing leaves this computer."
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

# --- Build and run -------------------------------------------------------------------------------
echo
echo "Preparing the app. The first time, this takes a few minutes and about 1.2 GB of disk space."
# The platform is spelled out because some people set another default for their other projects.
docker build --platform linux/arm64 -t "$IMAGE" "$HERE" >"$work/build.log" 2>&1 \
  || { tail -20 "$work/build.log" >&2; stop "The app could not be built."; }

mkdir -p "$OUT"
# macOS keeps the time zone as a link into a folder of zones, such as .../zoneinfo/Asia/Tokyo.
zone="$(readlink /etc/localtime)"

# macOS holds back every file in a protected folder until the user answers, so the app would just look stuck.
if [ ${#repos[@]} -gt 0 ]; then
  echo "If macOS asks whether OrbStack or Docker may open a folder such as Documents, choose Allow. The app waits for your answer."
fi

#   --network none           no internet, so nothing can be sent anywhere
#   --read-only              the container can't change its own files
#   --cap-drop, --security-opt   no special powers, and no way to gain any
#   --user                   the files it makes belong to you
#   --mount type=volume      scratch space, deleted with the container
docker run --rm --init \
  --platform linux/arm64 \
  --network none \
  --read-only \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" \
  --mount type=volume,dst=/tmp \
  --mount "type=bind,$(quote "src=$OUT"),$(quote "dst=$OUT")" \
  -e HOME="$HOME" -e CLAUDE_CONFIG_DIR="$CLAUDE_DIR" -e TZ="${zone##*/zoneinfo/}" \
  "${mounts[@]}" \
  "$IMAGE" --out "$OUT" ${options[@]+"${options[@]}"}
