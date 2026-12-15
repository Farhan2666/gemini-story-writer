import {useMemo,useState} from 'react';
import type {StoryNode} from '../types';
import {plainText} from '../utils/project';

export function replaceTextInHTML(html:string,query:string,replacement:string,caseSensitive:boolean) {
  if(!query)return {html,count:0};
  const doc=new DOMParser().parseFromString(html,'text/html');
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
  let count=0,n:Node|null;
  const escaped=Array.from(query).map(c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
  const pattern=new RegExp(escaped,caseSensitive?'g':'gi');
  while((n=walker.nextNode())) {
    if(n.parentElement?.closest('script,style'))continue;
    n.textContent=(n.textContent||'').replace(pattern,()=>{count++;return replacement});
  }
  return {html:count?doc.body.innerHTML:html,count};
}
interface Props{nodes:StoryNode[];onOpen:(id:string)=>void;onReplace:(query:string,value:string,sensitive:boolean)=>Promise<void>;disabled:boolean}
export default function ManuscriptSearch({nodes,onOpen,onReplace,disabled}:Props){
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[replacement,setReplacement]=useState(''),[sensitive,setSensitive]=useState(false),[working,setWorking]=useState(false),[message,setMessage]=useState('');
  const results=useMemo(()=>!query.trim()?[]:nodes.filter(n=>n.type==='chapter').map(n=>({n,count:replaceTextInHTML(n.content||'',query,'',sensitive).count})).filter(x=>x.count>0),[nodes,query,sensitive]);
  const total=results.reduce((a,x)=>a+x.count,0);
  return <div className="border-b border-gray-800 px-3 py-2"><button onClick={()=>setOpen(v=>!v)} className="text-xs font-semibold text-purple-300" aria-expanded={open}>Cari &amp; ganti naskah {open?'−':'+'}</button>{open&&<section className="mt-3 space-y-2"><div className="grid sm:grid-cols-2 gap-2"><input aria-label="Cari teks naskah" className="rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Kata atau frasa"/><input aria-label="Ganti dengan" className="rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm" value={replacement} onChange={e=>setReplacement(e.target.value)} placeholder="Ganti dengan"/></div><div className="flex flex-wrap gap-3 items-center"><label className="flex gap-1.5 items-center text-xs text-gray-400"><input type="checkbox" checked={sensitive} onChange={e=>setSensitive(e.target.checked)}/> Huruf besar/kecil</label><span className="text-xs text-gray-400">{total} kecocokan dalam {results.length} bab</span><button disabled={disabled||working||!total} onClick={async()=>{if(!confirm('Ganti '+total+' kecocokan? Cadangan dibuat terlebih dahulu.'))return;setWorking(true);setMessage('');try{await onReplace(query,replacement,sensitive);setMessage('Penggantian selesai. Cadangan tersedia di perpustakaan.')}catch(e){setMessage(e instanceof Error?e.message:'Penggantian gagal.')}finally{setWorking(false)}}} className="rounded-lg bg-purple-600 px-3 py-2 text-xs text-white disabled:opacity-40">Ganti semua</button></div><p className="text-xs text-gray-500">Pencarian literal dalam potongan teks berformat sama; frasa yang melintasi format berbeda mungkin tidak terhitung.</p>{message&&<p role="status" className="text-xs text-purple-300">{message}</p>}<div className="max-h-36 overflow-y-auto space-y-1">{results.map(({n,count})=><button key={n.id} disabled={disabled||working} onClick={()=>onOpen(n.id)} className="w-full text-left rounded-lg border border-gray-800 px-3 py-2"><span className="text-sm">{n.title} · {count}</span><p className="text-xs text-gray-500 truncate">{plainText(n.content||'').slice(0,120)}</p></button>)}</div></section>}</div>;
}
