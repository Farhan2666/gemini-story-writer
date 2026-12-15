import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
const url='http://127.0.0.1:4173';
let browser;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(){for(let i=0;i<60;i++){try{if((await fetch(url)).ok)return;}catch{}await sleep(250);}throw new Error('Preview server unavailable');}
try{
  await ready();
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const editor=page.locator('.ProseMirror');
  const library=()=>page.getByRole('button',{name:/Perpustakaan novel/}).click();
  const waitForDraft=async text=>{
    await page.waitForFunction(async expected=>{
      return await new Promise(resolve=>{
        const req=indexedDB.open('keyval-store');
        req.onerror=()=>resolve(false);
        req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('keyval');const r=tx.objectStore('keyval').get('fictify-nodes');r.onsuccess=()=>resolve(Array.isArray(r.result)&&r.result.some(n=>n.content?.includes(expected)));r.onerror=()=>resolve(false);tx.oncomplete=()=>db.close();}catch{db.close();resolve(false);}};
      });
    },text);
  };
  await page.goto(url);
  await editor.waitFor();
  await editor.fill('Naskah awal dari novel pertama.');
  await waitForDraft('Naskah awal dari novel pertama.');
  await page.reload();
  await editor.waitFor();
  assert.match(await editor.innerText(),/Naskah awal dari novel pertama/);
  console.log('PASS: first launch, autosave and reload');
  await page.getByRole('button',{name:'Timeline & Kontinuitas',exact:true}).click();
  await page.getByRole('heading',{name:'Timeline & Continuity'}).waitFor();
  await page.getByRole('textbox',{name:'Waktu dalam cerita'}).fill('Hari pertama');
  await page.getByRole('textbox',{name:'Lokasi',exact:true}).fill('Kota Utara');
  await page.getByRole('textbox',{name:'Sudut pandang'}).fill('Raka');
  await page.waitForFunction(async()=>await new Promise(resolve=>{const r=indexedDB.open('keyval-store');r.onsuccess=()=>{const db=r.result;const t=db.transaction('keyval');const g=t.objectStore('keyval').get('fictify-nodes');g.onsuccess=()=>resolve(g.result?.[0]?.scene?.pov==='Raka');t.oncomplete=()=>db.close();};r.onerror=()=>resolve(false);}));
  await library();
  await page.getByRole('heading',{name:'Perpustakaan novel',exact:true}).waitFor();
  const dl=page.waitForEvent('download');
  await page.getByRole('button',{name:'Backup file',exact:true}).click();
  const file=await dl;
  const backup=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.match(backup.nodes[0].content,/Naskah awal/);
  assert.equal(backup.nodes[0].scene.pov,'Raka');
  console.log('PASS: timeline metadata and complete backup');
  await page.getByRole('textbox',{name:'Judul novel baru'}).fill('Novel Kedua');
  await page.getByRole('button',{name:'Novel baru',exact:true}).click();
  await page.waitForFunction(()=>localStorage.getItem('fictify-active-workspace')!=='legacy');
  await editor.waitFor();
  assert.doesNotMatch(await editor.innerText(),/Naskah awal/);
  await editor.fill('Cerita kedua terpisah.');
  await waitForDraft('Cerita kedua terpisah.');
  await library();
  await page.getByRole('heading',{name:'Perpustakaan novel',exact:true}).waitFor();
  await page.locator('article').filter({hasText:'Novel Saya'}).getByRole('button',{name:'Buka',exact:true}).click();
  await page.waitForFunction(()=>localStorage.getItem('fictify-active-workspace')==='legacy');
  await editor.waitFor();
  assert.match(await editor.innerText(),/Naskah awal/);
  assert.doesNotMatch(await editor.innerText(),/Cerita kedua/);
  console.log('PASS: switching novels preserves isolated content');
  const other=await context.newPage();
  await other.goto(url);
  await other.getByRole('heading',{name:'FICTIFY sudah terbuka'}).waitFor();
  await other.close();
  console.log('PASS: concurrent tab protection');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Buka menu'}).click();
  await page.getByRole('button',{name:/Perpustakaan novel/}).click();
  await page.getByRole('heading',{name:'Perpustakaan novel',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile navigation and no uncaught browser errors');
}finally{await browser?.close();server.kill();}
