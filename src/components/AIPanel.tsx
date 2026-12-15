import { Wand2, Play } from 'lucide-react';
import { Editor } from '@tiptap/react';
import { generateAIContent } from '../utils/ai';
import { buildCharacterContext, buildWorldContext, WRITING_STYLE_PROMPTS } from '../utils/novelGenerator';
import type { WritingStyle } from '../utils/novelGenerator';
import { useRef, useEffect, useState } from 'react';
import { escapeHTML } from '../utils/project';
import { getNovelMeta,getNodes } from '../utils/storage';
import { writingBrief } from '../utils/storyBible';
import { buildStoryMemory } from '../utils/storyMemory';
import {canonContext,validRecord,outlineChapters,outlineIndex} from '../utils/canonicalMemory';
import type {ChapterMemoryRecord} from '../types';

interface AIPanelProps {
  editor: Editor | null;
  chapterId:string;
  onBeforeApply:()=>Promise<void>;
  isGenerating: boolean;
  setIsGenerating: (val: boolean) => void;
  previousChapterTitle?: string;
  previousChapterContent?: string;
  writingStyle: WritingStyle;
}

export default function AIPanel({ 
  editor, chapterId,onBeforeApply,
  isGenerating, 
  setIsGenerating,
  previousChapterTitle,
  previousChapterContent,
  writingStyle
}: AIPanelProps) {

  const [notice,setNotice]=useState('');
  const [proposal, setProposal] = useState<{text:string; original:string; mode:string; from?:number;to?:number;before?:string} | null>(null);
  const isMounted = useRef(true);

  // Bersihkan timeout saat komponen dilepas untuk menghindari kebocoran memori
  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const getChapterSummary = (): string => {
    const html = editor?.getHTML() || '';
    const div = document.createElement('div');
    div.innerHTML = html;
    const headings = div.querySelectorAll('h2');
    for (const h2 of headings) {
      if (h2.textContent?.includes('Ringkasan Plot')) {
        const next = h2.nextElementSibling;
        if (next) return next.textContent || '';
      }
    }
    return '';
  };

  const buildNovelMetaContext = async (query:string): Promise<string> => {
    const [meta,nodes]=await Promise.all([getNovelMeta(),getNodes()]);
    const current=nodes.find(n=>n.id===chapterId);
    const plot=current?.outlineIndex!==undefined?meta?.plotInduk[current.outlineIndex]:undefined;
    const prior=meta&&current?.outlineIndex!==undefined?outlineChapters(nodes,meta).filter(n=>outlineIndex(n)<current.outlineIndex!):[];
    const records:Record<string,ChapterMemoryRecord>={};
    for(const n of prior){const rec=meta?.memoryRecords?.[n.id];if(rec&&await validRecord(n,rec))records[n.id]=rec;}
    return ['Premis: '+(meta?.premise||''),'Rencana bab: '+JSON.stringify(plot||{}),canonContext(prior,records,query,7500),buildStoryMemory(nodes,meta,query,chapterId,11000)].join('\n');
  };

  const generateAI = async (promptType: string) => {
    if (!editor || isGenerating) return;

    const original = editor.getHTML();
    const {from,to}=editor.state.selection;
    const selected=editor.state.doc.textBetween(from,to,'\n');
    setProposal(null);
    setNotice('');
    setIsGenerating(true);
    try {
      const characterContext = await buildCharacterContext();
      const worldContext = await buildWorldContext();
      const currentText = editor.getText();
      const brief=await writingBrief();
      if(promptType==='selection'){
        if(!selected.trim())throw new Error('Pilih teks di editor terlebih dahulu.');
        if(selected.length>12000)throw new Error('Pilih teks yang lebih pendek.');
        const result=await generateAIContent([{role:'user',text:selected}],0.3,'Revisi hanya teks terpilih. Pertahankan fakta, suara tokoh, dan bahasa naskah. Balas hanya teks pengganti. Aturan penulis: '+brief);
        if(isMounted.current)setProposal({text:result,original,mode:'selection',from,to,before:selected});
        return;
      }
      if (promptType==='improve' && currentText.length>30000) throw new Error('Bab terlalu panjang untuk satu revisi aman. Pilih bab yang lebih pendek.');
      const chapterSummary = getChapterSummary();

      // Prepare previous chapter text (8000 chars max)
      let previousChapterText = '';
      if (previousChapterTitle && previousChapterContent) {
        const div = document.createElement('div');
        div.innerHTML = previousChapterContent;
        const plainText = div.innerText || div.textContent || '';
        const cleanText = plainText
          .replace(/Ringkasan Plot Bab:/g, '')
          .replace(/Mulai ceritamu di sini\.\.\./g, '')
          .trim();

        if (cleanText.length > 10) {
          if (cleanText.length > 8000) {
            const before = cleanText.slice(-8000);
            const breakPoint = before.lastIndexOf('\n');
            if (breakPoint > 100) {
              previousChapterText = before +
                `\n\n[...${cleanText.length - 8000} karakter...]\n\n`;
            } else {
              previousChapterText = before +
                `\n\n[...${cleanText.length - 8000} karakter...]\n\n`;
            }
          } else {
            previousChapterText = cleanText;
          }
        }
      }

      if (promptType === 'continue') {
        const novelMetaContext = (await buildNovelMetaContext(currentText.slice(-6000))).slice(-24000);

        const styleInstruction = WRITING_STYLE_PROMPTS[writingStyle];
        const styleRule = writingStyle === 'puitis'
          ? '3. BEBAS KLISE & METAFORA SEGAR: Hindari frasa transisi atau kiasan klise (contoh: "Waktu berlalu begitu cepat", "Matahari terbit memberikan secercah harapan"). Gunakan deskripsi latar suasana dan analogi yang unik serta segar.'
          : `3. GAYA BAHASA: ${styleInstruction}`;

        const masterSystemPrompt = `Anda adalah seorang AI Asisten Penulis Novel Profesional dan Co-Writer handal. Tugas Anda adalah membantu menulis, melanjutkan, dan memoles cerita secara organik dengan standar sastra yang tinggi.

[PRINSIP UTAMA PENULISAN]
1. GAYA "SHOW, DON'T TELL": Gunakan show atau tell sesuai kebutuhan adegan, utamakan keputusan, subteks, emosi yang spesifik, dan ritme yang alami. Hindari pengulangan reaksi fisik mekanis.
2. DIALOG ORGANIK: Tulis dialog yang terdengar natural bagi manusia. Hindari dialog yang terlalu kaku, ekspositori (menjelaskan plot lewat obrolan secara dipaksakan), atau terdengar formal seperti teks akademis.
${styleRule}
4. PROGRESI PROSA: Tulis cerita dengan alur yang mengalir lancar. Jangan terburu-buru menyelesaikan adegan atau konflik dalam satu-dua paragraf. Berikan ruang bagi ketegangan dan atmosfer cerita untuk berkembang.
5. TANPA RINGKASAN: Jangan pernah memberikan kesimpulan, moral cerita, atau ringkasan plot di akhir teks buatan Anda. Berhentilah menulis tepat pada kalimat cerita terakhir secara natural.

[KONSISTENSI KARAKTER & PETA HUBUNGAN]
Anda wajib patuh pada detail karakter yang terlibat di bawah ini. Jaga agar tindakan, cara berbicara, dan keputusan mereka tetap konsisten dengan kepribadian dan dinamika hubungan mereka:
${characterContext}
${worldContext}

[ARAHAN PLOT NOVEL - Patuhi plot induk ini]
${novelMetaContext || 'Tidak ada plot induk yang ditetapkan.'}

[STRUKTUR & KONTEKS ACUAN]
Gunakan potongan teks bab sebelumnya dan teks aktif saat ini sebagai fondasi kontinuitas agar tidak terjadi lubang plot (plot hole) atau perubahan suasana yang mendadak:
- Ringkasan Plot Bab Ini: ${chapterSummary || 'Tidak ada ringkasan plot khusus.'}
- Akhir Bab Sebelumnya: ${previousChapterText || 'Tidak ada bab sebelumnya.'}
- Teks Aktif Saat Ini (Gunakan teks ini sebagai pijakan melompat): ${currentText.slice(-24000)}

[LANGUAGE RULE]
Follow the author's explicit language preference if set; otherwise use the language of the provided story context and editor content. Mirror the language of the text you are continuing.

[TUGAS ANDA]
Lanjutkan cerita di atas sebanyak 2-3 paragraf berikutnya. Langsung mulai dari kelanjutan kalimat/paragraf terakhir dari "Teks Aktif Saat Ini" tanpa menulis ulang teks yang sudah ada, tanpa salam pembuka, dan tanpa tanda kutip pembungkus cerita. Tulis kelanjutan cerita secara organik dan mengalir.`;

        const aiResult = await generateAIContent(
          [{ role: 'user', text: 'Lanjutkan cerita berdasarkan konteks yang diberikan.' }],
          0.7,
          masterSystemPrompt+'\nAturan penulis: '+brief
        );

        if (isMounted.current) setProposal({text:aiResult,original,mode:'continue'});
      } else if (promptType === 'improve') {
        const systemPrompt = `Anda adalah editor novel profesional. Perbaiki gaya bahasa dari cerita berikut agar terasa ditulis oleh sastrawan manusia yang sangat berbakat, bukan oleh AI kaku.

ATURAN PERBAIKAN:
1. Seimbangkan show dan tell. Jaga nuansa, ritme dan suara khas penulis; jangan mengubah semua emosi menjadi gerakan fisik.
2. Hapus semua transisi klise khas AI dan ubah menjadi alur adegan yang mengalir alami.
3. Buat dialog sesuai latar, kepribadian, zaman, bahasa, dan register setiap tokoh.
4. Pertahankan plot dan inti cerita aslinya, namun poles diksi agar lebih kaya, tidak repetitif, dan memiliki jiwa.
5. Hapus semua paragraf kesimpulan moralistik atau kalimat filosofis klise di akhir cerita jika ada.
6. LANGUAGE RULE: You MUST write your response in the EXACT SAME LANGUAGE as the provided text.`;

        const aiResult = await generateAIContent(
          [{ role: 'user', text: `Teks yang akan diperbaiki:\n\n${currentText}` }],
          0.3,
          systemPrompt+'\nAturan penulis: '+brief
        );

        if (isMounted.current) setProposal({text:aiResult,original,mode:'improve',before:currentText});
      } else if (promptType === 'idea') {
        const novelMetaContext = (await buildNovelMetaContext(currentText.slice(-6000))).slice(-24000);
        const systemPrompt = `Anda adalah seorang kreator cerita yang jenius dan out-of-the-box. Berdasarkan konteks dunia, karakter, dan cerita yang ada, berikan 3 ide konflik atau plot twist orisinal yang mengejutkan dan tidak klise.

${worldContext ? `${worldContext}\n` : ''}${characterContext}
${novelMetaContext ? `\n[PLOT UTAMA NOVEL - Pastikan ide sesuai arah cerita]:\n${novelMetaContext}` : ''}
LANGUAGE RULE: Provide your ideas in the EXACT SAME LANGUAGE as the provided story context.`;

        const aiResult = await generateAIContent(
          [{ role: 'user', text: `Berdasarkan cerita berikut, berikan 3 ide konflik atau plot twist yang bisa terjadi selanjutnya:\n\n${currentText}` }],
          0.85,
          systemPrompt
        );

        if (isMounted.current) setProposal({text:aiResult,original,mode:'idea'});
        setIsGenerating(false);
      }
    } catch (error: any) {
      console.error(error);
      setNotice(error.message || 'Permintaan AI gagal.');
    } finally {
      setIsGenerating(false);
    }
  };

  const applyProposal = async () => {
    if (!editor || !proposal || editor.getHTML() !== proposal.original) { setNotice('Naskah berubah. Buat saran baru agar tidak menimpa tulisan.'); return; }
    const html = proposal.text.split(/\n+/).filter(p=>p.trim()).map(p=>'<p>'+escapeHTML(p)+'</p>').join('');
    if ((proposal.mode==='improve'||proposal.mode==='selection')&&!confirm('Terapkan revisi? Versi sebelumnya akan dicadangkan.')) return;
    setIsGenerating(true);
    try {
    try {await onBeforeApply();}catch{setNotice('Cadangan gagal; revisi tidak diterapkan.');return;}
    if(!isMounted.current||editor.getHTML()!==proposal.original){setNotice('Naskah berubah. Revisi dibatalkan.');return;}
    if(proposal.mode==='selection'&&proposal.from!==undefined&&proposal.to!==undefined)editor.chain().focus().insertContentAt({from:proposal.from,to:proposal.to},escapeHTML(proposal.text).replace(/\n/g,'<br>')).run();
    else if (proposal.mode === 'improve') editor.commands.setContent(html);
    else editor.chain().focus('end').insertContent(html).run();
    setProposal(null);
    }finally{setIsGenerating(false);}
  };
  return (
    <div className="w-full min-h-0 overflow-y-auto bg-gray-950 border-l border-gray-800 p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-6 text-purple-400">
        <Wand2 className="w-5 h-5" />
        <h3 className="font-semibold tracking-wide">Asisten AI</h3>
      </div>

      <div className="space-y-3">
        <button 
          onClick={() => generateAI('continue')}
          disabled={isGenerating}
          className="w-full flex items-center justify-between bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white p-3 rounded-lg transition-all shadow-lg shadow-purple-900/20 active:scale-95 disabled:opacity-50"
        >
          <span className="font-medium">Pratinjau Kelanjutan</span>
          <Play className="w-4 h-4" />
        </button>

        <button 
          onClick={() => generateAI('improve')}
          disabled={isGenerating}
          className="w-full flex items-center justify-between bg-gray-800 hover:bg-gray-700 text-gray-200 p-3 rounded-lg border border-gray-700 transition-all active:scale-95 disabled:opacity-50"
        >
          <span className="font-medium">Perbaiki Bahasa</span>
        </button>

        <button 
          onClick={() => generateAI('idea')}
          disabled={isGenerating}
          className="w-full flex items-center justify-between bg-gray-800 hover:bg-gray-700 text-gray-200 p-3 rounded-lg border border-gray-700 transition-all active:scale-95 disabled:opacity-50"
        >
          <span className="font-medium">Minta Ide Plot</span>
        </button>
      </div>

      <div className="mt-8 p-4 bg-gray-900 rounded-lg border border-gray-800 text-sm text-gray-400 leading-relaxed">
        <p>💡 <b>Kecerdasan Konteks:</b> Gunakan Perpanjang Bab Ini di bagian bawah editor untuk menyambung langsung, atau Buat Bab Berikutnya untuk bab baru. Di sini kamu dapat melihat pratinjau sebelum menerapkan perubahan.</p>
      </div>
      <button disabled={isGenerating} onMouseDown={e=>e.preventDefault()} onClick={()=>void generateAI('selection')} className="mt-3 w-full rounded-lg bg-gray-800 border border-gray-700 px-3 py-3 text-sm hover:bg-gray-700 disabled:opacity-40">Revisi teks terpilih</button>
      {notice && <p role="alert" className="mt-3 text-xs text-amber-300">{notice}</p>}
      {proposal && <section className="mt-4 rounded-xl border border-purple-500/30 p-3 space-y-3">
        <h3 className="font-semibold text-sm">Pratinjau saran AI</h3>
        {proposal.before&&<details className="text-xs text-gray-400"><summary>Sebelum revisi</summary><p className="whitespace-pre-wrap max-h-40 overflow-y-auto mt-2">{proposal.before}</p></details>}
        <p className="text-xs text-purple-300">Pratinjau hasil</p><p className="whitespace-pre-wrap text-sm max-h-64 overflow-y-auto">{proposal.text}</p>
        <div className="flex flex-wrap gap-2">
          {proposal.mode !== 'idea' && <button className="rounded-lg bg-purple-600 px-3 py-2 text-white text-sm" disabled={isGenerating} onClick={()=>void applyProposal()}>Terapkan</button>}
          <button className="rounded-lg border border-gray-600 px-3 py-2 text-sm" onClick={()=>setProposal(null)}>Tutup</button>
        </div>
      </section>}
    </div>
  );
}
