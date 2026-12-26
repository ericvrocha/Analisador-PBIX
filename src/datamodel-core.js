/* ---------- leitura do DataModel (.pbix): XPress9 + ABF + metadata.sqlitedb ----------
   Núcleo compartilhado entre a página (embutido) e a CLI (duplicado em
   cli/analisador.mjs — manter os dois em sincronia; a fonte é
   src/datamodel-core.js e tools/inline-datamodel.py injeta nos dois).

   Caminho: DataModel -> (XPress9 WASM) -> ABF -> metadata.sqlitedb ->
   modelo no mesmo formato TMSL que as regras já consomem (.pbit/PBIP).
   O decodificador XPress9 é o código MIT da Microsoft
   (microsoft/Extensible-Storage-Engine, dev/ese/src/_xpress9), compilado
   para WASM freestanding e embutido em base64; ver THIRD-PARTY-NOTICES.md.
   Nada sai da máquina: sem rede, sem eval; a CSP libera só
   'wasm-unsafe-eval' para compilar esse módulo embutido.

   Segurança: todo tamanho/offset vindo do arquivo é validado contra tetos
   antes de alocar; qualquer inconsistência lança Error e quem chama degrada
   para o aviso de formato (a análise do resto do arquivo continua). */
const DMB=1048576;
const DM_LIM={chunk:64*DMB,total:2048*DMB,chunks:200000,xml:64*DMB,
  metadata:256*DMB,keep:256*DMB,rows:200000,sqlitePages:2000000,cell:64*DMB};
const DM_X9_B64='__X9_B64__';
let dmEnginePromise=null;
function dmEngine(){
  if(!dmEnginePromise)dmEnginePromise=(async()=>{
    const bin=atob(DM_X9_B64),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    const {instance}=await WebAssembly.instantiate(bytes,{});
    return instance.exports;
  })();
  return dmEnginePromise;
}
const dmU32=(b,o)=>(b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0;
const dmU64=(b,o)=>{const lo=dmU32(b,o),hi=dmU32(b,o+4);
  if(hi>0x1fffff)throw new Error('valor de 64 bits grande demais no contêiner');
  return hi*4294967296+lo};
function dmSignature(dm){
  if(!dm||dm.length<102)return null;
  let head='';for(let i=0;i<102;i+=2)head+=String.fromCharCode(dm[i]|(dm[i+1]<<8));
  if(head.startsWith('\uFEFFSTREAM_STORAGE_SIGNATURE'))return'abf';
  if(head.startsWith('This backup was created using multithreaded XPrs9.'))return'xpress9-multithread';
  if(head.startsWith('This backup was created using XPress9 compression.'))return'xpress9';
  return null;
}
/* Contêiner: grupos de chunks; dentro do grupo o decoder compartilha o
   histórico, entre grupos (threads) o histórico recomeça. */
function dmParseContainer(dm,kind){
  const groups=[];let totalUnc=0,nChunks=0;
  const readChunks=(pos,count,limit)=>{
    const chunks=[];
    for(let i=0;i<count;i++){
      if(pos+8>dm.length)throw new Error('chunk truncado no DataModel');
      const unc=dmU32(dm,pos),comp=dmU32(dm,pos+4);pos+=8;
      if(!unc||!comp||unc>limit||comp>DM_LIM.chunk)throw new Error('tamanho de chunk fora do limite');
      if(pos+comp>dm.length)throw new Error('payload de chunk truncado');
      chunks.push({off:pos,comp,unc});pos+=comp;
      totalUnc+=unc;if(totalUnc>DM_LIM.total)throw new Error('DataModel descomprimido acima do limite');
      if(++nChunks>DM_LIM.chunks)throw new Error('chunks demais no DataModel');
    }
    return{chunks,pos};
  };
  if(kind==='xpress9'){
    let pos=102;const chunks=[];
    while(pos<dm.length){const r=readChunks(pos,1,DM_LIM.chunk);chunks.push(r.chunks[0]);pos=r.pos}
    if(!chunks.length)throw new Error('DataModel sem chunks');
    groups.push(chunks);
  }else{ // multithread: 5 campos u64 após a assinatura
    if(dm.length<142)throw new Error('cabeçalho multithread truncado');
    const mainChunks=dmU64(dm,102),prefixChunks=dmU64(dm,110),
      prefixThreads=dmU64(dm,118),mainThreads=dmU64(dm,126),chunkSize=dmU64(dm,134);
    if(!chunkSize||chunkSize>DM_LIM.chunk)throw new Error('chunkSize multithread fora do limite');
    if(prefixThreads>1024||mainThreads>1024)throw new Error('threads demais no contêiner');
    let pos=142;
    for(const [threads,count] of [[prefixThreads,prefixChunks],[mainThreads,mainChunks]])
      for(let t=0;t<threads;t++){const r=readChunks(pos,count,chunkSize);groups.push(r.chunks);pos=r.pos}
    if(!nChunks)throw new Error('DataModel sem chunks');
  }
  return{groups,totalUnc,nChunks};
}
/* Descomprime o stream inteiro chamando onChunk(bytes, offsetAbsoluto).
   O buffer de cada chunk é reutilizado: copie o que for reter. */
async function dmDecompress(dm,groups,onChunk){
  const x=await dmEngine();
  const heapBase=x.x9_heap_base(),decArena=16*DMB;
  let absOff=0;
  for(const chunks of groups){
    const dec=x.x9_dec_new();
    if(!dec)throw new Error('não foi possível criar o decodificador XPress9');
    try{
      for(const c of chunks){
        const need=heapBase+decArena+c.comp+c.unc+64;
        const cur=x.memory.buffer.byteLength;
        if(need>cur)x.memory.grow(Math.ceil((need-cur)/65536));
        x.x9_scratch_reset();
        const inPtr=x.x9_malloc(c.comp),outPtr=x.x9_malloc(c.unc);
        new Uint8Array(x.memory.buffer).set(dm.subarray(c.off,c.off+c.comp),inPtr);
        const n=x.x9_dec_chunk(dec,inPtr,c.comp,outPtr,c.unc);
        if(n<0)throw new Error('XPress9 rejeitou um chunk (status '+(-n)+')');
        if(n!==c.unc)throw new Error('chunk descomprimiu '+n+' de '+c.unc+' bytes');
        onChunk(new Uint8Array(x.memory.buffer,outPtr,c.unc),absOff);
        absOff+=c.unc;
      }
    }finally{x.x9_dec_free(dec)}
  }
  return absOff;
}
/* Retém só os intervalos pedidos do stream descomprimido. `ranges` pode
   crescer durante a passagem (onProgress), ex.: o header revela onde fica
   o VirtualDirectory. Devolve Map nome -> Uint8Array completo. */
async function dmDecompressRanges(dm,groups,ranges,onProgress){
  const kept=new Map();
  const ensure=r=>{if(!kept.has(r.name))kept.set(r.name,{buf:new Uint8Array(r.len),filled:0,r})};
  ranges.forEach(ensure);
  await dmDecompress(dm,groups,(bytes,absOff)=>{
    for(const r of ranges){
      ensure(r);
      const s=Math.max(r.off,absOff),e=Math.min(r.off+r.len,absOff+bytes.length);
      if(e>s){const k=kept.get(r.name);
        k.buf.set(bytes.subarray(s-absOff,e-absOff),s-r.off);k.filled+=e-s}
    }
    if(onProgress)onProgress(absOff+bytes.length);
  });
  const out=new Map();
  for(const [name,k] of kept){
    if(k.filled!==k.r.len)throw new Error('trecho '+name+' incompleto no ABF');
    out.set(name,k.buf);
  }
  return out;
}
/* ---------- ABF ---------- */
function dmXmlText(bytes){
  let text;
  if(bytes.length>=2&&bytes[0]===0xFF&&bytes[1]===0xFE)
    text=new TextDecoder('utf-16le').decode(bytes.subarray(2));
  else if(bytes.length>=2&&bytes[1]===0)
    text=new TextDecoder('utf-16le').decode(bytes);
  else text=new TextDecoder('utf-8').decode(bytes);
  return text.replace(/\0+$/,'');
}
const dmUnescape=s=>s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,(m,e)=>
  e==='amp'?'&':e==='lt'?'<':e==='gt'?'>':e==='quot'?'"':e==='apos'?"'":
  String.fromCodePoint(e[1]==='x'?parseInt(e.slice(2),16):parseInt(e.slice(1),10)));
function dmTag(xml,tag){
  const m=xml.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'));
  return m?dmUnescape(m[1].trim()):null;
}
function dmBlocks(xml,tag){
  const out=[],re=new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','g');let m;
  while((m=re.exec(xml))){out.push(m[1]);if(out.length>200000)throw new Error('entradas demais no ABF')}
  return out;
}
function dmNum(text,what){
  if(text===null||!/^\d+$/.test(text))throw new Error('ABF sem '+what+' válido');
  const n=Number(text);
  if(!Number.isSafeInteger(n))throw new Error(what+' grande demais no ABF');
  return n;
}
function dmParseAbfHeader(page){
  if(page.length<4096)throw new Error('página de header do ABF truncada');
  const sig=dmXmlText(page.subarray(0,72));
  if(!sig.includes('STREAM_STORAGE_SIGNATURE'))throw new Error('ABF sem assinatura STREAM_STORAGE');
  const xml=dmXmlText(page.subarray(72,4096));
  return{
    vdOff:dmNum(dmTag(xml,'m_cbOffsetHeader'),'m_cbOffsetHeader'),
    vdSize:dmNum(dmTag(xml,'DataSize'),'DataSize'),
    errorCode:dmTag(xml,'ErrorCode')==='true',
    applyCompression:dmTag(xml,'ApplyCompression')==='true',
  };
}
function dmParseVD(bytes){
  const xml=dmXmlText(bytes);
  const entries=dmBlocks(xml,'BackupFile').map(b=>({
    path:dmTag(b,'Path')||'',
    size:dmNum(dmTag(b,'Size'),'Size'),
    off:dmNum(dmTag(b,'m_cbOffsetHeader'),'m_cbOffsetHeader'),
  }));
  if(!entries.length)throw new Error('VirtualDirectory vazio');
  return entries;
}
function dmParseLog(bytes){
  const xml=dmXmlText(bytes);
  return dmBlocks(xml,'BackupFile').map(b=>({
    path:dmTag(b,'Path')||'',storage:dmTag(b,'StoragePath')||'',
  })).filter(f=>f.path&&f.storage);
}
/* Xpress8 (MS-XCA Plain LZ77) dos arquivos internos de ABF antigo:
   blocos [u16le descomprimido][u16le comprimido][corpo]; tamanhos iguais
   = corpo cru. Flags de 32 bits consumidas do bit mais significativo. */
function dmXpress8(bytes){
  const out=[];let pos=0,total=0;
  while(pos<bytes.length){
    if(pos+4>bytes.length)throw new Error('bloco Xpress8 truncado');
    const unc=bytes[pos]|(bytes[pos+1]<<8),comp=bytes[pos+2]|(bytes[pos+3]<<8);pos+=4;
    if(pos+comp>bytes.length)throw new Error('corpo Xpress8 truncado');
    const body=bytes.subarray(pos,pos+comp);pos+=comp;
    total+=unc;if(total>DM_LIM.metadata)throw new Error('arquivo interno acima do limite');
    if(comp===unc){out.push(body.slice());continue}
    const buf=new Uint8Array(unc);let ip=0,op=0,flags=0,flagBits=0,nibble=-1;
    const byte=()=>{if(ip>=body.length)throw new Error('Xpress8 truncado');return body[ip++]};
    while(op<unc){
      if(!flagBits){if(ip+4>body.length)throw new Error('flags Xpress8 truncadas');
        flags=dmU32(body,ip);ip+=4;flagBits=32}
      const isMatch=(flags>>>31)&1;flags=(flags<<1)>>>0;flagBits--;
      if(!isMatch){buf[op++]=byte();continue}
      const tok=byte()|(byte()<<8);
      const offset=(tok>>3)+1;let len=tok&7;
      if(len===7){
        let nb;
        if(nibble<0){const b=byte();nb=b&15;nibble=b>>4}else{nb=nibble;nibble=-1}
        len+=nb;
        if(nb===15){const b=byte();len+=b;
          if(b===255){const w=byte()|(byte()<<8);
            len=w===0?(byte()|(byte()<<8)|(byte()<<16)|((byte()<<24)>>>0)):w}}
      }
      len+=3;
      if(offset>op)throw new Error('match Xpress8 antes do início');
      if(op+len>unc)throw new Error('match Xpress8 além do tamanho declarado');
      for(let i=0;i<len;i++){buf[op]=buf[op-offset];op++}
    }
    out.push(buf);
  }
  const all=new Uint8Array(total);let p=0;
  for(const b of out){all.set(b,p);p+=b.length}
  return all;
}
/* Extrai o metadata.sqlitedb do DataModel (qualquer uma das 3 formas). */
async function dmExtractMetadata(dm){
  const kind=dmSignature(dm);
  if(!kind)throw new Error('assinatura do DataModel não reconhecida');
  let header,vdEntries,totalUnc=dm.length,nChunks=0,readRange;
  if(kind==='abf'){
    header=dmParseAbfHeader(dm.subarray(0,4096));
    if(header.vdOff+header.vdSize>dm.length)throw new Error('VirtualDirectory fora do ABF');
    if(header.vdSize>DM_LIM.xml)throw new Error('VirtualDirectory acima do limite');
    vdEntries=dmParseVD(dm.subarray(header.vdOff,header.vdOff+header.vdSize));
    readRange=async(off,len)=>{
      if(off+len>dm.length)throw new Error('arquivo fora do ABF');
      return dm.subarray(off,off+len).slice();
    };
  }else{
    const {groups,totalUnc:tu,nChunks:nc}=dmParseContainer(dm,kind);
    totalUnc=tu;nChunks=nc;
    if(totalUnc<=DM_LIM.keep){           // cabe: uma passagem, stream inteiro
      const abf=new Uint8Array(totalUnc);
      await dmDecompress(dm,groups,(bytes,off)=>abf.set(bytes,off));
      header=dmParseAbfHeader(abf.subarray(0,4096));
      if(header.vdOff+header.vdSize>abf.length)throw new Error('VirtualDirectory fora do ABF');
      if(header.vdSize>DM_LIM.xml)throw new Error('VirtualDirectory acima do limite');
      vdEntries=dmParseVD(abf.subarray(header.vdOff,header.vdOff+header.vdSize));
      readRange=async(off,len)=>{
        if(off+len>abf.length)throw new Error('arquivo fora do ABF');
        return abf.subarray(off,off+len).slice();
      };
    }else{                               // grande: reter só header+VD, depois log, depois metadata
      const kept=await dmDecompressRanges(dm,groups,
        [{name:'header',off:0,len:4096}]);
      header=dmParseAbfHeader(kept.get('header'));
      if(header.vdSize>DM_LIM.xml)throw new Error('VirtualDirectory acima do limite');
      if(header.vdOff+header.vdSize>totalUnc)throw new Error('VirtualDirectory fora do ABF');
      const vdKept=await dmDecompressRanges(dm,groups,
        [{name:'vd',off:header.vdOff,len:header.vdSize}]);
      vdEntries=dmParseVD(vdKept.get('vd'));
      readRange=async(off,len)=>{
        if(len>DM_LIM.metadata)throw new Error('arquivo interno acima do limite');
        if(off+len>totalUnc)throw new Error('arquivo fora do ABF');
        const k=await dmDecompressRanges(dm,groups,[{name:'f',off,len}]);
        return k.get('f');
      };
    }
  }
  const byStorage=new Map(vdEntries.map(e=>[e.path,e]));
  const logEntry=vdEntries[vdEntries.length-1];
  if(logEntry.size>DM_LIM.xml)throw new Error('BackupLog acima do limite');
  let logBytes=await readRange(logEntry.off,logEntry.size);
  if(header.errorCode)logBytes=logBytes.subarray(0,Math.max(0,logBytes.length-4));
  const logged=dmParseLog(logBytes);
  const meta=logged.find(f=>/(^|[\\/])metadata\.sqlitedb$/i.test(f.path));
  if(!meta)throw new Error('BackupLog sem metadata.sqlitedb');
  const entry=byStorage.get(meta.storage);
  if(!entry)throw new Error('metadata.sqlitedb fora do VirtualDirectory');
  if(entry.size>DM_LIM.metadata)throw new Error('metadata.sqlitedb acima do limite');
  let sqlite=await readRange(entry.off,entry.size);
  if(header.errorCode)sqlite=sqlite.subarray(0,Math.max(0,sqlite.length-4));
  if(header.applyCompression)sqlite=dmXpress8(sqlite);
  if(sqlite.length<100||dmXmlText(sqlite.subarray(0,15))!=='SQLite format 3')
    throw new Error('metadata.sqlitedb não é um SQLite válido');
  return{sqlite,info:{formato:kind,chunks:nChunks,totalUnc,
    applyCompression:header.applyCompression,errorCode:header.errorCode}};
}
/* ---------- SQLite mínimo (só leitura das tabelas do catálogo) ---------- */
function dmSqlite(bytes,wanted){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const pageSize=dv.getUint16(16,false)===1?65536:dv.getUint16(16,false);
  if(pageSize<512||pageSize>65536||(pageSize&(pageSize-1)))throw new Error('page size SQLite inválido');
  const encoding=dv.getUint32(56,false);
  const dec=new TextDecoder(encoding===2?'utf-16le':encoding===3?'utf-16be':'utf-8');
  const nPages=Math.floor(bytes.length/pageSize);
  if(nPages>DM_LIM.sqlitePages)throw new Error('SQLite com páginas demais');
  const varint=(b,o)=>{let v=0;for(let i=0;i<9;i++){const c=b[o+i];
    if(i===8)return{v:v*256+c,n:9};
    v=v*128+(c&127);if(!(c&128))return{v,n:i+1}}throw new Error('varint SQLite inválido')};
  const record=(b,o,len)=>{
    const h=varint(b,o);let p=o+h.n;const types=[];
    while(p<o+h.v){const t=varint(b,p);types.push(t.v);p+=t.n;if(types.length>512)throw new Error('colunas demais')}
    let q=o+h.v;const vals=[];
    for(const t of types){
      if(t===0)vals.push(null);
      else if(t>=1&&t<=6){const n=[0,1,2,3,4,6,8][t];let v=0;
        for(let i=0;i<n;i++)v=v*256+b[q+i];
        if(n&&b[q]&128)v-=Math.pow(256,n);
        vals.push(v);q+=n}
      else if(t===7){vals.push(new DataView(b.buffer,b.byteOffset+q,8).getFloat64(0,false));q+=8}
      else if(t===8)vals.push(0);
      else if(t===9)vals.push(1);
      else if(t>=12){const n=(t-12)>>1;
        if(q+n>o+len)throw new Error('registro SQLite truncado');
        vals.push(t%2?dec.decode(b.subarray(q,q+n)):b.subarray(q,q+n));q+=n}
      else throw new Error('tipo serial SQLite inválido');
    }
    return vals;
  };
  const rowsOf=(rootPage,limit)=>{
    const rows=[];let visited=0;
    const walk=page=>{
      if(page<1||page>nPages)throw new Error('página SQLite fora do arquivo');
      if(++visited>DM_LIM.sqlitePages)throw new Error('páginas demais no SQLite');
      const base=(page-1)*pageSize,hdr=base+(page===1?100:0);
      const type=bytes[hdr];
      if(type!==0x05&&type!==0x0D)throw new Error('página SQLite inesperada');
      const nCells=dv.getUint16(hdr+3,false);
      const ptrs=hdr+(type===0x05?12:8);
      for(let i=0;i<nCells;i++){
        const cell=base+dv.getUint16(ptrs+2*i,false);
        if(cell>=base+pageSize)throw new Error('célula SQLite fora da página');
        if(type===0x05){walk(dv.getUint32(cell,false));continue}
        const pl=varint(bytes,cell);let p=cell+pl.n;
        const rid=varint(bytes,p);p+=rid.n;
        const usable=pageSize-bytes[20];
        let local=pl.v;
        if(pl.v>usable-35){
          const minLocal=((usable-12)*32/255|0)-23;
          local=minLocal+(pl.v-minLocal)%(usable-4);
          if(local>usable-35)local=minLocal;
        }
        if(local>DM_LIM.cell)throw new Error('célula SQLite acima do limite');
        let payload;
        if(local>=pl.v)payload=bytes.subarray(p,p+pl.v);
        else{
          const parts=[bytes.subarray(p,p+local)];let got=local;
          let ov=dv.getUint32(p+local,false);
          while(ov&&got<pl.v){
            if(ov<1||ov>nPages)throw new Error('overflow SQLite fora do arquivo');
            if(++visited>DM_LIM.sqlitePages)throw new Error('páginas demais no SQLite');
            const ob=(ov-1)*pageSize;
            const take=Math.min(pageSize-4,pl.v-got);
            parts.push(bytes.subarray(ob+4,ob+4+take));got+=take;
            ov=dv.getUint32(ob,false);
          }
          if(got<pl.v)throw new Error('overflow SQLite truncado');
          payload=new Uint8Array(pl.v);let q=0;
          for(const part of parts){payload.set(part,q);q+=part.length}
        }
        rows.push({rowid:rid.v,vals:record(payload,0,payload.length)});
        if(rows.length>limit)throw new Error('linhas demais numa tabela do catálogo');
      }
      if(type===0x05)walk(dv.getUint32(hdr+8,false));
    };
    walk(rootPage);
    return rows;
  };
  const master=rowsOf(1,10000);
  const tables=new Map();
  for(const r of master){
    const [type,name,,root,sql]=r.vals;
    if(type!=='table'||typeof name!=='string'||!wanted.has(name))continue;
    if(typeof sql!=='string')continue;
    const open=sql.indexOf('('),close=sql.lastIndexOf(')');
    if(open<0||close<open)continue;
    const cols=[];let depth=0,cur='';
    const flush=()=>{const t=cur.trim();cur='';
      if(!t)return;
      const m=t.match(/^"([^"]+)"|^`([^`]+)`|^\[([^\]]+)\]|^(\S+)/);
      const col=m&&(m[1]||m[2]||m[3]||m[4]);
      if(col&&!/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)$/i.test(col))cols.push(col)};
    for(const ch of sql.slice(open+1,close)){
      if(ch==='(')depth++;if(ch===')')depth--;
      if(ch===','&&depth===0)flush();else cur+=ch;
    }
    flush();
    const rows=rowsOf(root,DM_LIM.rows).map(({rowid,vals})=>{
      const o={};
      cols.forEach((c,i)=>{o[c]=vals[i]===undefined?null:vals[i]});
      if((o.ID===null||o.ID===undefined)&&cols.includes('ID'))o.ID=rowid;
      return o;
    });
    tables.set(name,rows);
  }
  return tables;
}
/* ---------- catálogo -> modelo no formato que as regras consomem ---------- */
const DM_DATATYPE={1:'automatic',2:'string',6:'int64',8:'double',9:'dateTime',
  10:'decimal',11:'boolean',17:'binary',19:'unknown',20:'variant'};
const DM_SUMMARIZE={1:'default',2:'none',3:'sum',4:'min',5:'max',6:'count',
  7:'average',8:'distinctCount'};
const dmStr=v=>typeof v==='string'&&v!==''?v:null;
function dmBuildModel(sqlite){
  const wanted=new Set(['Table','Column','Measure','Relationship','Role',
    'TablePermission','Partition','RefreshPolicy','Annotation']);
  const cat=dmSqlite(sqlite,wanted);
  const rows=n=>cat.get(n)||[];
  const tablesById=new Map(),tables=[];
  for(const t of rows('Table')){
    if((t.SystemFlags|0)&1)continue;               // tabela interna do motor
    const name=dmStr(t.Name);if(!name)continue;
    const table={name,dataCategory:dmStr(t.DataCategory)||'',
      isHidden:!!t.IsHidden,columns:[],measures:[],partitions:[]};
    tablesById.set(t.ID,table);tables.push(table);
  }
  if(!tables.length)throw new Error('catálogo sem tabelas do modelo');
  const colById=new Map();
  for(const c of rows('Column')){
    const table=tablesById.get(c.TableID);
    const name=dmStr(c.ExplicitName)||dmStr(c.InferredName);
    if(name)colById.set(c.ID,{table:table?table.name:null,name});
    if(!table||!name)continue;
    const dt=c.ExplicitDataType&&c.ExplicitDataType!==1?c.ExplicitDataType:c.InferredDataType;
    table.columns.push({name,
      type:c.Type===3?'rowNumber':c.Type===2?'calculated':'data',
      dataType:DM_DATATYPE[dt]||'',
      summarizeBy:DM_SUMMARIZE[c.SummarizeBy]||'default',
      isHidden:!!c.IsHidden,
      expression:dmStr(c.Expression)||'',
      formatString:dmStr(c.FormatString)||'',
      displayFolder:dmStr(c.DisplayFolder)||'',
      description:dmStr(c.Description)||''});
  }
  let nMeasures=0;
  for(const m of rows('Measure')){
    const table=tablesById.get(m.TableID),name=dmStr(m.Name);
    if(!table||!name)continue;
    table.measures.push({name,expression:dmStr(m.Expression)||'',
      formatString:dmStr(m.FormatString)||'',
      displayFolder:dmStr(m.DisplayFolder)||'',
      description:dmStr(m.Description)||'',isHidden:!!m.IsHidden});
    nMeasures++;
  }
  const refreshTables=new Set(rows('RefreshPolicy').map(r=>r.TableID));
  for(const p of rows('Partition')){
    const table=tablesById.get(p.TableID);if(!table)continue;
    table.partitions.push({name:dmStr(p.Name)||'',
      refreshPolicy:refreshTables.has(p.TableID)?{}:undefined,
      source:{expression:dmStr(p.QueryDefinition)||''}});
  }
  const card=v=>v===1?'one':v===2?'many':'';
  const relationships=[];
  for(const r of rows('Relationship')){
    const from=tablesById.get(r.FromTableID),to=tablesById.get(r.ToTableID);
    if(!from||!to)continue;
    relationships.push({fromTable:from.name,toTable:to.name,
      fromColumn:(colById.get(r.FromColumnID)||{}).name||'',
      toColumn:(colById.get(r.ToColumnID)||{}).name||'',
      fromCardinality:card(r.FromCardinality),toCardinality:card(r.ToCardinality),
      crossFilteringBehavior:r.CrossFilteringBehavior===2?'bothDirections':
        r.CrossFilteringBehavior===3?'automatic':'oneDirection',
      isActive:r.IsActive===null||r.IsActive===undefined?true:!!r.IsActive});
  }
  const rolesById=new Map(),roles=[];
  for(const r of rows('Role')){
    const name=dmStr(r.Name);if(!name)continue;
    const role={name,tablePermissions:[]};
    rolesById.set(r.ID,role);roles.push(role);
  }
  for(const p of rows('TablePermission')){
    const role=rolesById.get(p.RoleID);if(!role)continue;
    const table=tablesById.get(p.TableID);
    const filter=dmStr(p.FilterExpression);
    if(filter||p.MetadataPermission===1)
      role.tablePermissions.push({table:table?table.name:'',
        filterExpression:filter||''});
  }
  return{model:{tables,relationships,roles},
    counts:{tables:tables.length,measures:nMeasures,
      relationships:relationships.length,roles:roles.length}};
}
async function dmReadModel(dm){
  const {sqlite,info}=await dmExtractMetadata(dm);
  const {model,counts}=dmBuildModel(sqlite);
  return{model,info:{...info,...counts}};
}
