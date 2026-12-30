import { build } from 'vite';
import { cp, mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const outDir = resolve('ui-dist');
await build({
  root: resolve('renderer'), configFile: false, base: './', publicDir: false,
  build: { outDir, emptyOutDir: true, target: 'es2022', modulePreload: false }
});
await mkdir(outDir+'/vendor',{recursive:true});
await cp('Web/vendor',outDir+'/vendor',{recursive:true});
for (const file of ['app.js','bridge.js']) await copyFile('Web/'+file,outDir+'/'+file);
for (const name of ['react','react-dom','scheduler']) {
  await copyFile('node_modules/'+name+'/LICENSE',outDir+'/vendor/LICENSE-'+name);
}
