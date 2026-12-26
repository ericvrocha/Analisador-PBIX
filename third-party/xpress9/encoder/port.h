#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#define __int64 long long
#define __declspec(x)
#define __unaligned
#define __rdtsc() 0
#define __debugbreak() __builtin_trap()
static __inline__ int _BitScanReverse(unsigned long *idx, unsigned v){ if(!v) return 0; *idx=(unsigned long)(31-__builtin_clz(v)); return 1; }
#define _TRUNCATE 0
#include <stdarg.h>
static __inline__ int _snprintf_s(char *buf,size_t sz,size_t trunc,const char *fmt,...){(void)trunc;va_list ap;va_start(ap,fmt);int r=vsnprintf(buf,sz,fmt,ap);va_end(ap);return r;}
