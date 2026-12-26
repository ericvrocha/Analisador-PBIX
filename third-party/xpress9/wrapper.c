// Wrapper WASM freestanding do decodificador XPress9 (Microsoft, MIT).
// Sessão por grupo de chunks: o histórico do decoder é compartilhado entre
// os chunks do grupo (single-thread = um grupo; multithread = um por thread).
//
// Memória: duas arenas bump sobre o heap.
//   [__heap_base .. +16MB)  arena do decoder (uma alocação de ~6,4MB)
//   [depois)                arena scratch (in/out de cada chunk)
// O JS garante memória suficiente (memory.grow) antes de alocar.
//
// API:
//   x9_heap_base() -> endereço inicial do heap
//   x9_dec_new() -> handle ou 0        (reseta a arena do decoder)
//   x9_dec_free(handle)
//   x9_scratch_reset()
//   x9_malloc(n) -> ptr (scratch, alinhado a 16)
//   x9_dec_chunk(handle,in,inLen,out,outCap) -> bytes ou -status
#include <stddef.h>
#include <string.h>
#define UNIX 1
#include "Xpress9.h"

extern unsigned char __heap_base;
#define DEC_ARENA (16u * 1024u * 1024u)
static unsigned char *decPtr;
static unsigned char *scratchPtr;

unsigned x9_heap_base(void){ return (unsigned)(unsigned long)&__heap_base; }

static void *decAlloc(void *ctx, int n){
  (void)ctx;
  if(!decPtr) decPtr = &__heap_base;
  unsigned long p = ((unsigned long)decPtr + 15) & ~15UL;
  unsigned long end = p + (n > 0 ? (unsigned)n : 1);
  if(end > (unsigned long)&__heap_base + DEC_ARENA) return NULL;
  decPtr = (unsigned char*)end;
  return (void*)p;
}
static void decFree(void *ctx, void *p){ (void)ctx; (void)p; }

void *x9_dec_new(void){
  XPRESS9_STATUS st;
  decPtr = &__heap_base;
  XPRESS9_DECODER dec = Xpress9DecoderCreate(&st, NULL, decAlloc, 22, 0);
  if(st.m_uStatus || !dec) return NULL;
  Xpress9DecoderStartSession(&st, dec, 1);
  if(st.m_uStatus) return NULL;
  return (void*)dec;
}
void x9_dec_free(void *handle){
  if(!handle) return;
  XPRESS9_STATUS st;
  Xpress9DecoderDestroy(&st, (XPRESS9_DECODER)handle, NULL, decFree);
  decPtr = &__heap_base;
}
void x9_scratch_reset(void){ scratchPtr = &__heap_base + DEC_ARENA; }
void *x9_malloc(unsigned n){
  if(!scratchPtr) x9_scratch_reset();
  unsigned long p = ((unsigned long)scratchPtr + 15) & ~15UL;
  scratchPtr = (unsigned char*)(p + n);
  return (void*)p;
}
int x9_dec_chunk(void *handle, const unsigned char *in, unsigned inLen,
                 unsigned char *out, unsigned outCap){
  XPRESS9_STATUS st;
  XPRESS9_DECODER dec = (XPRESS9_DECODER)handle;
  Xpress9DecoderAttach(&st, dec, in, inLen);
  if(st.m_uStatus) return -(int)st.m_uStatus;
  unsigned total = 0;
  for(;;){
    unsigned written = 0, needed = 0;
    unsigned avail = Xpress9DecoderFetchDecompressedData(
      &st, dec, out + total, outCap - total, &written, &needed);
    if(st.m_uStatus) return -(int)st.m_uStatus;
    total += written;
    if(total >= outCap) break;
    if(!avail && !written) break;
  }
  Xpress9DecoderDetach(&st, dec, in, inLen);
  if(st.m_uStatus) return -(int)st.m_uStatus;
  return (int)total;
}

// libc mínima (o compilador pode emitir chamadas a estas)
void *memcpy(void *dst, const void *src, size_t n){
  unsigned char *d = dst; const unsigned char *s = src;
  while(n--) *d++ = *s++;
  return dst;
}
void *memmove(void *dst, const void *src, size_t n){
  unsigned char *d = dst; const unsigned char *s = src;
  if(d < s){ while(n--) *d++ = *s++; }
  else { d += n; s += n; while(n--) *--d = *--s; }
  return dst;
}
void *memset(void *dst, int c, size_t n){
  unsigned char *d = dst;
  while(n--) *d++ = (unsigned char)c;
  return dst;
}
int memcmp(const void *a, const void *b, size_t n){
  const unsigned char *x = a, *y = b;
  while(n--){ if(*x != *y) return *x - *y; x++; y++; }
  return 0;
}
size_t strlen(const char *s){ size_t n = 0; while(s[n]) n++; return n; }
