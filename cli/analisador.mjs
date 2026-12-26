#!/usr/bin/env node
// CLI do Analisador de PBIX (Node >=18, sem dependências).
// Uso: node cli/analisador.mjs arquivo.pbix|.pbit|.zip [--json|--md]
import fs from 'node:fs'; import zlib from 'node:zlib';
const file=process.argv[2]; const mode=process.argv.includes('--md')?'md':'json';
if(!file){console.error('Uso: node cli/analisador.mjs <arquivo.pbix|.pbit|.zip> [--json|--md]');process.exit(2)}
const buf=fs.readFileSync(file);
function entries(b){let e=-1;for(let i=b.length-22;i>=0;i--)if(b.readUInt32LE(i)===0x06054b50){e=i;break}
 if(e<0)throw new Error('ZIP inválido');const n=b.readUInt16LE(e+10),off=b.readUInt32LE(e+16);const m=new Map();let p=off;
 for(let i=0;i<n;i++){const nl=b.readUInt16LE(p+28),xl=b.readUInt16LE(p+30),cl=b.readUInt16LE(p+32);
  const name=b.toString('utf8',p+46,p+46+nl);
  m.set(name,{method:b.readUInt16LE(p+10),comp:b.readUInt32LE(p+20),unc:b.readUInt32LE(p+24),off:b.readUInt32LE(p+42)});
  p+=46+nl+xl+cl}return m}
function read(b,m,name){const x=m.get(name);if(!x)return null;const nl=b.readUInt16LE(x.off+26),xl=b.readUInt16LE(x.off+28);
 const data=b.subarray(x.off+30+nl+xl,x.off+30+nl+xl+x.comp);
 return x.method===8?zlib.inflateRawSync(data):Buffer.from(data)}
const m=entries(buf);const achados=[];const add=(categoria,severidade,achado,detalhe)=>achados.push({categoria,severidade,achado,detalhe});
const layoutRaw=read(buf,m,'Report/Layout');let pages=0,visuals=0;
if(layoutRaw){for(const enc of['utf16le','utf8']){try{const j=JSON.parse(layoutRaw.toString(enc).replace(/^\uFEFF/,''));pages=(j.sections||[]).length;visuals=(j.sections||[]).reduce((a,s)=>a+((s.visualContainers||[]).length),0);break}catch{}}}
else add('Governança','aviso','Report/Layout não encontrado','Não foi possível ler o layout do relatório.');
if(pages>10)add('Design do relatório','sugestao',pages+' páginas','Avalie consolidar páginas pouco usadas.');
const schemaRaw=read(buf,m,'DataModelSchema');
if(schemaRaw){let model=null;for(const enc of['utf16le','utf8']){try{model=JSON.parse(schemaRaw.toString(enc).replace(/^\uFEFF/,''))?.model;break}catch{}}
 if(model){const tables=model.tables||[],rels=model.relationships||[],roles=model.roles||[];
  const mm=rels.filter(r=>r.fromCardinality==='many'&&r.toCardinality==='many');
  if(mm.length)add('Desempenho','aviso',mm.length+' relacionamento(s) muitos-para-muitos','Prefira modelo estrela.');
  const semPasta=tables.flatMap(t=>(t.measures||[]).filter(x=>!x.displayFolder).map(x=>x.name));
  if(semPasta.length>5)add('Governança','sugestao',semPasta.length+' medida(s) sem pasta de exibição',semPasta.slice(0,10).join(', '));
  if(roles.length)add('Governança','sugestao',roles.length+' papel(is) de RLS','Teste cada papel com "Exibir como".');
  const parts=tables.flatMap(t=>t.partitions||[]);
  if(parts.length&&!parts.some(p=>p.refreshPolicy))add('Desempenho','sugestao','Sem atualização incremental detectável','Avalie incremental refresh em tabelas grandes.');}}
else if(m.has('DataModel')){let rotulo='DataModel comprimido não lido',extra='';
 try{const dm=read(buf,m,'DataModel');const head=dm?dm.subarray(0,102).toString('utf16le'):'';
  if(head.startsWith('STREAM_STORAGE_SIGNATURE'))rotulo='DataModel em ABF sem compressão, ainda não lido';
  else if(head.includes('multithreaded XPrs9'))rotulo='DataModel comprimido em XPress9 multithread, não lido';
  else if(head.includes('XPress9 compression')){rotulo='DataModel comprimido em XPress9, não lido';
   let off=102,chunks=0,unc=0;
   while(off+8<=dm.length&&chunks<100000){const u=dm.readUInt32LE(off),c=dm.readUInt32LE(off+4);
    if(c===0||off+8+c>dm.length)break;unc+=u;off+=8+c;chunks++}
   if(chunks)extra=chunks+' chunk(s) XPress9, ~'+Math.round(unc/1024)+' KB descomprimido. '}}catch{}
 add('Governança','sugestao',rotulo,extra+'Use .pbit/PBIP ou Tabular Editor/BPA para DAX, relacionamentos e RLS.')}
const pesos={critico:12,aviso:6,sugestao:2};
const nota=Math.max(0,100-achados.reduce((a,f)=>a+(pesos[f.severidade]||0),0));
const out={arquivo:file,tamanhoBytes:buf.length,paginas:pages,visuais:visuals,nota,achados,geradoEm:new Date().toISOString()};
if(mode==='md'){console.log(`# Analisador de PBIX — ${file}\n\nNota: **${nota}/100** · ${pages} páginas · ${visuals} visuais\n`);
 for(const f of achados)console.log(`- [${f.severidade}] ${f.achado} (${f.categoria}) — ${f.detalhe}`)}
else console.log(JSON.stringify(out,null,2));
