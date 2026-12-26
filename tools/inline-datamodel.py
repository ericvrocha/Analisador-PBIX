#!/usr/bin/env python3
"""Injeta o núcleo de leitura do DataModel na página e na CLI.

Fonte: src/datamodel-core.js (com o marcador __X9_B64__) +
src/xpress9-dec.wasm (base64). Destinos, entre os marcadores
/* == datamodel-core:inicio == */ e /* == datamodel-core:fim == */:
  - src/analisador-pbix.html
  - cli/analisador.mjs
Rode após alterar o núcleo ou reconstruir o WASM
(tools/build-xpress9-wasm.sh). Sem dependências.
"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BEGIN = '/* == datamodel-core:inicio == */'
END = '/* == datamodel-core:fim == */'


def main():
    core = (ROOT / 'src/datamodel-core.js').read_text(encoding='utf-8')
    wasm = (ROOT / 'src/xpress9-dec.wasm').read_bytes()
    if '__X9_B64__' not in core:
        sys.exit('src/datamodel-core.js sem o marcador __X9_B64__')
    injected = core.replace('__X9_B64__', base64.b64encode(wasm).decode())
    for rel in ('src/analisador-pbix.html', 'cli/analisador.mjs'):
        path = ROOT / rel
        text = path.read_text(encoding='utf-8')
        pattern = re.compile(re.escape(BEGIN) + r'.*?' + re.escape(END), re.S)
        if not pattern.search(text):
            sys.exit(f'{rel} sem os marcadores datamodel-core')
        text = pattern.sub(lambda _: BEGIN + '\n' + injected + END, text, count=1)
        path.write_text(text, encoding='utf-8')
        print(rel, 'atualizado;', len(injected), 'bytes de núcleo injetados')


if __name__ == '__main__':
    main()
