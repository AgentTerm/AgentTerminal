#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
archive="dist/AgentTerm-macOS-$(uname -m).zip"
stage=$(mktemp -d "${TMPDIR:-/tmp}/AgentTerm-check.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
ditto -x -k "$archive" "$stage"
app="$stage/AgentTerm.app"
codesign --verify --strict --verbose=2 "$app"
file "$app/Contents/MacOS/AgentTerm"
for f in LICENSE NOTICE; do cmp "$f" "$app/Contents/Resources/$f"; done
for f in Web/{*.html,*.js,*.css} Web/vendor/{*.css,*.js,LICENSE*}; do
  cmp "$f" "$app/Contents/Resources/$f"
done
AT_TEST_BINARY="$app/Contents/MacOS/AgentTerm" .build/BrokerTests
shasum -a 256 "$archive"
