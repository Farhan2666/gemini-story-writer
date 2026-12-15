import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const root='dist';
async function walk(dir){let paths=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())paths.push(...await walk(p));else if(e.isFile()&&e.name!=='sw.js'&&!e.name.endsWith('.map'))paths.push(p)}return paths}
const files=(await walk(root)).sort();
const hash=createHash('sha256');for(const f of files)hash.update(await readFile(f));
const version=hash.digest('hex').slice(0,16);
const assets=files.map(f=>'/'+f.slice(root.length+1).replaceAll('\\','/'));
const code=`
const CACHE='fictify-shell-${version}';
const ASSETS=${JSON.stringify(assets)};
const ALLOWED=new Set(ASSETS);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('fictify-shell-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    event.respondWith((async()=>{try{return await fetch(req)}catch{const cache=await caches.open(CACHE);return await cache.match('/index.html')||Response.error()}})());return;
  }
  if(!ALLOWED.has(url.pathname))return;
  event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(url.pathname)||fetch(req)})());
});
`;
await writeFile(join(root,'sw.js'),code);
console.log('Offline shell:',version,assets.length,'static assets. No API traffic is cached.');
