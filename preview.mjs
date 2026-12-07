import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Map([
 ['/',['index.html','text/html; charset=utf-8']],
 ['/art/icon.png',['art/icon.png','image/png']],
 ['/art/cover.webp',['art/cover.webp','image/webp']],
 ['/style.css',['style.css','text/css; charset=utf-8']],
 ...['app','logic','map','terrain','config.local'].map(name=>['/'+name+'.mjs',[name+'.mjs','text/javascript; charset=utf-8']]),
 ['/vendor/astronomy.browser.min.js',['vendor/astronomy.browser.min.js','text/javascript; charset=utf-8']]
]);
const port=Number(process.env.SKYSUMMIT_PORT??4173);
createServer(async(req,res)=>{
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
 const entry=files.get((req.url||'/').split('?')[0]);
 if(!entry){res.writeHead(404).end();return;}
 const [name,type]=entry;
 try{
   const data=await readFile(new URL('./dist/'+name,import.meta.url));
   res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Content-Length':data.length});
   res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(503).end('Run npm run build first.');}
}).listen(port,'127.0.0.1',()=>console.log('SkySummit http://127.0.0.1:'+port+'/'));
