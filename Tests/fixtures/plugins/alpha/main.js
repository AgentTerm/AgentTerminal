'use strict';
globalThis.probed = 0;
agentterm.panel.onMessage((panel, data) => { agentterm.panel.post(panel, { echo: data }); });
agentterm.commands.register('probe', () => { globalThis.probed += 1; }).then(() => { globalThis.loaded = true; });
