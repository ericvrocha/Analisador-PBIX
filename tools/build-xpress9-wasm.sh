#!/bin/sh
# Reconstrói src/xpress9-dec.wasm a partir do decodificador XPress9 da
# Microsoft (MIT, ver third-party/xpress9/LICENSE) + wrapper freestanding.
# Requer clang com alvo wasm32 (sem emscripten).
set -eu
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp third-party/xpress9/Xpress9DecHuffman.c third-party/xpress9/Xpress9DecLz77.c \
   third-party/xpress9/Xpress9Misc.c third-party/xpress9/Xpress9Internal.h \
   third-party/xpress9/Xpress9Lz77Dec.i "$TMP/"
cp third-party/xpress9/xpress9.h "$TMP/Xpress9.h"   # includes usam esta caixa
clang --target=wasm32 -O2 -w -nostdlib -ffreestanding \
  -DUNIX -DXPRESS9_CALL= -DXPRESS9_MAX_TRACE_LEVEL=0 \
  -DXPRESS9_USE_SSE2=0 -DXPRESS9_USE_SSE4=0 \
  -include third-party/xpress9/port-wasm.h \
  -I third-party/xpress9/include -I "$TMP" \
  -Wl,--no-entry \
  -Wl,--export=x9_heap_base -Wl,--export=x9_dec_new -Wl,--export=x9_dec_free \
  -Wl,--export=x9_scratch_reset -Wl,--export=x9_malloc -Wl,--export=x9_dec_chunk \
  -Wl,--export-memory -Wl,--initial-memory=1048576 \
  -o src/xpress9-dec.wasm \
  third-party/xpress9/wrapper.c \
  "$TMP/Xpress9DecHuffman.c" "$TMP/Xpress9DecLz77.c" "$TMP/Xpress9Misc.c"
ls -la src/xpress9-dec.wasm
echo "Agora rode: python3 tools/inline-datamodel.py"
