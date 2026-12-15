import type { StoryNode } from '../types';
import { safeHTML,plainText } from './project';
import { orderedChapters } from './publication';

const utf8=new TextEncoder();
const xml=(s:string)=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]||c));
const table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
type Entry={name:string;content:string};
// Store-only ZIP. EPUB requires its mimetype as the first uncompressed entry.
export function zipBook(entries:Entry[]):ArrayBuffer{
  const data=entries.map(e=>({name:utf8.encode(e.name),content:utf8.encode(e.content)}));
  const localSize=data.reduce((n,e)=>n+30+e.name.length+e.content.length,0);
  const centralSize=data.reduce((n,e)=>n+46+e.name.length,0);
  if(data.length>65535||localSize+centralSize>100*1024*1024)throw new Error('Naskah terlalu besar untuk ekspor lokal.');
  const buf=new ArrayBuffer(localSize+centralSize+22),bytes=new Uint8Array(buf),v=new DataView(buf);
  let offset=0,central=localSize;
  const u16=(p:number,n:number)=>v.setUint16(p,n,true);
  const u32=(p:number,n:number)=>v.setUint32(p,n,true);
  for(const e of data){
    const crc=crc32(e.content),len=e.content.length,n=e.name.length;
    u32(offset,0x04034b50);u16(offset+4,20);u16(offset+6,0x0800);u16(offset+12,33);u32(offset+14,crc);u32(offset+18,len);u32(offset+22,len);u16(offset+26,n);
    bytes.set(e.name,offset+30);bytes.set(e.content,offset+30+n);
    u32(central,0x02014b50);u16(central+4,20);u16(central+6,20);u16(central+8,0x0800);u16(central+14,33);u32(central+16,crc);u32(central+20,len);u32(central+24,len);u16(central+28,n);u32(central+42,offset);
    bytes.set(e.name,central+46);offset+=30+n+len;central+=46+n;
  }
  u32(central,0x06054b50);u16(central+8,data.length);u16(central+10,data.length);u32(central+12,centralSize);u32(central+16,localSize);
  return buf;
}
const decl='<?xml version="1.0" encoding="UTF-8"?>';
function xhtml(title:string,body:string){
  return decl+'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="id" xml:lang="id"><head><title>'+xml(title)+'</title><link rel="stylesheet" type="text/css" href="book.css"/></head><body>'+body+'</body></html>';
}
function epubEntries(nodes:StoryNode[],title:string):Entry[]{
  const chapters=orderedChapters(nodes),uid='urn:uuid:'+crypto.randomUUID();
  const entries:Entry[]=[{name:'mimetype',content:'application/epub+zip'},{name:'META-INF/container.xml',content:decl+'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'}];
  const files=chapters.map((n,i)=>({id:'ch'+(i+1),file:'ch'+(i+1)+'.xhtml',title:n.title}));
  entries.push({name:'EPUB/book.opf',content:decl+'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">'+uid+'</dc:identifier><dc:title>'+xml(title)+'</dc:title><dc:language>id</dc:language><meta property="dcterms:modified">'+new Date().toISOString().replace(/\.\d{3}Z$/,'Z')+'</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>'+files.map(f=>'<item id="'+f.id+'" href="'+f.file+'" media-type="application/xhtml+xml"/>').join('')+'</manifest><spine>'+files.map(f=>'<itemref idref="'+f.id+'"/>').join('')+'</spine></package>'});
  entries.push({name:'EPUB/nav.xhtml',content:xhtml('Daftar isi','<nav epub:type="toc" id="toc"><h1>Daftar isi</h1><ol>'+files.map(f=>'<li><a href="'+f.file+'">'+xml(f.title)+'</a></li>').join('')+'</ol></nav>')});
  entries.push({name:'EPUB/book.css',content:'body{font-family:serif;line-height:1.65;margin:5%}h1,h2{line-height:1.25}p{margin:.7em 0}blockquote{margin:1em 1.5em}'});
  chapters.forEach((n,i)=>{const doc=new DOMParser().parseFromString(safeHTML(n.content||''),'text/html');const body=Array.from(doc.body.childNodes).map(el=>new XMLSerializer().serializeToString(el)).join('');entries.push({name:'EPUB/'+files[i].file,content:xhtml(n.title,'<h1>'+xml(n.title)+'</h1>'+body)});});
  return entries;
}
function wordParagraph(text:string,style?:string){return '<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+'<w:r><w:t xml:space="preserve">'+xml(text)+'</w:t></w:r></w:p>';}
function wordContent(html:string){
  const doc=new DOMParser().parseFromString(safeHTML(html),'text/html');
  const runs=(node:Node,marks:string[]=[]):string=>{
    if(node.nodeType===Node.TEXT_NODE)return '<w:r>'+(marks.length?'<w:rPr>'+[...new Set(marks)].map(m=>'<w:'+m+'/>').join('')+'</w:rPr>':'')+'<w:t xml:space="preserve">'+xml(node.textContent||'')+'</w:t></w:r>';
    if(node instanceof HTMLElement&&node.tagName==='BR')return '<w:r><w:br/></w:r>';
    const mark=node instanceof HTMLElement?({STRONG:'b',B:'b',EM:'i',I:'i',S:'strike',STRIKE:'strike'} as Record<string,string>)[node.tagName]:undefined;
    return Array.from(node.childNodes).map(c=>runs(c,mark?[...marks,mark]:marks)).join('');
  };
  const block=(el:Node):string=>{
    if(!(el instanceof HTMLElement))return el.textContent?.trim()?wordParagraph(el.textContent):'';
    if(['UL','OL','DIV'].includes(el.tagName)&&el.children.length)return Array.from(el.childNodes).map(block).join('');
    if(el.tagName==='HR')return wordParagraph('────────────────');
    const style=/^H[1-6]$/.test(el.tagName)?'Heading2':undefined;
    return '<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+(el.tagName==='LI'?'<w:r><w:t>• </w:t></w:r>':'')+runs(el)+'</w:p>';
  };
  return Array.from(doc.body.childNodes).map(block).join('')||wordParagraph(plainText(html));
}
function docxEntries(nodes:StoryNode[],title:string):Entry[]{
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const document=decl+'<w:document xmlns:w="'+ns+'"><w:body>'+wordParagraph(title,'Title')+orderedChapters(nodes).map(n=>'<w:p><w:r><w:br w:type="page"/></w:r></w:p>'+wordParagraph(n.title,'Heading1')+wordContent(n.content||'')).join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>';
  const styles=decl+'<w:styles xmlns:w="'+ns+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+[['Title',40],['Heading1',32],['Heading2',28]].map(([id,size])=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+id+'"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="'+size+'"/></w:rPr></w:style>').join('')+'</w:styles>';
  return [{name:'[Content_Types].xml',content:decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'},{name:'_rels/.rels',content:decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>'},{name:'word/document.xml',content:document},{name:'word/styles.xml',content:styles},{name:'word/_rels/document.xml.rels',content:decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'}];
}
export async function exportBook(nodes:StoryNode[],title:string,format:'epub'|'docx'){
  if(!orderedChapters(nodes).length)throw new Error('Belum ada bab untuk diekspor.');
  const entries=format==='epub'?epubEntries(nodes,title):docxEntries(nodes,title);
  const blob=new Blob([zipBook(entries)],{type:format==='epub'?'application/epub+zip':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=(title.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)||'Novel')+'.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
