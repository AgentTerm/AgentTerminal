#!/bin/bash
# Copies plugin-kit/ to the repositories it is the source of, and shows what would change.
#   Scripts/publish-plugin-kit.sh           compare only: nothing is pushed
#   Scripts/publish-plugin-kit.sh --push    commit and push the differences
# Repositories are siblings of this one: the address of `origin` with the name replaced.
# The index repository's plugins/ folder is never touched: submissions are merged there.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
kit="$root/plugin-kit"
push=no; [ "${1:-}" = "--push" ] && push=yes
origin="$(git -C "$root" remote get-url origin)"
base="${origin%/*}"
node "$kit/tools/sync.mjs" --check >/dev/null || { echo "plugin-kit copies differ. Run: node plugin-kit/tools/sync.mjs" >&2; exit 1; }
work="$(mktemp -d "${TMPDIR:-/tmp}/agentterm-kit.XXXXXX")"
trap 'rm -rf "$work"' EXIT
pairs=("template:agentterm-plugin-template" "registry:agentterm-plugins")
for dir in "$kit"/examples/*/; do name="$(basename "$dir")"; pairs+=("examples/$name:agentterm-$name"); done
changed=0
for pair in "${pairs[@]}"; do
  source="${pair%%:*}"; name="${pair##*:}"
  git clone --quiet --depth 1 "$base/$name.git" "$work/$name"
  skip=(--exclude .git)
  [ "$source" = registry ] && skip+=(--exclude /plugins/)
  rsync -a --delete "${skip[@]}" "$kit/$source/" "$work/$name/"
  if [ -z "$(git -C "$work/$name" status --porcelain)" ]; then echo "= $name: up to date"; continue; fi
  changed=$((changed + 1))
  echo "* $name:"
  git -C "$work/$name" add -A
  git -C "$work/$name" status --short | sed 's/^/    /'
  if git -C "$work/$name" status --porcelain | grep -q ' plugin/'; then
    version="$(node -p "require('$work/$name/plugin/agentterm-plugin.json').version")"
    if git -C "$work/$name" ls-remote --exit-code --tags origin "v$version" >/dev/null 2>&1; then
      echo "    ! plugin/ changed but v$version is already released: raise the version in plugin-kit/$source first"
      [ "$push" = yes ] && { echo "    not pushed"; continue; }
    else
      echo "    plugin/ changed: after pushing, tag v$version in $name to publish it"
    fi
  fi
  if [ "$push" = yes ]; then
    git -C "$work/$name" commit --quiet -m "Sync from AgentTerminal plugin-kit @ $(git -C "$root" rev-parse --short HEAD)"
    git -C "$work/$name" push --quiet origin HEAD
    echo "    pushed"
  fi
done
[ "$changed" = 0 ] && echo "Everything is up to date."
[ "$push" = no ] && [ "$changed" != 0 ] && echo "Compared only. Run again with --push to publish."
exit 0
