import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const b=await build({entryPoints:['app.js'],bundle:true,format:'iife',write:false,minify:true,legalComments:'inline',target:['es2020']});
const shell=await readFile('shell.html','utf8');
const script=b.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const licenses=(await readFile('node_modules/three/LICENSE','utf8'))+'\n'+(await readFile('node_modules/meshoptimizer/LICENSE.md','utf8').catch(()=>readFile('node_modules/meshoptimizer/LICENSE','utf8')));
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',shell.replace('/* APP_BUNDLE */',()=>script)+'\n<!--\n'+licenses+'\n-->\n');
