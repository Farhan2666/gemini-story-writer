import {useEffect,useState} from 'react';
import type {Editor} from '@tiptap/react';
interface Props {editor:Editor|null;disabled:boolean}
export default function EditorToolbar({editor,disabled}:Props) {
  const [,render]=useState(0);
  useEffect(()=>{
    if(!editor)return;
    const update=()=>render(v=>v+1);
    editor.on('transaction',update);
    return()=>{editor.off('transaction',update);};
  },[editor]);
  if(!editor)return null;
  const controls=[
    {name:'Tebal',label:'B',active:editor.isActive('bold'),apply:()=>editor.chain().focus().toggleBold().run()},
    {name:'Miring',label:'I',active:editor.isActive('italic'),apply:()=>editor.chain().focus().toggleItalic().run()},
    {name:'Coret',label:'S',active:editor.isActive('strike'),apply:()=>editor.chain().focus().toggleStrike().run()},
    {name:'Judul',label:'H2',active:editor.isActive('heading',{level:2}),apply:()=>editor.chain().focus().toggleHeading({level:2}).run()},
    {name:'Daftar poin',label:'• List',active:editor.isActive('bulletList'),apply:()=>editor.chain().focus().toggleBulletList().run()},
    {name:'Daftar nomor',label:'1. List',active:editor.isActive('orderedList'),apply:()=>editor.chain().focus().toggleOrderedList().run()},
    {name:'Kutipan',label:'“ ”',active:editor.isActive('blockquote'),apply:()=>editor.chain().focus().toggleBlockquote().run()},
    {name:'Undo',label:'↶',active:false,apply:()=>editor.chain().focus().undo().run()},
    {name:'Redo',label:'↷',active:false,apply:()=>editor.chain().focus().redo().run()},
  ];
  return <div role="toolbar" aria-label="Format naskah" className="flex flex-wrap items-center gap-1 border-b border-gray-700/50 px-3 py-2 bg-gray-900/60">
    {controls.map(c=><button key={c.name} type="button" aria-label={c.name} title={c.name} aria-pressed={c.active} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={c.apply} className={'min-w-9 min-h-9 px-2 rounded-md text-sm font-semibold disabled:opacity-40 '+(c.active?'bg-purple-600 text-white':'text-gray-300 hover:bg-gray-700')}>{c.label}</button>)}
    <span className="ml-auto text-xs text-gray-400 hidden sm:block">Ctrl/⌘ + B / I</span>
  </div>
}
