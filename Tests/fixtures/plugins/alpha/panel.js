'use strict';
// Reports what a panel can see, then echoes whatever the embedding window sends.
(async () => {
  const fetched = await fetch('https://denied.test/panel').then(() => 'ok', () => 'blocked');
  parent.postMessage({ from: 'panel', api: typeof agentterm, node: typeof require + ' ' + typeof process,
    origin: self.origin, fetched }, '*');
})();
addEventListener('message', event => parent.postMessage({ echo: event.data }, '*'));
