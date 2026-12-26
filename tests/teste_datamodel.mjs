// Teste de ponta a ponta da leitura do DataModel (sem arquivo real):
//   python3 tests/gerar_vetores_datamodel.py /tmp/vetores-datamodel
//   node tests/teste_datamodel.mjs [/tmp/vetores-datamodel]
// Gera .pbix sintéticos (ABF cru, Xpress8 interno, XPress9 single e
// multithread, truncado, corrompido) e confere a CLI sobre cada um.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2] || '/tmp/vetores-datamodel';
const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cli', 'analisador.mjs');
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++; };

for (const [nome, formato] of [['single', 'xpress9'], ['mt', 'xpress9-multithread'],
                               ['cru', 'abf'], ['x8', 'abf']]) {
  const out = JSON.parse(execFileSync('node', [cli, path.join(dir, nome + '.pbix')],
    { encoding: 'utf8' }));
  ok(out.modelo && out.modelo.formato === formato, nome + ': formato ' + formato);
  ok(out.modelo && out.modelo.tables === 6 && out.modelo.measures === 7 &&
     out.modelo.relationships === 3 && out.modelo.roles === 2,
     nome + ': 6 tabelas, 7 medidas, 3 relacionamentos, 2 papéis');
  const titulos = out.achados.map(a => a.achado).join(' | ');
  ok(/muitos-para-muitos/.test(titulos), nome + ': regra muitos-para-muitos disparou');
  ok(/bidirecional/.test(titulos), nome + ': regra bidirecional disparou');
  ok(/RLS sem permissão/.test(titulos), nome + ': regra RLS sem filtro disparou');
  ok(!/não lido/.test(titulos), nome + ': sem aviso de modelo não lido');
}
for (const nome of ['truncado', 'corrompido']) {
  const out = JSON.parse(execFileSync('node', [cli, path.join(dir, nome + '.pbix')],
    { encoding: 'utf8' }));
  ok(!out.modelo, nome + ': modelo não lido');
  ok(out.achados.some(a => /não lido/.test(a.achado)),
     nome + ': degradou para o aviso, análise do resto seguiu');
}
console.log(falhas ? falhas + ' falha(s)' : 'todos os testes passaram');
process.exit(falhas ? 1 : 0);
