#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#define __int64 long long
#define __declspec(x)
#define __unaligned
#define __rdtsc() 0
#define __debugbreak() __builtin_trap()
static __inline__ int _BitScanReverse(unsigned long *idx, unsigned v){ if(!v) return 0; *idx=(unsigned long)(31-__builtin_clz(v)); return 1; }
