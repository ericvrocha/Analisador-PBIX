// Teste XSS: nomes vindos do arquivo do usuário (tabela, medida, página,
// arquivo, cor do tema, histórico local, JSON de comparação) nunca podem
// virar HTML executável. Prova com payload sintético sobre o E() real da
// página e trava os caminhos corrigidos na auditoria de innerHTML.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(raiz, "src/analisador-pbix.html"), "utf8");
const erros = [];
const ok = (cond, msg) => { if (!cond) erros.push(msg); };

// E() real extraído da página
const m = html.match(/const E=s=>String\(s\)\.replace\(\/\[&<>"'`\]\/g,c=>\(\{[^}]*\}\[c\]\)\);/);
ok(m, "definição de E() não encontrada");
const E = eval(m[0].replace("const E=", ""));

const payload = `<img src=x onerror="alert(1)"><script>alert(2)</script>'\``;
const escapado = E(payload);
ok(!/[<>"'`]/.test(escapado), `E() deixou caractere perigoso: ${escapado}`);
ok(escapado.includes("&lt;img"), "E() não escapou <img");

// Simula os três caminhos corrigidos com nome malicioso sintético.
const nomeMalicioso = `Vendas<img src=x onerror=alert(1)>.pbix`;
const historico = "<li>" + E(nomeMalicioso) + "</li>";
ok(!historico.includes("<img"), "histórico injetaria <img>");
const corMaliciosa = `red'><script>alert(1)</script>`;
const corSegura = /^#[0-9a-fA-F]{3,8}$/.test(corMaliciosa) ? corMaliciosa : "transparent";
ok(corSegura === "transparent", "cor do tema maliciosa não foi neutralizada");

// Trava regressão: padrões sem escape não podem voltar.
const proibidos = [
  ["background:${c}", "cor do tema sem validação no style"],
  ["'<li><b>'+nome+'</b>'", "histórico: nome sem E()"],
  ["x.data+' · '+x.arquivo", "histórico: data/arquivo sem E()"],
  ["nota '+c.notaAntes", "comparação JSON: nota sem E()"],
  ["esc(a.name)+' — <b>'+a.score", "comparação: score sem esc()"],
];
for (const [padrao, msg] of proibidos) ok(!html.includes(padrao), msg);
ok(html.includes("/^#[0-9a-fA-F]{3,8}$/.test(c)"), "validação de cor do tema sumiu");

if (erros.length) {
  console.error(`teste_xss: ${erros.length} problema(s)`);
  for (const e of erros) console.error(" - " + e);
  process.exit(1);
}
console.log("teste_xss: ok (payload escapado, cor neutralizada, caminhos travados)");
