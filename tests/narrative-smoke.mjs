import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'inherit'});
const url='http://127.0.0.1:4174';
let browser;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(){for(let i=0;i<80;i++){try{if((await fetch(url)).ok)return}catch{}await sleep(250)}throw new Error('Preview unavailable')}
const title='Bab 1: Kunci perak';
const opening='Raka menyimpan kunci perak di sakunya. Hujan membasahi tangga stasiun yang ditinggalkan. Ia mengenali bekas cat biru pada pintu, tetapi nama yang tergores di atas gagang bukan nama ibunya.\n\nSeorang penjaga mengangkat lentera. "Kau datang terlalu pagi," katanya. Raka menggeleng, lalu menunjukkan surat yang telah dilipat empat kali. Penjaga membaca alamat itu tanpa menyentuh kertasnya. Dari ujung peron terdengar besi beradu.\n\nRaka mengikuti jejak air di lantai hingga tiba di ruangan kecil. Di atas meja terdapat peta kota tua. Ia tidak membuka laci terakhir karena tanda merah di tepinya mengingatkannya pada peringatan sang ayah. Ketika penjaga berbalik, Raka menyelipkan peta itu ke bawah jaket. Ia kini punya alasan untuk kembali sebelum fajar.';
const continuation='Raka mendengar langkah di balik dinding. Ia menyentuh saku jaketnya, memastikan kunci perak masih ada. Penjaga berdiri di ambang pintu sambil merapikan sumbu lentera.\n\n"Jangan lewat terowongan," kata penjaga. Kali ini Raka tidak mengangguk. Peta yang dibawanya menunjukkan jalan lain, tetapi tanda di persimpangan sudah pudar. Ia memilih lorong sempit di sisi utara.\n\nAngin dingin membawakan bau kayu basah. Di tengah lorong ia menemukan nama yang sama dengan ukiran pada pintu stasiun. Nama itu diulang pada tiga papan, masing-masing menunjuk tempat berbeda. Raka memutuskan mencatatnya daripada memilih secara terburu-buru. Saat suara langkah berhenti, ia menyadari seseorang menunggunya di luar.';
const plot=[{title,chapter_type:'Action/Scene',story_beat:'Raka menemukan petunjuk di stasiun.',goal:'Temukan asal kunci.',ending:'Raka mendapatkan peta.'},{title:'Bab 2: Lorong',chapter_type:'Reaction/Sequel',story_beat:'Menafsirkan peta.',goal:'Temukan jalur utara.',ending:'Raka menemukan nama.'},{title:'Bab 3: Jawaban',chapter_type:'Action/Scene',story_beat:'Konfrontasi.',goal:'Pecahkan misteri.',ending:'Rahasia ditemukan.'}];
const node={id:'opening',type:'chapter',parentId:null,title,outlineId:'test-outline',outlineIndex:0,content:'<h2>'+title+'</h2><p></p>'};
const snapshot={version:'4.0',nodes:[node],novelMeta:{premise:'Misteri stasiun tua dan kunci perak.',targetBabCount:3,generatedBabCount:1,plotInduk:plot,chapterSummaries:{},isComplete:false,outlineId:'test-outline',loreState:{unresolved_mysteries:[],character_status:[],recent_events_summary:''}},characters:[],world:{},notes:'',relationships:[],mindmapPositions:{},bookCover:null,writingStyle:'lugas',storyBible:{rules:{genre:'Misteri',language:'Indonesia',wordsPerChapter:300},threads:[]}};
try{
  await ready();
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  let dialogs=0;page.on('dialog',d=>{dialogs++;d.accept()});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const calls=[];let truncate=false,delayWriter=false,writerCount=0,failMemory=false;
  const seed='Di ujung lorong, Lila menemukan pintu dengan ukiran burung.';
  const added=['Ia menggeser jemarinya di atas ukiran itu dan mendengar suara halus dari balik pintu. Seseorang sedang menunggu di dalam ruangan.', 'Dari celah pintu muncul cahaya biru. Lila menahan napas, lalu mengeluarkan kunci kecil yang diwariskan oleh neneknya sejak malam terakhir mereka bertemu.', 'Saat kunci berputar, Lila mendengar denting jam tua. Ia membuka pintu perlahan dan melihat sebuah tangga yang turun menuju ruang bawah tanah.'];
  let continueCount=0,continueRepeat=false,continueDelay=false,continueOverride='',continueTruncate=false;
  await page.route('https://generativelanguage.googleapis.com/**',async route=>{
    const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};
    if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return;}
    const body=route.request().postDataJSON();
    const prompt=body.systemInstruction?.parts?.[0]?.text||'';
    const input=body.contents?.[0]?.parts?.[0]?.text||'';
    const stage=/\[FICTIFY:(\w+)\]/.exec(prompt)?.[1]||'unknown';calls.push({stage,input});
    let text='',finishReason='STOP';
    if(stage==='CONTINUE'){
      if(continueDelay)await sleep(2500);
      if(continueTruncate){text='Kelanjutan terpotong';finishReason='MAX_TOKENS';continueTruncate=false;}
      else if(continueOverride){text=continueOverride;continueOverride='';}
      else if(continueRepeat){text=added[0];continueRepeat=false;}
      else{text=(continueCount===0?seed+'\n\n':'')+added[Math.min(continueCount++,added.length-1)];}
    }else if(stage==='WRITER'){
      if(delayWriter){await sleep(3500);}
      if(truncate){finishReason='MAX_TOKENS';text='Bagian bab yang terpotong';truncate=false;}
      else{text=writerCount++===0?opening:continuation;}
    }else if(stage==='DIRECTOR'){text='Adegan 1: tujuan dan hambatan. Adegan 2: petunjuk serta konsekuensi.';}
    else if(stage==='CRITIC'){const scores=Object.fromEntries(['continuity','prose','character','dialogue','pacing','emotion','originality','grammar'].map(k=>[k,90]));text=JSON.stringify({scores,findings:[]});}
    else if(stage==='EDITOR'){text=writerCount===1?opening:continuation;}
    else if(stage==='MEMORY'){if(failMemory){text='not a valid memory';failMemory=false;}else text=JSON.stringify({summary:'Raka menelusuri petunjuk.',facts:input.includes('Raka menyimpan kunci perak di sakunya.')?[{kind:'inventory_add',entity:'Raka',detail:'kunci perak',quote:'Raka menyimpan kunci perak di sakunya.'}]:[]});}
    else{text='OK';}
    try{await route.fulfill({status:200,headers:{...cors,'content-type':'application/json'},body:JSON.stringify({candidates:[{finishReason,content:{parts:[{text}]}}]})});}catch{/* request can be canceled */}
  });
  const editor=page.locator('.ProseMirror');
  const db=async key=>page.evaluate(async k=>await new Promise((resolve,reject)=>{const req=indexedDB.open('keyval-store');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const d=req.result;const tx=d.transaction('keyval');const r=tx.objectStore('keyval').get(k);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>d.close()}}),key);
  const waitUntil=async (fn,message)=>{for(let i=0;i<120;i++){if(await fn())return;await sleep(250)}throw new Error(message)};
  await page.goto(url);await editor.waitFor();
  await page.evaluate(()=>{sessionStorage.setItem('fictify-api-key','mock-fixture-key');localStorage.setItem('fictify-api-provider','gemini');localStorage.setItem('fictify-api-model','gemini-2.5-flash')});
  const dock=page.getByRole('region',{name:'Lanjutkan naskah'});
  await page.setViewportSize({width:390,height:844});
  await editor.fill(seed);
  await waitUntil(async()=>(await db('fictify-nodes'))?.[0]?.content.includes(seed),'seed not saved');
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await waitUntil(async()=>(await db('fictify-nodes'))?.[0]?.content.includes(added[0]),'continuation not saved');
  assert.equal((await editor.innerText()).split(seed).length,2);
  assert.ok((await editor.innerText()).includes(added[0]));
  assert.equal((await db('fictify-nodes')).length,1);
  await dock.getByRole('combobox',{name:'Panjang kelanjutan'}).selectOption('600');
  await dock.getByRole('button',{name:'Opsi kelanjutan'}).click();
  await dock.getByRole('textbox',{name:'Arahan lanjutan'}).fill('Buat suasana lebih tegang');
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await waitUntil(async()=>(await db('fictify-nodes'))?.[0]?.content.includes(added[1]),'second continuation not saved');
  assert.ok(calls.filter(c=>c.stage==='CONTINUE').at(-1).input.includes(added[0]));
  assert.ok(calls.filter(c=>c.stage==='CONTINUE').at(-1).input.includes('Buat suasana lebih tegang'));
  assert.equal((await db('fictify-nodes')).length,1);
  console.log('PASS: visible mobile direct continuation, repeat without outline, preserved source and author direction');
  await dock.getByRole('checkbox',{name:'Tinjau hasil sebelum ditambahkan'}).check();
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await dock.getByRole('button',{name:'Tambahkan ke bab'}).waitFor();
  assert.ok(!(await editor.innerText()).includes(added[2]));
  await dock.getByRole('button',{name:'Tambahkan ke bab'}).click();
  await waitUntil(async()=>(await db('fictify-nodes'))?.[0]?.content.includes(added[2]),'preview append not saved');
  await page.reload();await editor.waitFor();
  assert.ok((await editor.innerText()).includes(seed));
  assert.ok((await editor.innerText()).includes(added[2]));
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).waitFor();
  continueRepeat=true;
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await dock.getByText(/Kelanjutan kosong, terlalu pendek, atau hanya mengulang tulisan lama|AI mengulang bagian naskah lama/).waitFor();
  assert.equal((await editor.innerText()).split(added[0]).length,2);
  continueDelay=true;
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await dock.getByRole('button',{name:'Hentikan kelanjutan'}).click();
  await dock.getByText('Proses dihentikan. Naskah tidak diubah.',{exact:true}).waitFor();
  continueDelay=false;
  assert.equal((await db('fictify-nodes')).length,1);
  console.log('PASS: optional preview, reload, echo rejection and cancel without changing manuscript');
  // The primary next-chapter button also works without an outline.
  const originalFree=(await db('fictify-nodes'))[0].content;
  await page.getByRole('button',{name:'Fast',exact:true}).click();
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).click();
  await page.getByText('Draf lokal · belum masuk naskah',{exact:true}).waitFor();
  assert.equal((await db('fictify-novel-meta')).pendingDraft.title,'Bab 2');
  const beforeFreeApprove=calls.length,dialogsBefore=dialogs;
  await context.setOffline(true);
  await dock.getByRole('button',{name:'Setujui Bab',exact:true}).click();
  await waitUntil(async()=>(await db('fictify-nodes')).length===2,'freeform second chapter not saved');
  assert.equal(calls.length,beforeFreeApprove);
  assert.equal(dialogs,dialogsBefore);
  assert.equal((await db('fictify-nodes'))[0].content,originalFree);
  assert.equal((await db('fictify-nodes'))[1].title,'Bab 2');
  await editor.getByText('Raka menyimpan kunci perak di sakunya.',{exact:false}).waitFor();
  await context.setOffline(false);
  writerCount=0;
  console.log('PASS: freeform next chapter, one-click offline approval, original chapter unchanged');
  await dock.getByRole('button',{name:'Auto Novel',exact:true}).click();
  await page.getByRole('button',{name:'Buat pratinjau kerangka',exact:true}).waitFor();
  await page.setViewportSize({width:1440,height:900});
  await page.getByTestId('studio-sidebar').getByRole('button',{name:'Perpustakaan novel',exact:true}).click();
  await page.getByRole('heading',{name:'Perpustakaan novel',exact:true}).waitFor();
  await page.locator('input[type=file][accept=".fictify,.json"]').last().setInputFiles({name:'fixture.fictify',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
  await waitUntil(async()=>{try{return (await db('fictify-novel-meta'))?.outlineId==='test-outline'}catch{return false}},'import did not commit');
  await editor.waitFor();
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).waitFor();
  await page.evaluate(()=>{sessionStorage.setItem('fictify-api-key','mock-fixture-key');localStorage.setItem('fictify-api-provider','gemini');localStorage.setItem('fictify-api-model','gemini-2.5-flash')});
  await page.getByRole('button',{name:'Balanced',exact:true}).click();
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).click();
  await page.getByText('Draf lokal · belum masuk naskah',{exact:true}).waitFor();
  assert.equal((await db('fictify-nodes')).length,1);
  assert.doesNotMatch((await db('fictify-nodes'))[0].content,/Raka menyimpan/);
  assert.ok((await db('fictify-novel-meta')).pendingDraft);
  assert.ok(calls.some(c=>c.stage==='CRITIC'));
  await page.reload();await editor.waitFor();
  await page.getByText('Draf lokal · belum masuk naskah',{exact:true}).waitFor();
  const beforeFirstApprove=calls.length,firstDialogs=dialogs;
  await page.evaluate(()=>sessionStorage.removeItem('fictify-api-key'));
  await page.getByRole('button',{name:'Setujui & simpan bab',exact:true}).click();
  await waitUntil(async()=>!(await db('fictify-novel-meta'))?.pendingDraft,'approved draft not committed');
  assert.equal(calls.length,beforeFirstApprove);assert.equal(dialogs,firstDialogs);
  await page.evaluate(()=>sessionStorage.setItem('fictify-api-key','mock-fixture-key'));
  const first=(await db('fictify-nodes'))[0];
  assert.equal(first.id,'opening');assert.match(first.content,/Raka menyimpan/);assert.ok(first.quality?.reviewed);
  assert.equal((await db('fictify-novel-meta')).memoryRecords?.opening,undefined);
  console.log('PASS: balanced generation, persisted preview and opening approval without API key');

  // Reload an approved chapter containing quoted dialogue to exercise canonical HTML fingerprints.
  await page.reload();await editor.waitFor();
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).waitFor();
  await page.getByRole('button',{name:'Fast',exact:true}).click();
  truncate=true;
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).click();
  await page.getByText(/Jawaban AI terpotong oleh batas token/).waitFor();
  assert.equal((await db('fictify-nodes')).length,1);
  assert.ok(!(await db('fictify-novel-meta')).pendingDraft);
  console.log('PASS: truncated provider result rejected');
  await page.getByRole('button',{name:'Professional',exact:true}).click();
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).click();
  await page.getByText('Draf lokal · belum masuk naskah',{exact:true}).waitFor();
  const staged=(await db('fictify-novel-meta')).pendingDraft;
  assert.equal(staged.outlineIndex,1);assert.ok(staged.quality.reviewed);
  assert.ok(calls.some(c=>c.stage==='DIRECTOR'));assert.ok(calls.some(c=>c.stage==='EDITOR'));
  assert.ok(calls.filter(c=>c.stage==='WRITER').some(c=>c.input.includes('kunci perak')));
  assert.equal((await db('fictify-nodes')).length,1);
  assert.ok((await db('fictify-novel-meta')).memoryRecords.opening.facts.some(f=>f.detail==='kunci perak'));
  const edited='Naskah diubah setelah draf dibuat. Raka menyimpan kunci perak di sakunya.';
  await editor.fill(edited);
  await waitUntil(async()=>(await db('fictify-nodes'))[0].content.includes(edited),'edit not saved');
  const beforeApprove=calls.length,approveDialogs=dialogs;
  await dock.getByRole('button',{name:'Setujui Bab',exact:true}).click();
  await waitUntil(async()=>(await db('fictify-nodes')).length===2&&!(await db('fictify-novel-meta')).pendingDraft,'second chapter approval failed');
  assert.equal(calls.length,beforeApprove);assert.equal(dialogs,approveDialogs);
  const approved=await db('fictify-nodes'),second=approved[1];
  assert.ok(approved[0].content.includes(edited));
  assert.equal(second.outlineIndex,1);assert.equal(second.title,plot[1].title);
  assert.ok(!(await db('fictify-novel-meta')).memoryRecords?.opening);
  await waitUntil(async()=>(await editor.innerText()).includes('Raka mendengar langkah'),'did not open approved chapter');
  console.log('PASS: changed source does not block approval; opens new chapter and preserves edits');
  // Even from an older chapter, next chapter follows the latest written chapter.
  await page.getByTestId('studio-sidebar').getByRole('button',{name:title,exact:true}).click();
  await waitUntil(async()=>(await editor.innerText()).includes(edited),'first chapter navigation failed');
  await page.getByRole('button',{name:'Balanced',exact:true}).click();
  failMemory=true;delayWriter=true;
  await dock.getByRole('button',{name:'Buat Bab Berikutnya',exact:true}).click();
  await page.getByText('Menulis draf',{exact:true}).waitFor();
  assert.ok(calls.filter(c=>c.stage==='WRITER').at(-1).input.includes(plot[2].title));
  await page.getByRole('button',{name:'Batalkan proses',exact:true}).click();
  await page.getByText('Proses dibatalkan. Naskah tetap aman.',{exact:true}).waitFor();
  delayWriter=false;
  assert.equal((await db('fictify-nodes')).length,2);
  assert.ok(!(await db('fictify-novel-meta')).pendingDraft);
  console.log('PASS: next chapter from older chapter, invalid memory falls back, cancellation safe');
  await page.getByTestId('studio-sidebar').getByRole('button',{name:plot[1].title,exact:true}).click();
  await waitUntil(async()=>(await editor.innerText()).includes('Raka mendengar langkah'),'second chapter navigation failed');
  const beforeExtend=(await db('fictify-nodes'))[1].content;
  continueTruncate=true;
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await dock.getByText(/Jawaban AI terpotong oleh batas token/).waitFor();
  assert.equal((await db('fictify-nodes'))[1].content,beforeExtend);
  const extra='Penjaga mengangkat lentera lebih tinggi. Raka berhenti di dekat tangga batu ketika mendengar derit pintu dari sisi lain stasiun.';
  continueOverride=extra;
  await dock.getByRole('button',{name:'Perpanjang Bab Ini',exact:true}).click();
  await waitUntil(async()=>(await db('fictify-nodes'))[1].content.includes(extra),'outlined chapter extension not saved');
  assert.equal((await db('fictify-nodes')).length,2);
  assert.ok((await db('fictify-nodes'))[0].content.includes(edited));
  console.log('PASS: extend second chapter without changing chapter one');
  assert.deepEqual(errors,[]);

}finally{await browser?.close();server.kill();}
