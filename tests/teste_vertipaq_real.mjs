// Teste opcional contra um .pbix real (não embutido no repo, sem download):
//   node tests/teste_vertipaq_real.mjs caminho/para/arquivo.pbix
// Confere invariantes: linhas coerentes, distintos <= linhas, tamanhos
// plausíveis frente ao DataModel descomprimido.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arquivo = process.argv[2];
if (!arquivo) { console.error('uso: node tests/teste_vertipaq_real.mjs arquivo.pbix'); process.exit(2); }
const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cli', 'analisador.mjs');
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++; };

const out = JSON.parse(execFileSync('node', [cli, arquivo], { encoding: 'utf8', maxBuffer: 64 * 1048576 }));
const vp = out.vertipaq;
ok(!!vp, 'vertipaq presente');
if (vp) {
  ok(vp.bytesArquivosInternos <= vp.totalDescomprimido, 'arquivos internos <= descomprimido');
  ok(vp.bytesTabelasUsuario + vp.bytesMetadata <= vp.bytesArquivosInternos,
     'tabelas + metadados <= arquivos internos');
  for (const t of vp.tabelas) {
    const linhas = new Set(t.colunas.map(c => c.linhas).filter(v => v !== null));
    ok(linhas.size <= 1, t.nome + ': linhas coerentes entre colunas (' + [...linhas].join(',') + ')');
    for (const c of t.colunas) {
      if (c.distintos !== null && c.linhas !== null)
        ok(c.distintos <= c.linhas, t.nome + '[' + c.nome + ']: distintos <= linhas');
      if (c.nulos !== null && c.linhas !== null)
        ok(c.nulos <= c.linhas, t.nome + '[' + c.nome + ']: nulos <= linhas');
    }
    console.log('  ' + t.nome + ': ' + t.bytes + ' bytes, ' + t.linhas + ' linhas, ' +
                t.colunas.length + ' colunas');
  }
}
console.log(falhas ? falhas + ' falha(s)' : 'invariantes VertiPaq ok no arquivo real');
process.exit(falhas ? 1 : 0);
