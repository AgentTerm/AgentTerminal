#!/bin/sh
# Builds wasm/crc32.wasm. Needs clang with the wasm32 target.
set -eu
clang --target=wasm32 -O2 -nostdlib -Wl,--no-entry -o "$(dirname "$0")/crc32.wasm" "$(dirname "$0")/crc32.c"
