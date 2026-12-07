import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const output=path.join(root,'dist');
await mkdir(path.join(output,'vendor'),{recursive:true});
for(const f of ['index.html','style.css','app.mjs','logic.mjs','map.mjs','terrain.mjs']) await copyFile(path.join(root,f),path.join(output,f));
const vendor='astronomy.browser.min.js';
await copyFile(path.join(root,'node_modules','astronomy-engine',vendor),path.join(output,'vendor',vendor));
let config='export const cesiumPublicToken = "";\n';
try {config=await readFile(path.join(root,'config.local.mjs'),'utf8');} catch(e){if(e.code!=='ENOENT')throw e;}
await writeFile(path.join(output,'config.local.mjs'),config);
await mkdir(path.join(output,'art'),{recursive:true});
for(const f of ['cover.webp','icon.png']) await copyFile(path.join(root,'art',f),path.join(output,'art',f));
console.log('Ready: dist/');
