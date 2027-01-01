'use strict';
agentterm.commands.register('hang', () => { for (;;) {} }).then(() => { globalThis.loaded = true; });
