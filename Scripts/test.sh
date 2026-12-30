#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build/cache
export MACOSX_DEPLOYMENT_TARGET=14.0
clang -Wall -Wextra -Werror -O2 -c Sources/PTY.c -o .build/PTY-tests.o
flags=(-swift-version 5 -module-cache-path .build/cache -O -warnings-as-errors)
pty=(-import-objc-header Sources/PTY.h Sources/TerminalSession.swift .build/PTY-tests.o)
swiftc "${flags[@]}" "${pty[@]}" Tests/TerminalTests.swift -o .build/TerminalTests
.build/TerminalTests
swiftc "${flags[@]}" "${pty[@]}" Sources/{LocalState,Broker}.swift Tests/BrokerTests.swift -o .build/BrokerTests
.build/BrokerTests
swiftc "${flags[@]}" Sources/Workspace.swift Tests/WorkspaceTests.swift -o .build/WorkspaceTests
.build/WorkspaceTests
swiftc "${flags[@]}" Sources/Workspace.swift Tests/WorkspaceSmoke.swift -o .build/WorkspaceSmoke
.build/WorkspaceSmoke
for script in Web/*.js Web/vendor/*.js; do node --check "$script"; done
for test in Tests/{Bridge,Web,Xterm}.cjs; do if [[ -f "$test" ]]; then node "$test"; fi; done
echo 'PASS all checks'
