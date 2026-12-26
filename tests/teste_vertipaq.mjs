// Teste do VertiPaq sobre o vetor sintético (valores conhecidos):
//   python3 tests/gerar_vetores_vertipaq.py /tmp/vetores-vertipaq
//   node tests/teste_vertipaq.mjs [/tmp/vetores-vertipaq]
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2] || '/tmp/vetores-vertipaq';
const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cli', 'analisador.mjs');
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++; };
const perto = (a, b) => a !== null && a !== undefined && Math.abs(a - b) < 1e-3 // JSON da CLI arredonda a 4 casas (v1.2.0);

const out = JSON.parse(execFileSync('node', [cli, path.join(dir, 'vertipaq.pbix')], { encoding: 'utf8' }));
const vp = out.vertipaq;
ok(!!vp, 'vertipaq presente no JSON da CLI');
const vendas = vp && vp.tabelas.find(t => t.nome === 'Vendas');
ok(!!vendas && vendas.linhas === 10, 'Vendas com 10 linhas reconstruídas');
const col = n => vendas.colunas.find(c => c.nome === n);
const valor = col('Valor'), cliente = col('Cliente'), qtd = col('Qtd');
ok(valor.distintos === 4 && valor.nulos === 1, 'Valor: 4 distintos, 1 nulo');
ok(perto(valor.min, 10.5) && perto(valor.max, 40), 'Valor: min 10,5 max 40');
ok(perto(valor.media, (10.5 * 4 + 20 * 3 + 30.25 + 40) / 9), 'Valor: média ponderada');
ok(cliente.distintos === 3 && cliente.nulos === 1, 'Cliente: 3 distintos, 1 nulo');
ok(perto(cliente.comprimentoMedio, (3 * 5 + 5 * 3 + 5) / 9), 'Cliente: comprimento médio');
ok(qtd.distintos === 3 && qtd.nulos === 1 && perto(qtd.min, 1) && perto(qtd.max, 3) &&
   perto(qtd.media, 2), 'Qtd (value encoding): distintos/nulos/min/max/média');
ok(vendas.bytes > 0 && vp.bytesTabelasUsuario === vendas.bytes, 'tamanhos por tabela somam');
ok(vp.bytesArquivosInternos >= vp.bytesTabelasUsuario + vp.bytesMetadata,
   'arquivos internos cobrem tabelas + metadados');
console.log(falhas ? falhas + ' falha(s)' : 'todos os testes VertiPaq passaram');
process.exit(falhas ? 1 : 0);
