import { build } from 'vite';
import { cp, mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const outDir = resolve('ui-dist');
// Two trims of Monaco's published modules, both checked so that an upgrade
// which changes them fails the build instead of silently growing the bundle.
// 1. The shared worker helper imports every editor contribution for its side
//    effects. renderer/editor.ts lists the ones AgentTerm ships.
// 2. Each language service carries a default module worker. AgentTerm supplies
//    its own classic workers through MonacoEnvironment.getWorker, so the
//    defaults would only be dead copies (7 MB for TypeScript).
const slimMonaco = {
  name: 'agentterm-slim-monaco',
  transform(code, id) {
    const file = id.replaceAll('\\','/');
    if (!file.includes('/monaco-editor/esm/vs/')) return null;
    let slim;
    if (file.endsWith('/internal/common/workers.js')) slim = code.replace(/^import '[^']+';\r?\n/gm,'');
    else if (/\/languages\/features\/\w+\/workerManager\.js$/.test(file))
      slim = code.replace(/^\s*createWorker: \(\) => new Worker\(new URL\('[\w.]+', import\.meta\.url\), \{ type: "module" \}\),\r?\n/m,'');
    else return null;
    if (slim === code) throw Error('Monaco changed '+file+'; review Scripts/build-ui.mjs.');
    return { code: slim, map: null };
  }
};
await build({
  root: resolve('renderer'), configFile: false, base: './', publicDir: false, plugins: [slimMonaco],
  // Classic single-file workers load from the page's own origin under
  // "worker-src 'self'"; no blob: URLs and no module imports inside workers.
  worker: { format: 'iife' },
  build: { outDir, emptyOutDir: true, target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 4096 }
});
await mkdir(outDir+'/vendor',{recursive:true});
await cp('Web/vendor',outDir+'/vendor',{recursive:true});
for (const file of ['app.js','bridge.js']) await copyFile('Web/'+file,outDir+'/'+file);
for (const name of ['react','react-dom','scheduler','monaco-editor','dompurify']) {
  await copyFile('node_modules/'+name+'/LICENSE',outDir+'/vendor/LICENSE-'+name);
}
await copyFile('node_modules/marked/LICENSE.md',outDir+'/vendor/LICENSE-marked');
await copyFile('node_modules/monaco-editor/ThirdPartyNotices.txt',outDir+'/vendor/NOTICES-monaco-editor');
