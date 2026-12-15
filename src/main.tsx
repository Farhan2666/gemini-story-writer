import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { migrateFromLocalStorage } from './utils/storage'
import { initializeWorkspace } from './utils/project'

if(import.meta.env.PROD && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>{void navigator.serviceWorker.register('/sw.js').catch(error=>console.warn('Offline shell belum tersedia',error));});
}

const root=createRoot(document.getElementById('root')!)
function message(title:string,detail:string) {
  root.render(<main className="min-h-dvh flex items-center justify-center p-6 bg-gray-950 text-gray-100"><section className="max-w-md space-y-4"><h1 className="text-2xl font-semibold">{title}</h1><p className="text-gray-400">{detail}</p><button className="rounded-lg bg-purple-600 px-4 py-2" onClick={()=>location.reload()}>Coba lagi</button></section></main>)
}
async function boot() {
  try {
    await migrateFromLocalStorage()
    await initializeWorkspace()
    root.render(<StrictMode><App/></StrictMode>)
  } catch {
    message('Penyimpanan tidak tersedia','FICTIFY tidak dapat membuka IndexedDB. Periksa pengaturan browser dan jangan hapus data situs sebelum membuat cadangan.')
  }
}
// Prevent two tabs from overwriting the same browser workspace where Web Locks is supported.
if (navigator.locks) {
  void navigator.locks.request('fictify-writer-v1',{ifAvailable:true},async lock=>{
    if(!lock){message('FICTIFY sudah terbuka','Tutup tab FICTIFY lainnya, lalu coba lagi. Ini melindungi naskah dari perubahan bersamaan.');return}
    await boot()
    await new Promise<void>(()=>{})
  }).catch(()=>message('Tidak dapat membuka studio','Coba muat ulang halaman.'))
} else void boot()
