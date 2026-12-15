import type { StoryNode } from '../types';
import { safeHTML,escapeHTML,plainText } from './project';

export function orderedChapters(nodes:StoryNode[]):StoryNode[] {
  const visited=new Set<string>(),out:StoryNode[]=[];
  const sort=(a:StoryNode,b:StoryNode)=>{
    if(a.type!==b.type)return a.type==='folder'?-1:1;
    const number=(x:StoryNode)=>{const m=x.title.match(/^(?:Bab|Chapter)\s*(\d+)/i);return m?Number(m[1]):Number.MAX_SAFE_INTEGER;};
    return number(a)-number(b)||a.title.localeCompare(b.title,undefined,{numeric:true});
  };
  const walk=(parent:string|null)=>{
    for(const n of nodes.filter(x=>x.parentId===parent).sort(sort)){
      if(visited.has(n.id))continue;
      visited.add(n.id);
      if(n.type==='chapter')out.push(n);else walk(n.id);
    }
  };
  walk(null);
  // A damaged legacy folder must not make manuscript chapters disappear from an export.
  for(const n of nodes)if(n.type==='chapter'&&!visited.has(n.id))out.push(n);
  return out;
}
export function manuscriptHTML(nodes:StoryNode[],title:string) {
  const chapters=orderedChapters(nodes);
  return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHTML(title)+'</title><style>body{margin:2rem auto;max-width:72ch;padding:0 1.25rem;font:18px/1.75 Georgia,serif;color:#222;background:#fff} h1,h2,h3{line-height:1.3} h1{text-align:center} nav{margin:2rem 0} a{color:inherit} section{margin:3rem 0} p{orphans:3;widows:3} @page{size:A4;margin:23mm 20mm} @media print{body{margin:0;padding:0;max-width:none;font-size:12pt} section{break-before:page} nav{break-before:page} a{text-decoration:none}}</style></head><body><header><h1>'+escapeHTML(title)+'</h1></header><nav><h2>Daftar isi</h2><ol>'+chapters.map((n,i)=>'<li><a href="#bab-'+i+'">'+escapeHTML(n.title)+'</a></li>').join('')+'</ol></nav>'+chapters.map((n,i)=>'<section id="bab-'+i+'"><h2>'+escapeHTML(n.title)+'</h2>'+safeHTML(n.content||'')+'</section>').join('')+'</body></html>';
}
export function manuscriptText(nodes:StoryNode[],title:string) {
  return [title,...orderedChapters(nodes).map(n=>n.title+'\n\n'+plainText(n.content||''))].join('\n\n');
}
export function downloadManuscript(content:string,title:string,extension:'txt'|'html') {
  const blob=new Blob([content],{type:extension==='html'?'text/html;charset=utf-8':'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=(title.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)||'Novel')+'.'+extension;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function printManuscript(nodes:StoryNode[],title:string) {
  const win=window.open('','_blank');
  if(!win)throw new Error('Izinkan pop-up untuk mencetak seluruh novel.');
  win.opener=null;
  win.document.open();win.document.write(manuscriptHTML(nodes,title));win.document.close();
  win.focus();setTimeout(()=>{if(!win.closed)win.print();},250);
}
