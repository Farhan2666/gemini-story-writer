import { useState, useRef, useEffect } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { generatePlotOutline, WRITING_STYLE_PROMPTS } from '../utils/novelGenerator';
import type { PlotBab, WritingStyle } from '../utils/novelGenerator';

interface OutlinerProps {
  onPlotGenerated: (premise: string, plotInduk: PlotBab[]) => void;
  existing?:{premise:string;plotInduk:PlotBab[]}|null;
  onUpdate:(premise:string,plot:PlotBab[])=>void;
  writingStyle: WritingStyle;
  onWritingStyleChange: (style: WritingStyle) => void;
}

const BAB_COUNT_OPTIONS = [5, 10, 15, 20, 25, 30, 40, 50];

const WRITING_STYLE_OPTIONS: { value: WritingStyle; label: string }[] = [
  { value: 'lugas', label: 'Lugas' },
  { value: 'puitis', label: 'Puitis' },
  { value: 'kasual', label: 'Kasual' },
  { value: 'epik', label: 'Epik' },
  { value: 'gelap', label: 'Gelap' },
];

export default function Outliner({ onPlotGenerated, writingStyle, onWritingStyleChange,existing,onUpdate }: OutlinerProps) {
  const [premise, setPremise] = useState(existing?.premise||'');
  const [preview,setPreview]=useState<PlotBab[]>(existing?.plotInduk.map(p=>({...p}))||[]);
  const [editingExisting,setEditingExisting]=useState(Boolean(existing));
  const [babCount, setBabCount] = useState(existing?.plotInduk.length||10);
  const [reviewFirst,setReviewFirst]=useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage,setErrorMessage]=useState('');
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);

  const generatePlot = async () => {
    if (!premise.trim() || isLoading) return;

    setErrorMessage('');setIsLoading(true);

    try {
      const plotInduk = await generatePlotOutline(premise, babCount);
      if(!mounted.current)return;
      setPreview(plotInduk);
      setEditingExisting(false);
      if(!reviewFirst)onPlotGenerated(premise,plotInduk);
    } catch (error: any) {
      console.error(error);
      if(mounted.current)setErrorMessage(error.message||'Gagal membuat outline.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-8 h-full overflow-y-auto flex flex-col items-center">
      <div className="max-w-2xl mx-auto w-full flex-1 flex flex-col justify-center">
        <div className="bg-gradient-to-br from-indigo-900/40 to-purple-900/40 border border-purple-500/30 rounded-2xl p-4 sm:p-8 shadow-2xl backdrop-blur-sm relative overflow-hidden">
          
          <div className="absolute top-0 right-0 -mr-16 -mt-16 text-purple-500/10 hidden sm:block">
            <Sparkles className="w-64 h-64" />
          </div>

          <div className="relative z-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-indigo-400 mb-2 flex items-center gap-3">
              <Sparkles className="w-6 h-6 sm:w-8 sm:h-8 text-purple-400" />
              Auto Novel
            </h2>
            <p className="text-gray-400 mb-6 sm:mb-8 leading-relaxed text-sm sm:text-base">
              Masukkan ide singkat atau premis cerita dan tentukan jumlah bab. FICTIFY akan membuat <span className="text-purple-300 font-semibold">Plot Induk</span> untuk seluruh bab, lalu menulisnya satu per satu saat Anda siap!
            </p>

            <div className="space-y-4 sm:space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Premis Cerita Utama</label>
                <textarea 
                  value={premise}
                  onChange={e => setPremise(e.target.value)}
                  disabled={isLoading}
                  className="w-full bg-gray-900/80 border border-purple-500/30 rounded-xl p-4 text-gray-100 focus:outline-none focus:border-purple-500 resize-none h-24 sm:h-32 shadow-inner text-sm"
                  placeholder="Contoh: Seorang koki jenius yang tidak sengaja menemukan resep masakan dari dunia iblis..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Jumlah Bab</label>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {BAB_COUNT_OPTIONS.map(count => (
                    <button
                      key={count}
                      onClick={() => setBabCount(count)}
                      className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        babCount === count
                          ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40'
                          : 'bg-gray-800 text-gray-400 hover:bg-gray-700 border border-gray-700'
                      }`}
                    >
                      {count} Bab
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Gaya Bahasa</label>
                <select
                  value={writingStyle}
                  onChange={e => onWritingStyleChange(e.target.value as WritingStyle)}
                  disabled={isLoading}
                  className="w-full bg-gray-900/80 border border-purple-500/30 rounded-xl px-4 py-3 text-gray-100 focus:outline-none focus:border-purple-500 disabled:opacity-50 text-sm"
                >
                  {WRITING_STYLE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1.5 italic">{WRITING_STYLE_PROMPTS[writingStyle]}</p>
              </div>

              <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={reviewFirst} disabled={isLoading} onChange={e=>setReviewFirst(e.target.checked)}/> Tinjau kerangka sebelum dimasukkan (opsional)</label>
              <button 
                onClick={generatePlot}
                disabled={isLoading || !premise.trim()}
                className="w-full py-3 sm:py-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold tracking-wide shadow-lg shadow-purple-900/50 transition-all active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-50 disabled:active:scale-100 cursor-pointer text-sm sm:text-base"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Fictify Sedang Merancang Plot...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>{reviewFirst?'Buat pratinjau kerangka':'Buat kerangka & bab'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-4 sm:mt-6 p-3 sm:p-4 bg-gray-900/50 rounded-xl border border-gray-800">
              <p className="text-xs text-gray-400 leading-relaxed">
                <strong className="text-purple-400">Cara kerja:</strong> AI akan membuat kerangka (plot induk) untuk {babCount} bab terlebih dahulu. 
                Semua judul langsung masuk ke struktur buku sebagai bab kosong, tanpa harus menyetujui satu per satu. Pilih bab kosong dan tekan Tulis bab otomatis. AI langsung menulis ke bab tersebut. Jika ingin memperpanjang bab yang sama, tekan Lanjutkan Cerita di bawah editor.
              </p>
            </div>
          </div>
        </div>
      </div>
    {!!preview.length&&<section className="w-full max-w-3xl mx-auto mt-5 space-y-3"><header className="flex flex-wrap gap-2 items-center justify-between"><div><h2 className="text-xl font-semibold">{editingExisting?'Kerangka aktif':'Pratinjau kerangka baru'}</h2><p className="text-xs text-gray-400">Periksa tujuan, konflik, ending dan arc sebelum menyimpan.</p></div><button disabled={isLoading||!premise.trim()||preview.some(p=>!p.title.trim())} onClick={()=>{if(editingExisting)onUpdate(premise,preview);else onPlotGenerated(premise,preview)}} className="rounded-lg bg-purple-600 px-4 py-2 text-white text-sm disabled:opacity-40">{editingExisting?'Simpan perubahan kerangka':'Gunakan kerangka ini'}</button></header>{preview.map((p,i)=><article key={i} className="rounded-xl border border-gray-800 bg-gray-900/60 p-4 space-y-2"><p className="text-xs text-purple-300">Bab {i+1}</p>{([['title','Judul'],['arc','Arc / volume'],['story_beat','Peristiwa utama'],['goal','Tujuan'],['ending','Ending']] as const).map(([k,label])=><label key={k} className="block text-xs text-gray-400">{label}<textarea value={p[k]||''} onChange={e=>setPreview(prev=>prev.map((x,j)=>j===i?{...x,[k]:e.target.value}:x))} rows={k==='title'||k==='arc'?1:2} className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-950 p-2 text-sm text-gray-100"/></label>)}</article>)}</section>}
    {errorMessage&&<p role="alert" className="max-w-xl mx-auto px-4 py-3 text-amber-300 text-sm">{errorMessage}</p>}
</div>
  );
}
