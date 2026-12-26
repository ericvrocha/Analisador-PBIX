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
  metadata:256*DMB,keep:256*DMB,rows:200000,sqlitePages:2000000,cell:64*DMB,
  vpBytes:384*DMB,vpFile:256*DMB,vpValues:80000000,vpDict:20000000,
  vpDistinct:4000000,vpChars:200000000,vpCols:5000};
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
  let header,vdEntries,totalUnc=dm.length,nChunks=0,readRange,groups=null;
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
    const parsed=dmParseContainer(dm,kind);groups=parsed.groups;
    const tu=parsed.totalUnc,nc=parsed.nChunks;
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
  const readFiles=async list=>{           // [{key,off,size}] -> Map key->bytes
    const out=new Map();let total=0;
    for(const f of list){total+=f.size;
      if(f.size>DM_LIM.vpFile||total>DM_LIM.vpBytes)
        throw new Error('arquivos internos do ABF acima do limite VertiPaq')}
    if(kind==='abf'||totalUnc<=DM_LIM.keep){
      for(const f of list)out.set(f.key,await readRange(f.off,f.size));
    }else{                                // uma passagem só, retendo os trechos
      const ranges=list.map(f=>({name:f.key,off:f.off,len:f.size}));
      const kept=await dmDecompressRanges(dm,groups,ranges);
      for(const f of list)out.set(f.key,kept.get(f.key));
    }
    for(const [key,bytes] of out){
      let b=bytes;
      if(header.errorCode)b=b.subarray(0,Math.max(0,b.length-4));
      if(header.applyCompression)b=dmXpress8(b);
      out.set(key,b);
    }
    return out;
  };
  return{sqlite,info:{formato:kind,chunks:nChunks,totalUnc,
    applyCompression:header.applyCompression,errorCode:header.errorCode},
    abf:{header,vdEntries,logged,byStorage,readFiles}};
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
/* ---------- VertiPaq: tamanhos, dicionários e valores (só agregados) ----------
   Fase 1: arquivos internos do ABF mapeados pelo catálogo de storage
   (StorageFile/StorageFolder/ColumnStorage/...) -> tamanho por tabela e
   coluna, segmentos, linhas e cardinalidade do catálogo.
   Fase 2: dicionários decodificados (hash numérico/texto com Huffman,
   value encoding) -> distintos, min/max, comprimentos.
   Fase 3: segmentos .idf decodificados (RLE + bit-packing, 123-style)
   -> nulos, distintos, min/max e média ponderada por linha.
   PRIVACIDADE: só agregados saem daqui; valores crus de linhas e textos
   do dicionário nunca são devolvidos (texto: só comprimentos).
   Codificação não suportada ou acima dos tetos degrada aquela coluna
   para as estatísticas anteriores, com o motivo registrado em `nota`. */
const dmI64=(b,o)=>{const lo=dmU32(b,o),hi=dmU32(b,o+4)|0;return hi*4294967296+lo};
const dmF64=(b,o)=>new DataView(b.buffer,b.byteOffset+o,8).getFloat64(0,true);
const DM_VP_WIDTH={0xaba37:1,0xaba38:2,0xaba39:3,0xaba3a:4,0xaba3b:5,0xaba3c:6,
  0xaba3d:7,0xaba3e:8,0xaba3f:9,0xaba40:10,0xaba42:12,0xaba46:16,0xaba4b:21,
  0xaba56:32};
function dmParseIdfMeta(b){
  const tag=(o,t)=>{for(let i=0;i<6;i++)if(b[o+i]!==t.charCodeAt(i))return false;return true};
  if(b.length<20||!tag(0,'<1:CP\0'))throw new Error('idfmeta sem cabeçalho CP');
  const nSeg=dmU64(b,6);
  if(!nSeg||nSeg>100000)throw new Error('idfmeta com segmentos demais');
  let pos=14;const segs=[];
  for(let s=0;s<nSeg;s++){
    if(pos+26>b.length||!tag(pos,'<1:CS\0'))throw new Error('idfmeta truncado (CS)');
    pos+=6;
    const records=dmU64(b,pos),flag=dmU64(b,pos+8),cls=dmU32(b,pos+16);pos+=20;
    let sub=null;
    if(cls===0xaba5a){                       // híbrido RLE + bit-packing
      if(pos+33>b.length)throw new Error('idfmeta truncado (híbrido)');
      sub=dmU32(b,pos);pos+=4+8+8+8+4+1;
    }else{                                   // largura fixa
      if(pos+8>b.length)throw new Error('idfmeta truncado (fixo)');
      pos+=8;
    }
    if(pos+59>b.length||!tag(pos,'<1:SS\0'))throw new Error('idfmeta truncado (SS)');
    pos+=6;
    const minId=dmU32(b,pos+8),maxId=dmU32(b,pos+12),origMin=dmU32(b,pos+16);
    const rows=dmU64(b,pos+28),hasNulls=b[pos+36]!==0;
    pos+=53;
    if(!tag(pos,'SS:1>\0'))throw new Error('idfmeta sem fecho SS');
    pos+=6;
    const hasBp=b[pos++]!==0;let countBp=0;
    if(hasBp){
      if(pos+28>b.length||!tag(pos,'<1:CS\0'))throw new Error('idfmeta truncado (bitpack)');
      pos+=6;countBp=dmU64(b,pos);pos+=8+8+1;
      if(!tag(pos,'CS:1>\0'))throw new Error('idfmeta sem fecho CS do bitpack');
      pos+=6;
    }
    if(pos+6>b.length||!tag(pos,'CS:1>\0'))throw new Error('idfmeta sem fecho CS');
    pos+=6;
    segs.push({records,flag,cls,sub,minId,maxId,origMin,rows,hasNulls,countBp});
  }
  if(pos+6>b.length||!tag(pos,'CP:1>\0'))throw new Error('idfmeta sem fecho CP');
  return segs;
}
/* Decodifica os data_ids de um .idf agregando por id (sem guardar linhas).
   agg: {rows,nulls,ids:Set|null,minId,maxId,sumId} — ids vira null se o
   conjunto passar do teto (distintos degradam, o resto continua). */
function dmDecodeIdf(b,segs,baseId,budget,agg){
  let pos=0;
  const add=(id,count)=>{
    if(!count)return;
    agg.rows+=count;budget.values-=count;
    if(budget.values<0)throw new Error('valores demais para decodificar (teto VertiPaq)');
    if(id===2){agg.nulls+=count;return}      // data_id 2 = nulo reservado
    if(id<agg.minId)agg.minId=id;
    if(id>agg.maxId)agg.maxId=id;
    agg.sumId+=id*count;
    if(agg.ids){agg.ids.add(id);
      if(agg.ids.size>DM_LIM.vpDistinct)agg.ids=null}
    if(agg.porId){agg.porId.set(id,(agg.porId.get(id)||0)+count);
      if(agg.porId.size>DM_LIM.vpDistinct)agg.porId=null}
  };
  for(const seg of segs){
    if(pos+8>b.length)throw new Error('idf truncado (primário)');
    const prim=dmU64(b,pos);pos+=8;
    if(prim>100000000||pos+8*prim+8>b.length)throw new Error('idf com primário fora do arquivo');
    const entries=[];
    for(let i=0;i<prim;i++)entries.push([dmU32(b,pos+8*i),dmU32(b,pos+8*i+4)]);
    pos+=8*prim;
    const subN=dmU64(b,pos);pos+=8;
    if(subN>100000000||pos+8*subN>b.length)throw new Error('idf com subsegmento fora do arquivo');
    const subOff=pos;pos+=8*subN;
    if(seg.cls!==0xaba5a)
      throw new Error('segmento de largura fixa (classe 0x'+seg.cls.toString(16)+') não decodificado');
    if(seg.sub===0xaba5b){                   // 123-style: ids sequenciais
      const rows=seg.rows||seg.records;
      if(rows>DM_LIM.vpValues)throw new Error('segmento 123 acima do teto');
      budget.values-=rows;
      if(budget.values<0)throw new Error('valores demais para decodificar (teto VertiPaq)');
      agg.rows+=rows;
      if(rows){agg.minId=Math.min(agg.minId,seg.minId);
        agg.maxId=Math.max(agg.maxId,seg.minId+rows-1);
        agg.sumId+=rows*seg.minId+rows*(rows-1)/2;
        if(agg.ids){if(rows>DM_LIM.vpDistinct)agg.ids=null;
          else for(let i=0;i<rows;i++)agg.ids.add(seg.minId+i)}
        agg.sequencial=true}
      continue;
    }
    const width=DM_VP_WIDTH[seg.sub];
    if(!width)throw new Error('subclasse de compressão desconhecida 0x'+
      (seg.sub>>>0).toString(16));
    const per=Math.floor(64/width),mask=width===32?0xffffffff:(1<<width)-1;
    if(seg.countBp>per*subN)throw new Error('bit-packing além do subsegmento');
    let bpOff=0,segRows=0;
    const packedAt=i=>{
      const word=Math.floor(i/per),shift=(i%per)*width;
      const lo=dmU32(b,subOff+8*word),hi=dmU32(b,subOff+8*word+4);
      let v;
      if(shift+width<=32)v=(lo>>>shift)&mask;
      else if(shift>=32)v=(hi>>>(shift-32))&mask;
      else v=((lo>>>shift)|(hi<<(32-shift)))>>>0&mask;
      return (seg.hasNulls?baseId:seg.minId)+v;
    };
    for(const [dv,rep] of entries){
      if(!rep)continue;
      if((dv+bpOff)>>>0===0xffffffff){       // marcador: valores do subsegmento
        if(bpOff+rep>seg.countBp)throw new Error('marcador bit-packing além do declarado');
        for(let i=0;i<rep;i++)add(packedAt(bpOff+i),1);
        bpOff+=rep;segRows+=rep;
      }else{add(dv,rep);segRows+=rep}
    }
    if(bpOff!==seg.countBp)throw new Error('bit-packing consumido difere do idfmeta');
    if(seg.rows&&segRows!==seg.rows)
      throw new Error('linhas do segmento ('+segRows+') diferem do idfmeta ('+seg.rows+')');
  }
  if(pos!==b.length)throw new Error('idf com bytes sobrando após os segmentos');
}
/* Dicionário numérico (hash): header 28B + count u64 + elemSize u32 + valores.
   Devolve agregados e, se couber no orçamento, o vetor p/ média ponderada. */
function dmDictNumeric(b,budget){
  if(b.length<40)throw new Error('dicionário numérico truncado');
  const tipo=dmU32(b,0)|0,count=dmU64(b,28),elem=dmU32(b,36);
  if(tipo!==0&&tipo!==1)throw new Error('tipo de dicionário numérico desconhecido');
  if(elem!==4&&elem!==8)throw new Error('elemento de dicionário inválido');
  if(count>DM_LIM.vpDict||40+count*elem>b.length)
    throw new Error('dicionário numérico além do arquivo/teto');
  budget.dict-=count;
  if(budget.dict<0)throw new Error('dicionários demais para decodificar (teto VertiPaq)');
  const valores=count<=2000000?new Float64Array(count):null;
  let min=Infinity,max=-Infinity;
  for(let i=0;i<count;i++){
    const o=40+i*elem;
    const v=tipo===1?(elem===8?dmF64(b,o):new DataView(b.buffer,b.byteOffset+o,4).getFloat32(0,true))
      :(elem===8?dmI64(b,o):dmU32(b,o)|0);
    if(valores)valores[i]=v;
    if(v<min)min=v;if(v>max)max=v;
  }
  return{count,min:count?min:null,max:count?max:null,valores};
}
/* Huffman canônico da página comprimida (MS-XLDM 2.7.4): encodeArray de
   128 bytes, nibble baixo = símbolo par; bits MSB-first; bytes do buffer
   trocados em pares adjacentes. */
function dmHuffmanLengths(ea){
  const lens=new Uint8Array(256);
  for(let i=0;i<128;i++){lens[2*i]=ea[i]&15;lens[2*i+1]=ea[i]>>4}
  return lens;
}
function dmHuffmanDecode(buf,startBit,endBit,lens,maxSymbols){
  const order=[];
  for(let s=0;s<256;s++)if(lens[s])order.push([lens[s],s]);
  order.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const rev=new Map();let code=0,prev=0;
  for(const [l,s] of order){code<<=(l-prev);rev.set(l+':'+code,s);code++;prev=l}
  const byteAt=i=>{const j=i^1;return j<buf.length?buf[j]:0};  // swap de pares
  const out=[];let pos=startBit;
  while(pos<endBit&&out.length<maxSymbols){
    let c=0,found=-1;
    for(let l=1;l<=15;l++){
      if(pos>=endBit)break;
      c=(c<<1)|((byteAt(pos>>3)>>(7-(pos&7)))&1);pos++;
      const s=rev.get(l+':'+c);
      if(s!==undefined){found=s;break}
    }
    if(found<0)throw new Error('código Huffman inválido no dicionário');
    out.push(found);
  }
  return out;
}
/* Dicionário de texto: páginas (comprimidas Huffman ou cruas UTF-16LE) +
   vetor de handles no fim. Devolve só comprimentos (por id e agregados). */
function dmDictString(b,budget){
  if(b.length<53)throw new Error('dicionário de texto truncado');
  const count=dmU64(b,28),longest=dmU64(b,37),pageCount=dmU64(b,45);
  if(count>DM_LIM.vpDict||pageCount>100000||longest>10000000)
    throw new Error('dicionário de texto acima do teto');
  budget.dict-=count;
  if(budget.dict<0)throw new Error('dicionários demais para decodificar (teto VertiPaq)');
  const handlesStart=b.length-12-8*count;
  if(handlesStart<53||dmU64(b,handlesStart)!==count||dmU32(b,handlesStart+8)!==8)
    throw new Error('vetor de handles do dicionário não fecha');
  const handles=[];
  for(let i=0;i<count;i++)
    handles.push([dmU32(b,handlesStart+12+8*i),dmU32(b,handlesStart+16+8*i)]);
  const comprimentos=count<=5000000?new Uint32Array(count):null;
  let pos=53,seen=0,paginasComprimidas=0,minLen=Infinity,maxLen=0,sumLen=0;
  const reg=(idx,len)=>{
    if(comprimentos&&idx<count)comprimentos[idx]=len;
    if(len<minLen)minLen=len;if(len>maxLen)maxLen=len;sumLen+=len;seen++;
    budget.chars-=len;
    if(budget.chars<0)throw new Error('texto demais para decodificar (teto VertiPaq)');
  };
  for(let p=0;p<pageCount;p++){
    if(pos+30>handlesStart)throw new Error('página de dicionário truncada');
    const startIndex=dmU64(b,pos+9),strCount=dmU64(b,pos+17);
    const compressed=b[pos+25]!==0;
    if(dmU32(b,pos+26)!==0xaabbccdd)throw new Error('página sem marca de início');
    pos+=30;
    if(startIndex+strCount>count)throw new Error('página além dos handles');
    if(!compressed){
      if(pos+24>handlesStart)throw new Error('página crua truncada');
      const used=dmU64(b,pos+8),alloc=dmU64(b,pos+16);pos+=24;
      if(alloc>DM_LIM.vpFile||pos+alloc+4>handlesStart+4)
        throw new Error('buffer de página crua fora do arquivo');
      let chars=0,idx=startIndex;
      const end=pos+Math.min(alloc,used*2);
      for(let o=pos;o+1<end;o+=2){
        if(b[o]===0&&b[o+1]===0){reg(idx++,chars);chars=0}
        else chars++;
      }
      if(idx!==startIndex+strCount)
        throw new Error('strings da página crua não fecham com o cabeçalho');
      pos+=alloc;
      if(dmU32(b,pos)!==0xabcdabcd)throw new Error('página crua sem marca de fim');
      pos+=4;
    }else{
      paginasComprimidas++;
      if(pos+16>handlesStart)throw new Error('página comprimida truncada');
      const totalBits=dmU32(b,pos),charset=dmU32(b,pos+4),alloc=dmU64(b,pos+8);
      pos+=16;
      const single=charset===0x000aba91;
      if(!single&&charset!==0x000aba92)
        throw new Error('charset Huffman desconhecido 0x'+charset.toString(16));
      if(single)pos+=1;                      // characterSetUsed
      if(pos+4+128+8>handlesStart)throw new Error('cabeçalho Huffman truncado');
      pos+=4;                                // uiDecodeBits
      const lens=dmHuffmanLengths(b.subarray(pos,pos+128));pos+=128;
      const bufSize=dmU64(b,pos);pos+=8;
      const bufStart=pos;
      // O fim do buffer nem sempre é alloc/ui64BufferSize: localiza a marca
      // de fim validando o que vem depois (próxima página ou handles).
      let endMark=-1;
      const from=bufStart+Math.min(alloc,bufSize,Math.ceil(totalBits/8));
      for(let o=Math.max(bufStart,from-8);o+4<=handlesStart;o++){
        if(dmU32(b,o)!==0xabcdabcd)continue;
        const next=o+4;
        if(next===handlesStart){endMark=o;break}
        if(p+1<pageCount&&next+30<=handlesStart&&
           dmU64(b,next+9)===startIndex+strCount&&
           dmU32(b,next+26)===0xaabbccdd){endMark=o;break}
      }
      if(endMark<0)throw new Error('página comprimida sem marca de fim');
      const buf=b.subarray(bufStart,endMark);
      const pageHandles=[];
      for(let i=0;i<strCount;i++){
        const h=handles[startIndex+i];
        if(h[1]!==p)throw new Error('handle aponta para outra página');
        pageHandles.push([h[0],startIndex+i]);
      }
      pageHandles.sort((a,c)=>a[0]-c[0]);
      for(let i=0;i<pageHandles.length;i++){
        const [off,idx]=pageHandles[i];
        const nextOff=i+1<pageHandles.length?pageHandles[i+1][0]
          :(totalBits>off?totalBits:buf.length*8);
        if(nextOff<off||off>buf.length*8)
          throw new Error('offset de handle fora da página');
        const syms=dmHuffmanDecode(buf,off,nextOff,lens,
          (longest+1)*(single?1:2));
        reg(idx,single?syms.length:Math.floor(syms.length/2));
      }
      pos=endMark+4;
    }
  }
  if(seen!==count)throw new Error('strings decodificadas diferem do cabeçalho');
  return{count,paginas:pageCount,paginasComprimidas,comprimentos,
    minLen:count?minLen:null,maxLen:count?maxLen:null,
    mediaLen:count?sumLen/count:null};
}
const dmSerialDate=v=>{                      // serial OLE/Excel -> ISO (UTC)
  if(!isFinite(v))return null;
  const ms=Math.round((v-25569)*86400000);
  const d=new Date(ms);
  return isNaN(d)?null:d.toISOString().slice(0,10);
};
/* Monta o VertiPaq a partir do catálogo de storage + arquivos do ABF.
   Devolve null se o catálogo não tiver storage (ex.: vetores sintéticos
   antigos); erros por coluna degradam só aquela coluna. */
async function dmVertiPaq(sqlite,abf,info){
  const wanted=new Set(['Table','Column','ColumnStorage','DictionaryStorage',
    'StorageFile','StorageFolder','ColumnPartitionStorage','SegmentStorage',
    'AttributeHierarchy','AttributeHierarchyStorage']);
  const cat=dmSqlite(sqlite,wanted);
  const rows=n=>cat.get(n)||[];
  if(!rows('ColumnStorage').length||!rows('StorageFile').length)return null;
  const byId=(list)=>new Map(list.map(r=>[r.ID,r]));
  const colStorage=byId(rows('ColumnStorage')),
    dictStorage=byId(rows('DictionaryStorage')),
    storageFile=byId(rows('StorageFile')),
    storageFolder=byId(rows('StorageFolder'));
  const fileEntry=new Map();                 // caminho lógico -> entrada VD
  for(const f of abf.logged){
    const e=abf.byStorage.get(f.storage);
    if(e)fileEntry.set(f.path.replace(/\//g,'\\').toLowerCase(),e);
  }
  const entryOf=storageFileId=>{
    const sf=storageFile.get(storageFileId);
    if(!sf||!dmStr(sf.FileName))return null;
    const folder=storageFolder.get(sf.StorageFolderID);
    const path=((folder&&dmStr(folder.Path))?folder.Path+'\\':'')+sf.FileName;
    const key=path.replace(/\//g,'\\').toLowerCase();
    if(fileEntry.has(key))return fileEntry.get(key);
    for(const [k,e] of fileEntry)          // log traz caminho absoluto
      if(k.endsWith('\\'+key)){fileEntry.set(key,e);return e}
    return null;
  };
  const sizeOf=id=>{const e=entryOf(id);return e?e.size:0};
  const partsByColStorage=new Map();
  for(const cp of rows('ColumnPartitionStorage')){
    if(!partsByColStorage.has(cp.ColumnStorageID))
      partsByColStorage.set(cp.ColumnStorageID,[]);
    partsByColStorage.get(cp.ColumnStorageID).push(cp);
  }
  const segStorage=byId(rows('SegmentStorage'));
  const hidxByColumn=new Map();
  const ahStorage=byId(rows('AttributeHierarchyStorage'));
  for(const ah of rows('AttributeHierarchy')){
    const st=ahStorage.get(ah.AttributeHierarchyStorageID);
    if(st&&st.StorageFileID)hidxByColumn.set(ah.ColumnID,st.StorageFileID);
  }
  const tablesById=new Map(),tables=[];
  for(const t of rows('Table')){
    if((t.SystemFlags|0)&1)continue;
    const name=dmStr(t.Name);if(!name)continue;
    const table={nome:name,oculta:!!t.IsHidden,bytes:0,linhas:0,colunas:[]};
    tablesById.set(t.ID,table);tables.push(table);
  }
  const budget={values:DM_LIM.vpValues,dict:DM_LIM.vpDict,chars:DM_LIM.vpChars};
  const toRead=[];                           // arquivos a ler numa passagem
  const jobs=[];
  let nCols=0;
  for(const c of rows('Column')){
    const table=tablesById.get(c.TableID);
    const name=dmStr(c.ExplicitName)||dmStr(c.InferredName);
    if(!table||!name)continue;
    if(++nCols>DM_LIM.vpCols)break;
    const cs=colStorage.get(c.ColumnStorageID);
    const dt=c.ExplicitDataType&&c.ExplicitDataType!==1?c.ExplicitDataType:c.InferredDataType;
    const col={nome:name,tipo:DM_DATATYPE[dt]||'',
      rowNumber:c.Type===3,bytes:0,bytesDicionario:0,bytesSegmentos:0,
      bytesIndice:0,segmentos:0,linhas:null,distintos:null,nulos:null,
      min:null,max:null,media:null,comprimentoMedio:null,
      codificacao:null,nota:null};
    table.colunas.push(col);
    if(!cs){col.nota='sem storage no catálogo';continue}
    const ds=dictStorage.get(cs.DictionaryStorageID);
    const parts=partsByColStorage.get(cs.ID)||[];
    col.linhas=typeof cs.Statistics_RowCount==='number'?cs.Statistics_RowCount:null;
    col.distintos=typeof cs.Statistics_DistinctStates==='number'
      ?cs.Statistics_DistinctStates:null;
    if(ds&&ds.Type===1&&ds.StorageFileID){
      col.bytesDicionario=sizeOf(ds.StorageFileID);
      col.codificacao='hash';
      const e=entryOf(ds.StorageFileID);
      if(e)toRead.push({key:'dict:'+c.ID,off:e.off,size:e.size});
    }else if(ds&&ds.Type===2)col.codificacao='value';
    else col.codificacao='sem dicionário';
    for(const cp of parts){
      col.bytesSegmentos+=sizeOf(cp.StorageFileID);
      const ss=segStorage.get(cp.SegmentStorageID);
      if(ss){col.segmentos+=ss.SegmentCount||0;
        col.bytesSegmentos+=sizeOf(ss.StorageFileID);
        const em=entryOf(ss.StorageFileID),ei=entryOf(cp.StorageFileID);
        if(em&&ei){
          toRead.push({key:'meta:'+cp.ID,off:em.off,size:em.size});
          toRead.push({key:'idf:'+cp.ID,off:ei.off,size:ei.size});
        }
      }
    }
    const hidx=hidxByColumn.get(c.ID);
    if(hidx)col.bytesIndice=sizeOf(hidx);
    col.bytes=col.bytesDicionario+col.bytesSegmentos+col.bytesIndice;
    table.bytes+=col.bytes;
    if(col.linhas!==null)table.linhas=Math.max(table.linhas,col.linhas);
    jobs.push({c,cs,ds,col,parts,dt});
  }
  let files=new Map(),leituraNota=null;
  try{files=await abf.readFiles(toRead)}
  catch(e){leituraNota='arquivos internos não lidos: '+String(e&&e.message||e).slice(0,140)}
  for(const {c,cs,ds,col,parts,dt} of jobs){
    try{
      let dict=null;
      if(col.codificacao==='hash'&&files.has('dict:'+c.ID)){
        const b=files.get('dict:'+c.ID);
        const tipo=dmU32(b,0)|0;
        if(tipo===2){dict=dmDictString(b,budget);col.dicionario={
          distintos:dict.count,paginas:dict.paginas,
          paginasComprimidas:dict.paginasComprimidas,
          comprimentoMin:dict.minLen,comprimentoMax:dict.maxLen,
          comprimentoMedio:dict.mediaLen}}
        else{dict=dmDictNumeric(b,budget);col.dicionario={
          distintos:dict.count,min:dict.min,max:dict.max}}
        if(dict.count!==null&&col.distintos!==null&&
           Math.abs(dict.count-col.distintos)>1&&col.distintos>dict.count)
          col.nota='distintos do catálogo incluem o estado nulo';
      }
      // Fase 3: segmentos
      const baseId=typeof cs.Statistics_OriginalMinSegmentDataID==='number'
        ?cs.Statistics_OriginalMinSegmentDataID:2;
      const agg={rows:0,nulls:0,ids:new Set(),porId:new Map(),
        minId:Infinity,maxId:-Infinity,sumId:0,sequencial:false};
      let decoded=false,segNota=null;
      for(const cp of parts){
        const metaB=files.get('meta:'+cp.ID),idfB=files.get('idf:'+cp.ID);
        if(!metaB||!idfB){segNota='segmento fora do ABF';continue}
        try{dmDecodeIdf(idfB,dmParseIdfMeta(metaB),baseId,budget,agg);decoded=true}
        catch(e){segNota=String(e&&e.message||e).slice(0,140)}
      }
      if(decoded&&agg.rows){
        col.linhas=agg.rows;
        col.nulos=agg.nulls;
        if(agg.ids)col.distintos=agg.ids.size;
        else if(col.distintos!==null&&agg.nulls)col.distintos=Math.max(0,col.distintos-1);
        const valorDeId=id=>{
          if(col.codificacao==='value'&&ds){
            if(!(ds.Magnitude>=1))return null;   // magnitude <1: ambíguo, degrada
            return (id+ds.BaseId)/ds.Magnitude;
          }
          if(dict&&dict.valores){
            const v=dict.valores[id-3];
            return v===undefined?null:v;
          }
          return null;
        };
        const numerico=['int64','double','decimal','boolean','dateTime'].includes(col.tipo);
        if(numerico&&agg.minId!==Infinity){
          const naoNulos=agg.rows-agg.nulls;
          if(col.codificacao==='value'&&ds){
            if(ds.Magnitude>=1){           // linear: extremos vêm dos ids
              col.min=(agg.minId+ds.BaseId)/ds.Magnitude;
              col.max=(agg.maxId+ds.BaseId)/ds.Magnitude;
              if(naoNulos>0)col.media=(agg.sumId/naoNulos+ds.BaseId)/ds.Magnitude;
            }else col.nota='value encoding com magnitude < 1: min/max/média não exibidos';
          }else if(dict&&dict.valores&&agg.porId){
            // dicionário não é ordenado: extremos e média pelos ids presentes
            let soma=0,ok=true;
            for(const [id,n] of agg.porId){
              const v=dict.valores[id-3];
              if(v===undefined){ok=false;break}
              soma+=v*n;
              if(col.min===null||v<col.min)col.min=v;
              if(col.max===null||v>col.max)col.max=v;
            }
            if(ok&&naoNulos>0)col.media=soma/naoNulos;
            else{col.min=dict.min;col.max=dict.max}
          }else if(dict&&dict.min!==undefined){
            col.min=dict.min;col.max=dict.max;
          }
          if(col.tipo==='dateTime'&&col.min!==null){
            col.minData=dmSerialDate(col.min);col.maxData=dmSerialDate(col.max);
          }
        }
        if(col.tipo==='string'&&dict&&dict.comprimentos&&agg.porId){
          let soma=0,n=0;
          for(const [id,cnt] of agg.porId){
            const len=dict.comprimentos[id-3];
            if(len===undefined)continue;
            soma+=len*cnt;n+=cnt;
          }
          if(n)col.comprimentoMedio=soma/n;
        }
        if(segNota)col.nota=(col.nota?col.nota+'; ':'')+'parte dos segmentos: '+segNota;
      }else if(segNota&&parts.length){
        col.nota=(col.nota?col.nota+'; ':'')+'valores não decodificados: '+segNota;
        // fase 2 ainda vale: min/max do dicionário/value encoding
        if(dict&&dict.min!==undefined&&dict.min!==null){
          col.min=dict.min;col.max=dict.max;
          if(col.tipo==='dateTime'){
            col.minData=dmSerialDate(col.min);col.maxData=dmSerialDate(col.max);
          }
        }else if(col.codificacao==='value'&&ds&&ds.Magnitude>=1&&
                 typeof cs.Statistics_MinDataID==='number'){
          col.min=(cs.Statistics_MinDataID+ds.BaseId)/ds.Magnitude;
          col.max=(cs.Statistics_MaxDataID+ds.BaseId)/ds.Magnitude;
        }
      }
      if(col.linhas)col.bytesPorLinha=col.bytes/col.linhas;
      const bruto=col.linhas?(col.tipo==='string'
        ?col.linhas*((col.comprimentoMedio||(dict&&dict.mediaLen)||0)*2+2)
        :col.linhas*8):0;
      if(bruto>0)col.taxaCompressao=col.bytes/bruto;
    }catch(e){
      col.nota=(col.nota?col.nota+'; ':'')+
        'estatísticas degradadas: '+String(e&&e.message||e).slice(0,140);
    }
  }
  tables.sort((a,b)=>b.bytes-a.bytes);
  for(const t of tables)t.colunas.sort((a,b)=>b.bytes-a.bytes);
  const bytesTabelas=tables.reduce((a,t)=>a+t.bytes,0);
  const bytesArquivos=abf.logged.reduce((a,f)=>a+((abf.byStorage.get(f.storage)||{}).size||0),0);
  const metaEntry=abf.logged.find(f=>/(^|[\\/])metadata\.sqlitedb$/i.test(f.path));
  const bytesMetadata=metaEntry?(abf.byStorage.get(metaEntry.storage)||{}).size||0:0;
  return{
    totalDescomprimido:info.totalUnc,
    bytesArquivosInternos:bytesArquivos,
    bytesTabelasUsuario:bytesTabelas,
    bytesMetadata,
    bytesSistemaEIndices:Math.max(0,bytesArquivos-bytesTabelas-bytesMetadata),
    arquivosInternos:abf.logged.length,
    tabelas:tables,
    nota:leituraNota,
  };
}
async function dmReadModel(dm){
  const {sqlite,info,abf}=await dmExtractMetadata(dm);
  const {model,counts}=dmBuildModel(sqlite);
  let vertipaq=null,vertipaqNota=null;
  try{vertipaq=await dmVertiPaq(sqlite,abf,info)}
  catch(e){vertipaqNota=String(e&&e.message||e).slice(0,160)}
  return{model,vertipaq,info:{...info,...counts,
    ...(vertipaq?{vertipaqBytes:vertipaq.bytesTabelasUsuario}:{}),
    ...(vertipaqNota?{vertipaqNota}:{})}};
}
