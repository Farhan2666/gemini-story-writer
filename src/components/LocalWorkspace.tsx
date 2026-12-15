import { useEffect, useState } from 'react';
import { BookOpen, Plus, DatabaseBackup, Download, History, Shield, Pencil, Upload } from 'lucide-react';
import { activeWorkspaceId, listWorkspaces, switchWorkspace, renameWorkspace, downloadProject, getRecovery, listLocalRevisions, saveLocalRevision, listLegacyRevisions } from '../utils/project';
import type { ProjectSnapshot, Workspace, LocalRevision } from '../utils/project';

interface Props {
  capture:()=>Promise<ProjectSnapshot>;
  onRestore:(data:unknown)=>Promise<void>;
  onBackup:()=>Promise<void>;
  busy:boolean;
}
const action='inline-flex items-center justify-center gap-2 rounded-lg border border-gray-700 px-3 py-2.5 text-sm font-medium hover:border-purple-400 hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed';
export default function LocalWorkspace({capture,onRestore,onBackup,busy}:Props) {
  const [rows,setRows]=useState<Workspace[]>([]);
  const [revisions,setRevisions]=useState<LocalRevision[]>([]);
  const [legacy,setLegacy]=useState<LocalRevision[]>([]);
  const [recovery,setRecovery]=useState<ProjectSnapshot>();
  const [title,setTitle]=useState('');
  const [working,setWorking]=useState(false);
  const [message,setMessage]=useState('');
  const active=activeWorkspaceId();
  const disabled=busy||working;
  const refresh=async()=>{
    const [workspaces,versions,old,saved]=await Promise.all([listWorkspaces(),listLocalRevisions(),listLegacyRevisions(),getRecovery()]);
    setRows(workspaces);setRevisions(versions);setLegacy(old);setRecovery(saved);
  };
  useEffect(()=>{void refresh().catch(()=>setMessage('Tidak dapat membaca penyimpanan lokal.'));},[]);
  const run=async(fn:()=>Promise<void>)=>{
    if(disabled)return;
    setWorking(true);setMessage('');
    try {await fn();await refresh();}
    catch(error){setMessage(error instanceof Error?error.message:'Operasi gagal. Naskah tidak boleh dihapus.');}
    finally{setWorking(false);}
  };
  const currentTitle=rows.find(w=>w.id===active)?.title||'Novel Saya';
  const open=async(id:string,newTitle?:string)=>{await switchWorkspace(id,await capture(),newTitle);window.location.reload();};
  return <main className="flex-1 overflow-y-auto p-4 sm:p-8" aria-label="Perpustakaan novel lokal">
    <div className="max-w-4xl mx-auto space-y-6">
      <header className="space-y-2"><div className="flex items-center gap-2 text-sm text-purple-400"><BookOpen className="w-4 h-4"/> FICTIFY STUDIO</div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Perpustakaan novel</h1><p className="text-sm text-gray-400 max-w-xl">Tulis tanpa akun. Naskah, karakter, dunia, dan cadangan tersimpan di browser ini.</p></header>
      <section className="rounded-2xl border border-gray-800 bg-gray-900/60 p-4 sm:p-5">
        <div className="flex gap-3 items-start"><Shield className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5"/><div><h2 className="font-semibold">Penyimpanan pribadi</h2><p className="text-sm text-gray-400 mt-1">Data tidak disinkronkan ke server FICTIFY. Permintaan AI tetap dikirim ke provider pilihan Anda. Cadangan file diperlukan bila data browser dibersihkan atau Anda berganti perangkat.</p></div></div>
      </section>
      <section className="space-y-3"><h2 className="font-semibold">Proyek aktif</h2>
        <div className="flex flex-wrap justify-between items-center gap-3 rounded-xl border border-purple-500/30 bg-gray-900 p-4"><div className="flex items-center gap-3"><BookOpen className="w-6 h-6 text-purple-400"/><div><h3 className="font-semibold break-words">{currentTitle}</h3><p className="text-xs text-emerald-400">Sedang dibuka</p></div></div><div className="flex flex-wrap gap-2"><button className={action} disabled={disabled} onClick={()=>void run(async()=>{const name=prompt('Judul novel',currentTitle)?.trim();if(name)await renameWorkspace(active,name,await capture());})}><Pencil className="w-4 h-4"/> Ubah nama</button><button className={action} disabled={disabled} onClick={()=>void run(onBackup)}><Download className="w-4 h-4"/> Backup file</button></div></div>
        <form className="flex flex-col sm:flex-row gap-2" onSubmit={e=>{e.preventDefault();if(title.trim())void run(()=>open(crypto.randomUUID(),title.trim()));}}><label className="flex-1"><span className="sr-only">Judul novel baru</span><input className="w-full rounded-lg border border-gray-700 bg-gray-950 px-4 py-3 text-sm" placeholder="Judul novel baru" value={title} onChange={e=>setTitle(e.target.value)} maxLength={140}/></label><button className="inline-flex justify-center gap-2 items-center rounded-lg bg-purple-600 px-4 py-3 text-white text-sm font-semibold disabled:opacity-40" disabled={disabled||!title.trim()}><Plus className="w-4 h-4"/> Novel baru</button></form>
        {rows.filter(w=>w.id!==active).map(w=><article key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 p-4"><div className="min-w-0"><h3 className="font-semibold break-words">{w.title}</h3><p className="text-xs text-gray-400">{w.snapshot.nodes.filter(n=>n.type==='chapter').length} bab</p></div><div className="flex gap-2"><button className={action} disabled={disabled} onClick={()=>void run(()=>open(w.id))}>Buka</button><button className={action} disabled={disabled} onClick={()=>downloadProject(w.snapshot,w.title.replace(/[^a-zA-Z0-9 _-]/g,'_')+'.fictify')}><Download className="w-4 h-4"/> Backup</button></div></article>)}
      </section>
      <section className="space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><h2 className="font-semibold flex items-center gap-2"><History className="w-4 h-4"/> Riwayat cadangan</h2><button className={action} disabled={disabled} onClick={()=>void run(async()=>{await saveLocalRevision(await capture());setMessage('Cadangan lokal tersimpan.');})}><DatabaseBackup className="w-4 h-4"/> Simpan versi</button></div>
        <p className="text-xs text-gray-400">Maksimal 10 versi per novel. Simpan file eksternal untuk arsip jangka panjang.</p>
        {recovery&&<button className={action} disabled={disabled} onClick={()=>void run(()=>onRestore(recovery))}>Pulihkan proyek sebelum perubahan terakhir</button>}
        {[...revisions,...legacy].map(r=><article key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-800 p-3"><div><p className="text-sm font-medium">{r.note}</p><p className="text-xs text-gray-400">{r.timestamp}</p></div><div className="flex gap-2"><button className={action} disabled={disabled} onClick={()=>downloadProject(r.snapshot)}>Unduh</button><button className={action} disabled={disabled} onClick={()=>void run(()=>onRestore(r.snapshot))}>Pulihkan</button></div></article>)}
        {!revisions.length&&!legacy.length&&<p className="text-sm text-gray-500">Belum ada cadangan. Buat satu versi pertama.</p>}
      </section>
      <section className="rounded-xl border border-gray-800 p-4"><h2 className="font-semibold mb-2">Impor file proyek</h2><label className={action+' cursor-pointer'}><Upload className="w-4 h-4"/> Pilih .fictify / .json<input type="file" className="sr-only" accept=".fictify,.json" disabled={disabled} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void run(async()=>{if(f.size>50*1024*1024)throw new Error('File terlalu besar.');await onRestore(JSON.parse(await f.text()));});}}/></label></section>
      {message&&<p role="status" className="rounded-lg border border-gray-700 px-4 py-3 text-sm">{message}</p>}
    </div>
  </main>;
}
