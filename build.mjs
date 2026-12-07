import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const output=path.join(root,'dist');
const version=JSON.parse(await readFile(path.join(root,'version.json'),'utf8'));
const packageInfo=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version.version) || version.version!==packageInfo.version
    || !/^\d{8}\.\d{3}$/.test(version.build)
    || !Number.isSafeInteger(version.androidVersionCode) || version.androidVersionCode<1) {
  throw new Error('Check version.json and the npm package version.');
}
await mkdir(path.join(output,'vendor'),{recursive:true});
for(const f of ['style.css','app.mjs','logic.mjs','map.mjs','terrain.mjs','stars.mjs','network.html','network.mjs','network.css']) await copyFile(path.join(root,f),path.join(output,f));
const html=await readFile(path.join(root,'index.html'),'utf8');
if(!html.includes('SKYSUMMIT_VERSION'))throw new Error('Missing version slot in index.html.');
await writeFile(path.join(output,'index.html'),html.replace('SKYSUMMIT_VERSION',version.version+' · '+version.build));
const vendor='astronomy.browser.min.js';
await copyFile(path.join(root,'node_modules','astronomy-engine',vendor),path.join(output,'vendor',vendor));
let config='export const cesiumPublicToken = "";\n';
try {config=await readFile(path.join(root,'config.local.mjs'),'utf8');} catch(e){if(e.code!=='ENOENT')throw e;}
await writeFile(path.join(output,'config.local.mjs'),config);
await mkdir(path.join(output,'art'),{recursive:true});
for(const f of ['cover.webp','icon.png']) await copyFile(path.join(root,'art',f),path.join(output,'art',f));
console.log('Ready: dist/');
