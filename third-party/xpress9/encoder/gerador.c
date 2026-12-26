// Harness nativo: gera/lê containers DataModel (single-thread e multithread)
// com sessão XPress9 compartilhada por grupo de chunks, como no .pbix real.
// Uso:
//   x9 encstream in out chunkSize
//   x9 encmt in out chunkSize prefixThreads prefixChunks mainThreads
//        (mainChunks derivado do restante; exige divisão exata)
//   x9 decstream in out
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define UNIX 1
#include "Xpress9.h"

static void *allocFn(void *ctx, int n){(void)ctx; return malloc(n>0?n:1);}
static void freeFn(void *ctx, void *p){(void)ctx; free(p);}
static unsigned char *readAll(const char *path, long *len){
  FILE *f=fopen(path,"rb"); if(!f){perror(path);exit(1);}
  fseek(f,0,SEEK_END); *len=ftell(f); fseek(f,0,SEEK_SET);
  unsigned char *b=malloc(*len>0?*len:1);
  if(*len>0 && fread(b,1,*len,f)!=(size_t)*len){fprintf(stderr,"leitura curta\n");exit(1);}
  fclose(f); return b;
}
static void check(XPRESS9_STATUS *st, const char *what){
  if(st->m_uStatus){fprintf(stderr,"%s: status %u %s\n",what,st->m_uStatus,st->m_ErrorDescription);exit(1);}
}
static void put32(FILE *f, unsigned v){ unsigned char b[4]={v,v>>8,v>>16,v>>24}; fwrite(b,1,4,f); }
static void put64(FILE *f, unsigned long long v){ for(int i=0;i<8;i++){ fputc(v&255,f); v>>=8; } }
static unsigned get32(const unsigned char *p){ return p[0]|(p[1]<<8)|(p[2]<<16)|((unsigned)p[3]<<24); }
static unsigned long long get64(const unsigned char *p){ unsigned long long v=0; for(int i=7;i>=0;i--) v=(v<<8)|p[i]; return v; }
static void putSig(FILE *f, const char *s){
  int n=strlen(s);
  for(int i=0;i<51;i++){ fputc(i<n?s[i]:0,f); fputc(0,f); }
}
// Comprime um grupo de chunks com uma sessão; devolve bytes escritos no arquivo.
static void encGroup(FILE *out, const unsigned char *data, long len, long chunkSize, long nChunks){
  XPRESS9_STATUS st;
  XPRESS9_ENCODER enc=Xpress9EncoderCreate(&st,NULL,allocFn,20,0); check(&st,"EncoderCreate");
  XPRESS9_ENCODER_PARAMS p; memset(&p,0,sizeof(p));
  p.m_cbSize=sizeof(p); p.m_uMtfEntryCount=4; p.m_uLookupDepth=9;
  p.m_uWindowSizeLog2=20; p.m_uOptimizationLevel=1; p.m_uPtrMinMatchLength=3; p.m_uMtfMinMatchLength=2;
  Xpress9EncoderStartSession(&st,enc,&p,1); check(&st,"StartSession");
  long off=0;
  for(long c=0;c<nChunks;c++){
    long n = len-off<chunkSize?len-off:chunkSize;
    if(n<0) n=0;
    Xpress9EncoderAttach(&st,enc,data+off,(unsigned)n,1); check(&st,"Attach");
    long cap=n+n/2+65536, outLen=0; unsigned char *buf=malloc(cap);
    for(;;){
      unsigned avail=Xpress9EncoderCompress(&st,enc,NULL,NULL); check(&st,"Compress");
      if(!avail) break;
      unsigned written=0;
      Xpress9EncoderFetchCompressedData(&st,enc,buf+outLen,(unsigned)(cap-outLen),&written);
      check(&st,"Fetch"); outLen+=written;
      if(!written) break;
    }
    Xpress9EncoderDetach(&st,enc,data+off,(unsigned)n); check(&st,"Detach");
    put32(out,(unsigned)n); put32(out,(unsigned)outLen); fwrite(buf,1,outLen,out);
    free(buf); off+=n;
  }
  Xpress9EncoderDestroy(&st,enc,NULL,freeFn); check(&st,"Destroy");
}
static long decGroup(const unsigned char *in, long inLen, long *pos, long nChunks,
                     unsigned char *out, long outCap){
  XPRESS9_STATUS st;
  XPRESS9_DECODER dec=Xpress9DecoderCreate(&st,NULL,allocFn,22,0); check(&st,"DecoderCreate");
  Xpress9DecoderStartSession(&st,dec,1); check(&st,"StartSession");
  long total=0;
  for(long c=0;c<nChunks;c++){
    if(*pos+8>inLen){fprintf(stderr,"chunk truncado\n");exit(1);}
    unsigned unc=get32(in+*pos), comp=get32(in+*pos+4); *pos+=8;
    if(*pos+comp>inLen){fprintf(stderr,"payload truncado\n");exit(1);}
    Xpress9DecoderAttach(&st,dec,in+*pos,comp); check(&st,"Attach");
    long got=0;
    for(;;){
      unsigned written=0,needed=0;
      unsigned avail=Xpress9DecoderFetchDecompressedData(&st,dec,out+total+got,unc-got,&written,&needed);
      check(&st,"Fetch"); got+=written;
      if(got>=(long)unc) break;
      if(!avail&&!written) break;
    }
    if(got!=(long)unc){fprintf(stderr,"chunk %ld: %ld != %u\n",c,got,unc);exit(1);}
    Xpress9DecoderDetach(&st,dec,in+*pos,comp); check(&st,"Detach");
    *pos+=comp; total+=unc;
    if(total>outCap){fprintf(stderr,"saida maior que o teto\n");exit(1);}
  }
  Xpress9DecoderDestroy(&st,dec,NULL,freeFn); check(&st,"Destroy");
  return total;
}
int main(int argc,char**argv){
  if(argc<4){fprintf(stderr,"uso: x9 encstream|encmt|decstream in out [...]\n");return 2;}
  long inLen; unsigned char *in=readAll(argv[2],&inLen);
  if(!strcmp(argv[1],"encstream")){
    long chunk=atol(argv[4]); long nChunks=(inLen+chunk-1)/chunk;
    FILE *out=fopen(argv[3],"wb");
    putSig(out,"This backup was created using XPress9 compression.");
    encGroup(out,in,inLen,chunk,nChunks);
    fclose(out); printf("encstream %ld em %ld chunks de %ld\n",inLen,nChunks,chunk);
  } else if(!strcmp(argv[1],"encmt")){
    long chunk=atol(argv[4]);
    long prefixThreads=atol(argv[5]), prefixChunks=atol(argv[6]), mainThreads=atol(argv[7]);
    long totalChunks=(inLen+chunk-1)/chunk;
    long prefixTotal=prefixThreads*prefixChunks;
    long rest=totalChunks-prefixTotal;
    if(rest<0||rest%mainThreads){fprintf(stderr,"divisao nao exata: total %ld prefixo %ld resto %ld mainThreads %ld\n",totalChunks,prefixTotal,rest,mainThreads);return 1;}
    long mainChunks=rest/mainThreads;
    FILE *out=fopen(argv[3],"wb");
    putSig(out,"This backup was created using multithreaded XPrs9.");
    put64(out,mainChunks); put64(out,prefixChunks); put64(out,prefixThreads);
    put64(out,mainThreads); put64(out,chunk);
    long off=0;
    for(long t=0;t<prefixThreads;t++){ long len=prefixChunks*chunk; if(off+len>inLen)len=inLen-off;
      encGroup(out,in+off,len,chunk,prefixChunks); off+=prefixChunks*chunk; }
    for(long t=0;t<mainThreads;t++){ long len=mainChunks*chunk; if(off+len>inLen)len=inLen-off;
      encGroup(out,in+off,len,chunk,mainChunks); off+=mainChunks*chunk; }
    fclose(out);
    printf("encmt %ld chunks=%ld prefixo %ldx%ld main %ldx%ld chunk=%ld\n",
           inLen,totalChunks,prefixThreads,prefixChunks,mainThreads,mainChunks,chunk);
  } else if(!strcmp(argv[1],"decstream")){
    char head[52]; for(int i=0;i<51;i++) head[i]=in[2*i]; head[51]=0;
    long cap=64L*1024*1024; unsigned char *out=malloc(cap); long total=0,pos=102;
    if(strstr(head,"multithreaded")){
      unsigned long long mainChunks=get64(in+pos),prefixChunks=get64(in+pos+8),
        prefixThreads=get64(in+pos+16),mainThreads=get64(in+pos+24);
      pos+=40;
      for(unsigned long long t=0;t<prefixThreads;t++)
        total+=decGroup(in,inLen,&pos,prefixChunks,out+total,cap-total);
      for(unsigned long long t=0;t<mainThreads;t++)
        total+=decGroup(in,inLen,&pos,mainChunks,out+total,cap-total);
    } else {
      // conta chunks
      long p=pos,n=0; while(p+8<=inLen){ p+=8+get32(in+p+4); n++; }
      total=decGroup(in,inLen,&pos,n,out,cap);
    }
    FILE *f=fopen(argv[3],"wb"); fwrite(out,1,total,f); fclose(f);
    printf("decstream -> %ld (pos %ld/%ld)\n",total,pos,inLen);
  } else return 2;
  return 0;
}
