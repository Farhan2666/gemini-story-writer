import type {NarrativeDraft,NarrativeMode,ChapterQuality} from '../types';
import {MODE_LABELS,RUBRIC} from '../utils/narrativeEngine';

interface Props {mode:NarrativeMode;setMode:(mode:NarrativeMode)=>void;previewFirst:boolean;setPreviewFirst:(value:boolean)=>void;draft?:NarrativeDraft;quality?:ChapterQuality;busy:boolean;stage:string;error:string;canGenerate:boolean;onGenerate:()=>void;onAccept:()=>void;onDiscard:()=>void;onCancel:()=>void}
const button='rounded-lg border border-gray-700 px-3 py-2.5 text-xs font-medium hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed';
function QualityReport({quality:q}:{quality:ChapterQuality}){
  return <section className="space-y-3" aria-label="Evaluasi kualitas">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-sm">Quality report</h3><span className="text-xs text-gray-400">{q.words} / {q.target} kata · {q.requests} panggilan produksi AI</span></div>
    {q.score!==null?<><div className="flex items-baseline gap-2"><strong className="text-2xl text-purple-300">{q.score}/100</strong><span className="text-xs text-gray-400">Estimasi penilaian AI, bukan sertifikasi penerbit.</span></div><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{RUBRIC.map(([k,_,label])=><div key={k} className="rounded-lg border border-gray-800 p-2"><p className="text-xs text-gray-400">{label}</p><p className="text-sm font-semibold tabular-nums">{q.scores?.[k]??'—'}</p></div>)}</div></>:<p className="text-xs text-gray-400">Belum dievaluasi secara sastra; hanya pemeriksaan lokal atau evaluasi AI gagal.</p>}
    {q.revisionApplied&&<p className="text-xs text-purple-300">Revisi dipilih setelah evaluasi ulang, berdasarkan hasil pemeriksaan internal.</p>}
    {q.flags.map((f,i)=><p key={i} className="text-xs text-amber-300">• {f}</p>)}
    {q.findings.map((f,i)=><article key={i} className="rounded-lg border border-gray-700 p-3 space-y-1"><p className={'text-xs font-semibold '+(f.severity==='high'?'text-red-300':'text-amber-300')}>{f.severity.toUpperCase()} · {RUBRIC.find(([k])=>k===f.aspect)?.[2]||f.aspect}</p><blockquote className="text-xs italic text-gray-400">“{f.quote}”</blockquote><p className="text-sm">{f.finding}</p><p className="text-xs text-gray-400">{f.suggestion}</p></article>)}
    <p className="text-xs text-gray-500">Tidak adanya temuan bukan jaminan bebas kesalahan. Penulis tetap perlu meninjau isi, kanon, dan gaya.</p>
  </section>
}
export default function NarrativePanel({mode,setMode,previewFirst,setPreviewFirst,draft,quality,busy,stage,error,canGenerate,onGenerate,onAccept,onDiscard,onCancel}:Props){
  const costs={fast:'1 panggilan penulisan; pemeriksaan lokal.',balanced:'2–4 panggilan produksi; kritik dan revisi bila perlu.',professional:'Hingga 5 panggilan produksi; perencanaan adegan, kritik, revisi dan evaluasi ulang.'};
  const caution=draft&&(!draft.quality.reviewed||draft.quality.score===null||draft.quality.score<85||draft.quality.flags.length>0||draft.quality.findings.some(f=>f.severity==='high'));
  return <section className="border-b border-gray-800 bg-gray-900/60 p-3 sm:p-4 space-y-3" aria-label="Narrative Engine">
    <div><h2 className="text-sm font-semibold">Auto Novel · Tulis bab</h2><p className="text-xs text-gray-400 mt-1">AI menulis langsung ke bab kosong yang dipilih. Bab yang sudah berisi tulisan tidak ditimpa.</p></div>
    <details className="rounded-lg border border-gray-800 px-3 py-2">
      <summary className="cursor-pointer text-xs text-gray-400">Opsi penulisan lanjutan</summary>
      <div className="mt-3 space-y-3">
        <div className="grid grid-cols-3 gap-1">{(Object.keys(MODE_LABELS) as NarrativeMode[]).map(m=><button key={m} aria-pressed={mode===m} disabled={busy||!!draft} onClick={()=>setMode(m)} className={'rounded-lg border px-1.5 py-2 text-xs font-semibold '+(mode===m?'bg-purple-600 border-purple-500 text-white':'border-gray-700 text-gray-300 hover:bg-gray-800')}>{MODE_LABELS[m]}</button>)}</div>
        <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={previewFirst} disabled={busy||!!draft} onChange={e=>setPreviewFirst(e.target.checked)}/> Tinjau bab sebelum disimpan</label>
        <p className="text-xs text-gray-400">{costs[mode]} Mode Fast tidak meminta evaluasi atau ekstraksi memori tambahan. Pratinjau bersifat opsional.</p>
      </div>
    </details>
    {stage&&<div className="flex flex-wrap justify-between items-center gap-2 rounded-lg border border-purple-500/30 px-3 py-2" role="status"><span className="text-sm text-purple-200">{stage}</span><button onClick={onCancel} className={button}>Batalkan proses</button></div>}
    {error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}
    {draft?<div className="space-y-3 rounded-xl border border-purple-500/30 p-3">
      <p className="text-xs font-semibold text-purple-300">Draf lokal · belum masuk naskah</p><h3 className="font-semibold break-words">{draft.title}</h3>
      <details><summary className="cursor-pointer text-xs text-gray-400">Rencana adegan</summary><p className="mt-2 whitespace-pre-wrap text-sm text-gray-300">{draft.plan}</p></details>
      <div className="rounded-lg bg-gray-950 p-4 max-h-[60vh] overflow-y-auto"><p className="whitespace-pre-wrap font-serif leading-relaxed text-sm text-gray-200">{draft.text}</p></div>
      <details><summary className="cursor-pointer text-xs text-gray-400">Lihat saran kualitas (opsional)</summary><div className="mt-3"><QualityReport quality={draft.quality}/></div></details>
      {caution&&<p className="text-xs text-amber-300">Catatan AI bersifat saran. Kamu tetap bebas menyetujui draf ini.</p>}
      <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={onAccept} className="rounded-lg bg-purple-600 px-4 py-2.5 text-white text-sm font-semibold disabled:opacity-40">Setujui & simpan bab</button><button disabled={busy} onClick={()=>{if(confirm('Buang draf ini? Naskah yang sudah ada tidak berubah.'))onDiscard();}} className={button}>Buang draf</button></div>
      <p className="text-xs text-gray-400">Satu klik langsung menyimpan bab. Memori lokal digunakan saat pembuatan bab berikutnya. Tulisan sebelumnya tidak akan dihapus.</p>
    </div>:<button disabled={busy||!canGenerate} onClick={onGenerate} className="w-full rounded-lg bg-purple-600 px-4 py-2.5 text-white text-sm font-semibold disabled:opacity-40" >{previewFirst?'Buat draf bab':'Tulis bab otomatis'}</button>}
    {!draft&&quality&&<details><summary className="cursor-pointer text-xs text-gray-400">Laporan kualitas bab aktif</summary><div className="mt-3"><QualityReport quality={quality}/></div></details>}
  </section>;
}
