import {useEffect,useRef,useState} from 'react';
import type {Editor} from '@tiptap/react';
import {Wand2,BookOpen,ChevronUp,ChevronDown} from 'lucide-react';
import type {WritingStyle} from '../utils/novelGenerator';
import {continueStory} from '../utils/storyContinuation';
import {countWords} from '../utils/narrativeEngine';

interface Props{
 editor:Editor|null;chapterId:string;ready:boolean;online:boolean;busy:boolean;style:WritingStyle;
 setBusy:(value:boolean)=>void;isCurrent:()=>boolean;beforeApply:()=>Promise<void>;openOutliner:()=>void;
 pendingDraft:boolean;hasOutline:boolean;nextTitle:string;onNext:()=>void;onApprove:()=>void;onNotify:(message:string)=>void;
}
export default function ContinuationPanel({editor,chapterId,ready,online,busy,style,setBusy,isCurrent,beforeApply,openOutliner,pendingDraft,hasOutline,nextTitle,onNext,onApprove,onNotify}:Props){
  const [words,setWords]=useState(300),[direction,setDirection]=useState(''),[options,setOptions]=useState(false);
  const [preview,setPreview]=useState(false),[running,setRunning]=useState(false);
  const [notice,setNotice]=useState(''),[proposal,setProposal]=useState<{original:string;text:string}|null>(null);
  const controller=useRef<AbortController|null>(null),mounted=useRef(true),locked=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort();}},[]);
  const assertCurrent=(original:string,signal:AbortSignal)=>{
    signal.throwIfAborted();
    if(!mounted.current||!isCurrent()||!editor||editor.isDestroyed||editor.getHTML()!==original)throw new Error('Bab atau isi naskah berubah. Tidak ada tulisan yang ditimpa.');
  };
  const append=async(original:string,text:string,signal:AbortSignal)=>{
    assertCurrent(original,signal);
    await beforeApply();
    assertCurrent(original,signal);
    if(!editor)throw new Error('Editor tidak tersedia.');
    const blocks=text.split(/\n+/).filter(p=>p.trim()).map(p=>({type:'paragraph',content:[{type:'text',text:p.trim()}]}));
    // Insert only new paragraph nodes at the document end; do not replace existing rich text.
    if(!editor.commands.insertContentAt(editor.state.doc.content.size,blocks))throw new Error('Gagal menambahkan kelanjutan.');
    setNotice(countWords(text)+' kata ditambahkan ke bab yang sama.');
    onNotify('Tulisan ditambahkan ke bab aktif. Buat Bab Berikutnya untuk bab baru.');
    setProposal(null);
  };
  const start=async(applying=false)=>{
    if(!editor||!ready||busy||locked.current||(!online&&!applying))return;
    if(applying&&!proposal)return;

    locked.current=true;setRunning(true);setBusy(true);setNotice('');
    const c=new AbortController();controller.current=c;
    const original=applying?proposal!.original:editor.getHTML();
    try{
      assertCurrent(original,c.signal);
      if(applying){await append(original,proposal!.text,c.signal);return;}
      setProposal(null);
      const existing=editor.getText();
      if(!existing.trim()&&!direction.trim()&&!hasOutline)throw new Error('Tulis sedikit cerita atau masukkan arahan awal terlebih dahulu.');
      const text=await continueStory({chapterId,existing,direction:direction.trim(),words,style,signal:c.signal});
      assertCurrent(original,c.signal);
      if(preview){setProposal({original,text});setNotice('Pratinjau siap. Naskah belum diubah.');}
      else await append(original,text,c.signal);
    }catch(e){if(mounted.current)setNotice(c.signal.aborted?'Proses dihentikan. Naskah tidak diubah.':e instanceof Error?e.message:'Gagal melanjutkan cerita.');}
    finally{locked.current=false;controller.current=null;setBusy(false);if(mounted.current)setRunning(false);}
  };
  return <section aria-label="Lanjutkan naskah" className="shrink-0 max-h-[50dvh] overflow-y-auto border-t border-gray-700 bg-gray-950 px-3 py-2 sm:px-5 space-y-2">
    {options&&<div className="max-w-3xl mx-auto space-y-2">
      <label className="block text-xs font-medium text-gray-300">Arahan lanjutan (opsional)<textarea aria-label="Arahan lanjutan" rows={2} maxLength={2000} disabled={busy} value={direction} onChange={e=>setDirection(e.target.value)} placeholder="Misal: lanjutkan pertarungan, buat dialog lebih panjang..." className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm"/></label>
      <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={preview} disabled={busy} onChange={e=>{setPreview(e.target.checked);setProposal(null)}}/> Tinjau hasil sebelum ditambahkan</label>
      <p className="text-xs text-gray-400">AI menambah prosa pada akhir bab aktif. Panjang adalah sasaran, bukan jaminan. Setiap klik memakai API pilihanmu.</p>
    </div>}
    {proposal&&<div className="max-w-3xl mx-auto rounded-lg border border-purple-500/40 p-3 space-y-2">
      <p className="text-xs text-purple-300">Pratinjau kelanjutan · {countWords(proposal.text)} kata</p><p className="max-h-[26vh] overflow-auto whitespace-pre-wrap text-sm text-gray-200">{proposal.text}</p>
      <div className="flex gap-2"><button disabled={busy} onClick={()=>void start(true)} className="rounded-lg bg-purple-600 px-3 py-2 text-sm text-white disabled:opacity-40">Tambahkan ke bab</button><button disabled={busy} onClick={()=>{setProposal(null);setNotice('Pratinjau dibuang.')}} className="rounded-lg border border-gray-700 px-3 py-2 text-sm">Buang pratinjau</button></div>
    </div>}
    <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2">
      <button disabled={!ready||busy||(!online&&!pendingDraft)||!!proposal} onClick={pendingDraft?onApprove:onNext} aria-label={pendingDraft?'Setujui Bab':'Buat Bab Berikutnya'} className="w-full min-h-11 rounded-lg bg-purple-600 px-3 py-2.5 text-sm text-white font-semibold hover:bg-purple-500 disabled:opacity-40">{pendingDraft?'Setujui Bab — simpan langsung':'Buat Bab Berikutnya · '+nextTitle}</button>
      <button disabled={!ready||!online||busy||!!proposal} onClick={()=>void start()} className="min-h-10 flex-1 min-w-[140px] flex items-center justify-center gap-2 rounded-lg border border-purple-500/60 bg-purple-950/30 px-3 py-2 text-sm font-semibold text-purple-200 hover:bg-purple-900/50 disabled:opacity-40"><Wand2 className="w-4 h-4 shrink-0"/>{running?'Sedang menulis…':'Perpanjang Bab Ini'}</button>
      <select aria-label="Panjang kelanjutan" disabled={busy} value={words} onChange={e=>setWords(Number(e.target.value))} className="min-h-10 rounded-lg border border-gray-700 bg-gray-900 px-2 py-2 text-xs"><option value={150}>150 kata</option><option value={300}>300 kata</option><option value={600}>600 kata</option><option value={1000}>1.000 kata</option></select>
      <button aria-label="Opsi kelanjutan" aria-expanded={options} disabled={running} onClick={()=>setOptions(v=>!v)} className="min-h-10 rounded-lg border border-gray-700 px-2.5 text-xs flex items-center gap-1">Opsi {options?<ChevronDown className="w-3 h-3"/>:<ChevronUp className="w-3 h-3"/>}</button>
      {running?<button onClick={()=>controller.current?.abort()} className="min-h-10 rounded-lg border border-red-500/50 px-3 text-xs text-red-300">Hentikan kelanjutan</button>:<button disabled={busy} onClick={openOutliner} className="min-h-10 rounded-lg border border-gray-700 px-3 text-xs flex items-center gap-1 text-purple-300"><BookOpen className="w-3.5 h-3.5"/>Auto Novel</button>}
    </div>
    {notice&&<p role="status" className="max-w-3xl mx-auto text-xs text-gray-300 break-words">{notice}</p>}
    {!online&&<p className="text-xs text-gray-400">Offline: tulis manual, sambungkan internet untuk AI.</p>}
  </section>;
}
