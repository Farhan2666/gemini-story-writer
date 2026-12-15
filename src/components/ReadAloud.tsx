import {useCallback,useEffect,useRef,useState} from 'react';
import {Volume2,Square} from 'lucide-react';

interface Props {
  getText:()=>string;
  onNotify:(message:string)=>void;
}

// Keep each utterance short: mobile and desktop speech engines can stop on long input.
export function speechChunks(source:string,limit=220):string[] {
  let remaining=source.replace(/\s+/g,' ').trim();
  const result:string[]=[];
  while(remaining.length>limit){
    const head=remaining.slice(0,limit);
    let cut=0;
    for(const match of head.matchAll(/[.!?…;:]["”’)]?\s+/g))cut=(match.index??0)+match[0].length;
    if(cut<Math.floor(limit*.45))cut=head.lastIndexOf(' ');
    if(cut<=0)cut=limit;
    if(/[\uD800-\uDBFF]$/.test(remaining.slice(0,cut)))cut--;
    if(cut<=0)cut=limit;
    result.push(remaining.slice(0,cut).trim());
    remaining=remaining.slice(cut).trimStart();
  }
  if(remaining)result.push(remaining);
  return result.filter(Boolean);
}
function readSetting(key:string,fallback:string){
  try{return localStorage.getItem(key)||fallback;}catch{return fallback;}
}
function saveSetting(key:string,value:string){
  try{localStorage.setItem(key,value);}catch{/* optional preference */}
}
function availableVoices():SpeechSynthesisVoice[]{
  try{return window.speechSynthesis?.getVoices()||[];}catch{return [];}
}
const indonesian=(voice:SpeechSynthesisVoice)=>/^id(?:[-_]|$)/i.test(voice.lang);

export default function ReadAloud({getText,onNotify}:Props){
  const supported=typeof window!=='undefined'&&!!window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==='function';
  const [voices,setVoices]=useState(availableVoices);
  const [voiceURI,setVoiceURI]=useState(()=>readSetting('fictify-read-voice','auto'));
  const [rate,setRate]=useState(()=>{const n=Number(readSetting('fictify-read-rate','1'));return Number.isFinite(n)&&n>=.7&&n<=1.4?n:1;});
  const [progress,setProgress]=useState<{current:number;total:number;starting:boolean}|null>(null);
  const session=useRef(0);
  const utterance=useRef<SpeechSynthesisUtterance|null>(null);
  const watchdog=useRef<ReturnType<typeof setTimeout>|null>(null);
  const clearWatchdog=()=>{if(watchdog.current!==null){clearTimeout(watchdog.current);watchdog.current=null;}};
  const cancel=useCallback(()=>{
    session.current++;
    clearWatchdog();
    const wasReading=utterance.current!==null;
    utterance.current=null;
    if(wasReading&&supported)window.speechSynthesis.cancel();
  },[supported]);
  useEffect(()=>{
    if(!supported)return;
    const refresh=()=>setVoices(availableVoices());
    refresh();
    window.speechSynthesis.addEventListener('voiceschanged',refresh);
    return ()=>{window.speechSynthesis.removeEventListener('voiceschanged',refresh);cancel();};
  },[supported,cancel]);

  const stop=()=>{cancel();setProgress(null);};
  const start=()=>{
    if(!supported){onNotify('Browser ini tidak mendukung pembacaan suara. Coba Chrome, Edge, atau Safari.');return;}
    const parts=speechChunks(getText());
    if(!parts.length){onNotify('Bab masih kosong. Tulis cerita terlebih dahulu.');return;}
    cancel();
    const token=session.current;
    const synth=window.speechSynthesis;
    const currentVoices=availableVoices();
    setVoices(currentVoices);
    const selected=currentVoices.find(v=>v.voiceURI===voiceURI)||currentVoices.find(v=>/^id[-_]ID$/i.test(v.lang))||currentVoices.find(indonesian)||currentVoices.find(v=>v.default);
    if(selected&&!indonesian(selected)&&voiceURI==='auto'){
      onNotify('Suara Indonesia belum tersedia. Menggunakan suara bawaan perangkat.');
    }
    const fail=(message:string)=>{
      if(token!==session.current)return;
      cancel();setProgress(null);onNotify(message);
    };
    const speakNext=(index:number)=>{
      if(token!==session.current)return;
      clearWatchdog();
      if(index>=parts.length){utterance.current=null;setProgress(null);return;}
      const u=new SpeechSynthesisUtterance(parts[index]);
      if(selected)u.voice=selected;
      u.lang=selected?.lang||'id-ID';
      u.rate=rate;u.pitch=1;u.volume=1;
      utterance.current=u;
      setProgress({current:index+1,total:parts.length,starting:true});
      u.onstart=()=>{
        if(token!==session.current||utterance.current!==u)return;
        clearWatchdog();setProgress({current:index+1,total:parts.length,starting:false});
      };
      u.onend=()=>{
        if(token!==session.current||utterance.current!==u)return;
        clearWatchdog();utterance.current=null;speakNext(index+1);
      };
      u.onerror=e=>{
        if(token!==session.current||utterance.current!==u)return;
        const code=e.error;
        fail(code==='not-allowed'?'Pembacaan suara diblokir browser. Tekan Bacakan lagi dan periksa izin suara.':code==='language-unavailable'||code==='voice-unavailable'?'Suara tidak tersedia. Pilih suara lain atau aktifkan Text-to-Speech Indonesia di perangkat.':'Pembacaan suara gagal ('+code+'). Periksa pengaturan suara perangkat lalu coba lagi.');
      };
      // Some mobile engines silently fail to start instead of emitting an error.
      watchdog.current=setTimeout(()=>{
        if(token===session.current&&utterance.current===u)fail('Mesin suara tidak merespons. Periksa Text-to-Speech di perangkat lalu coba lagi.');
      },15000);
      try{
        if(synth.paused)synth.resume();
        synth.speak(u);
      }catch{fail('Pembacaan suara tidak dapat dimulai. Periksa dukungan suara di browser.');}
    };
    // The first utterance is invoked synchronously from the user's click.
    speakNext(0);
  };
  const ordered=[...voices].sort((a,b)=>Number(indonesian(b))-Number(indonesian(a))||a.name.localeCompare(b.name));
  const reading=progress!==null;
  return <div className="flex items-center gap-1 relative">
    <button type="button" onClick={reading?stop:start} aria-label={reading?'Hentikan bacaan':'Bacakan cerita'} title={reading?'Hentikan bacaan':'Bacakan cerita'} className={'flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors '+(reading?'bg-blue-600 text-white':'text-gray-300 hover:text-blue-400 hover:bg-blue-900/30')}>
      {reading?<Square className="h-4 w-4"/>:<Volume2 className="h-4 w-4"/>}
      <span className="hidden sm:inline">{reading?'Hentikan':'Bacakan'}</span>
    </button>
    {reading?<span className="text-[10px] text-blue-300" role="status">{progress.starting?'Memulai…':progress.current+'/'+progress.total}</span>:<details className="relative">
      <summary className="cursor-pointer list-none rounded p-1.5 text-xs text-gray-400 hover:bg-gray-800" aria-label="Pilihan suara" title="Pilihan suara">⌄</summary>
      <div className="absolute right-0 top-full z-40 mt-2 w-56 max-w-[80vw] rounded-xl border border-gray-700 bg-gray-900 p-3 shadow-xl space-y-3">
        <label className="block text-xs text-gray-300">Suara pembaca
          <select aria-label="Suara pembaca" className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" value={ordered.some(v=>v.voiceURI===voiceURI)?voiceURI:'auto'} onChange={e=>{setVoiceURI(e.target.value);saveSetting('fictify-read-voice',e.target.value);}}>
            <option value="auto">Otomatis (utamakan Indonesia)</option>
            {ordered.map((v,i)=><option key={v.voiceURI+'-'+i} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
          </select>
        </label>
        <label className="block text-xs text-gray-300">Kecepatan
          <select aria-label="Kecepatan bacaan" className="mt-1 w-full rounded border border-gray-700 bg-gray-950 p-2 text-xs" value={rate} onChange={e=>{const n=Number(e.target.value);setRate(n);saveSetting('fictify-read-rate',String(n));}}>
            <option value={.8}>Lambat (0,8x)</option><option value={1}>Normal (1x)</option><option value={1.2}>Cepat (1,2x)</option>
          </select>
        </label>
        <p className="text-[10px] text-gray-400">Memakai suara perangkat, tanpa kredit API AI. Ketersediaan suara bergantung pada browser dan perangkat.</p>
      </div>
    </details>}
  </div>;
}
