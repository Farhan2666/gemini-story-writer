import React, { useState, useEffect } from 'react';
import { PenTool } from 'lucide-react';
import { getNotes, setNotes as persistNotes } from '../utils/storage';

export default function NotesManager() {
  const [note, setNote] = useState('');

  useEffect(() => {
    (async () => {
      const saved = await getNotes();
      if (saved) {
        setNote(saved);
      } else {
        const ls = localStorage.getItem('fictify-notes');
        if (ls) {
          setNote(ls);
          await persistNotes(ls);
        }
      }
    })();
  }, []);

  const handleChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNote(val);
    await persistNotes(val);
    localStorage.setItem('fictify-notes', val);
  };

  return (
    <div className="p-8 h-full overflow-hidden flex flex-col">
      <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-100 flex items-center gap-2">
            <PenTool className="text-yellow-400" /> Catatan Ide (Scratchpad)
          </h2>
          <p className="text-gray-400 mt-1">Area corat-coret bebas. Semua teks di sini tersimpan secara otomatis.</p>
        </div>

        <textarea 
          value={note}
          onChange={handleChange}
          className="w-full flex-1 bg-gray-800/30 border border-gray-700 rounded-xl p-6 text-gray-200 focus:outline-none focus:border-yellow-500 resize-none font-mono text-sm leading-relaxed"
          placeholder="Tuliskan draf kasarmu, to-do list, atau nama-nama cadangan di sini..."
        />
      </div>
    </div>
  );
}
