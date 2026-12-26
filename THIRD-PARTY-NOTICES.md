# Avisos de terceiros

## XPress9 (Microsoft)

O decodificador XPress9 embutido na ferramenta (WebAssembly em base64 em
`src/analisador-pbix.html` e `cli/analisador.mjs`, binário em
`src/xpress9-dec.wasm`) é compilado a partir do código-fonte que a Microsoft
publica sob a licença MIT no repositório
[microsoft/Extensible-Storage-Engine](https://github.com/microsoft/Extensible-Storage-Engine)
(`dev/ese/src/_xpress9`), vendorizado sem alterações em
`third-party/xpress9/` (o encoder, em `third-party/xpress9/encoder/`, é usado
só para gerar vetores de teste). O wrapper freestanding
(`third-party/xpress9/wrapper.c`) e os shims de portabilidade são deste
projeto. Reconstrução: `tools/build-xpress9-wasm.sh` e depois
`python3 tools/inline-datamodel.py`.

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
