#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export MACOSX_DEPLOYMENT_TARGET=14.0
mkdir -p .build/cache .build/AppIcon.iconset dist
app=dist/AgentTerm.app
contents="$app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources/Web/vendor"
clang -Wall -Wextra -Werror -O2 -c Sources/PTY.c -o .build/PTY.o
swiftc -swift-version 5 -module-cache-path .build/cache -O -import-objc-header Sources/PTY.h Sources/*.swift .build/PTY.o -o .build/AgentTerm
swiftc -swift-version 5 -module-cache-path .build/cache Scripts/AppIcon.swift -o .build/IconBuilder
.build/IconBuilder .build/AppIcon.iconset "$contents/Resources/AppIcon.icns"
cp Scripts/Info.plist "$contents/Info.plist"
cp .build/AgentTerm "$contents/MacOS/"
cp Web/{index.html,*.css,*.js} "$contents/Resources/Web/"
cp Web/vendor/{*.js,*.css,LICENSE*} "$contents/Resources/Web/vendor/"
cp LICENSE NOTICE "$contents/Resources/"
plutil -lint "$contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --verbose=2 "$app"
ditto -c -k --keepParent --norsrc "$app" dist/AgentTerm-macOS-$(uname -m).zip
echo "Built $app"
