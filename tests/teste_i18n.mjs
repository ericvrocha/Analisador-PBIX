/* Proteção contra mistura PT/EN no Analisador.
 *
 * Falha se uma string visível em português não tiver cobertura em inglês:
 * dicionário/padrões (trText), ramo por idioma (LANGEN/ENQ/ENM/EN ? EN : PT),
 * tabelas pareadas (LIBEN, RECEN/RECENCODE, rgFixEn) ou exceção justificada.
 *
 * Exceções (não são texto da interface):
 * - dados fictícios do exemplo sintético (demo): nomes de página/tabelas/M
 *   declarados como fictícios na página;
 * - valores internos de origem ('modelo'/'relatório'), chaves de exportação
 *   PT (o esquema EN é conferido abaixo) e fontes de regex;
 * - conteúdo vindo do arquivo do usuário nunca é traduzido (não está aqui).
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'src/analisador-pbix.html'), 'utf8');

let failures = 0;
const fail = (msg) => { failures++; console.error('FALHA i18n:', msg); };

/* Marcadores de português (sem ×/÷ e sem palavras iguais em inglês: no/as/do). */
const PT = /[À-ÖØ-öø-ÿ]|\b(de|da|dos|das|em|na|nos|nas|para|com|sem|por|pelo|pela|que|os|um|uma|ao|seu|sua|mais|menos|arquivo|achados?|nota|colunas?|medidas?|tabelas?|páginas?|visuais|relatório|modelo|dados|configurações|exemplo|funções|receitas|histórico|análise|análises|versão|versões|tamanho|tempo|gerado|exportar|comparar|limpar|copiar|baixar|abrir|fechar|buscar|todos|todas|nenhum|nenhuma|novo|novos|resolvidos|persistentes)\b/i;

/* Tradutor real da página (DICT + PATTERNS + trText). */
const seg = html.slice(html.indexOf('var DICT='), html.indexOf('function tr(root)'));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(seg + ';globalThis.trText=trText;globalThis.DICT=DICT;', ctx);
const trText = ctx.trText;

/* ---------- 1. Texto estático do HTML ---------- */
const staticText = html
  .replace(/<script>[\s\S]*?<\/script>/g, '')
  .replace(/<style>[\s\S]*?<\/style>/g, '')
  .replace(/<[^>]+>/g, '\n');
for (const line of staticText.split('\n')) {
  const t = line.trim();
  if (!t || !PT.test(t)) continue;
  if (t === 'Analisador de') continue; // h1: tr() troca o título inteiro em EN
  const r = trText(t);
  if (PT.test(r)) fail(`texto estático sem cobertura EN: "${t}" => "${r}"`);
}

/* ---------- 2. Tabelas pareadas: biblioteca, receitas, correções ---------- */
function grab(re, name) {
  const m = html.match(re);
  if (!m) { fail(`trecho não encontrado: ${name}`); return ''; }
  return m[0];
}
const libCtx = {};
vm.createContext(libCtx);
vm.runInContext(
  grab(/const LIBRAW=`[\s\S]*?`;/, 'LIBRAW') +
  grab(/const LIBEN=\{[\s\S]*?\n\};/, 'LIBEN') +
  grab(/const LIBCATEN=\{[^}]*\};/, 'LIBCATEN') +
  grab(/const CODEEN=\{[\s\S]*?\};\nconst CODEENKEYS=[^\n]*\nfunction codeEn[\s\S]*?function codeEnStr\(v\)\{[^\n]*\}/, 'CODEEN/codeEn') +
  grab(/const DL=LIBRAW\.split\('\\n'\)\.map\(l=>\{[^\n]*\}\);/, 'DL') +
  ';globalThis.DL=DL;globalThis.LIBEN=LIBEN;',
  libCtx);
const DL = libCtx.DL || [];
if (DL.length !== 54) fail(`biblioteca deveria ter 54 funções, tem ${DL.length}`);
for (const f of DL) {
  if (!libCtx.LIBEN[f.n]) fail(`função sem descrição/dica EN: ${f.n}`);
  if (PT.test(f.ce)) fail(`categoria EN com português: ${f.n} (${f.ce})`);
  if (PT.test(f.de) || PT.test(f.te)) fail(`descrição/dica EN com português: ${f.n}`);
  if (PT.test(f.se) || PT.test(f.xe)) fail(`sintaxe/exemplo EN com português: ${f.n}: ${f.se} || ${f.xe}`);
  if (f.se.includes(';') || f.xe.includes(';')) fail(`exemplo EN deveria usar vírgula: ${f.n}`);
}

const recCtx = {};
vm.createContext(recCtx);
const sliceBetween = (a, b) => {
  const i = html.indexOf(a), j = html.indexOf(b, i);
  if (i < 0 || j < 0) { fail(`trecho não encontrado: ${a}`); return ''; }
  return html.slice(i, j);
};
vm.runInContext(
  sliceBetween('const RECS=[', 'const RECEN=[') +
  sliceBetween('const RECEN=[', 'const RECENCODE=[') +
  sliceBetween('const RECENCODE=[', 'function buildRec') +
  ';globalThis.RECS=RECS;globalThis.RECEN=RECEN;globalThis.RECENCODE=RECENCODE;',
  recCtx);
const { RECS = [], RECEN = [], RECENCODE = [] } = recCtx;
if (!(RECS.length === RECEN.length && RECS.length === RECENCODE.length))
  fail(`receitas desencontradas: PT=${RECS.length} nomes EN=${RECEN.length} código EN=${RECENCODE.length}`);
RECEN.forEach((n, i) => { if (PT.test(n)) fail(`nome de receita EN com português (#${i}): ${n}`); });
RECENCODE.forEach((c, i) => { if (PT.test(c)) fail(`código de receita EN com português (#${i}): ${c.split('\n')[0]}`); });

/* rgFix (PT) e rgFixEn (EN): mesmas regras, mesma ordem. */
function fixRules(fn) {
  const i = html.indexOf(`function ${fn}(t){`);
  if (i < 0) { fail(`função não encontrada: ${fn}`); return []; }
  const body = html.slice(i, html.indexOf('\n}', i));
  return [...body.matchAll(/\[\/([^/]+)\/,'((?:[^'\\]|\\.)*)'\]/g)]
    .map(m => ({ re: m[1], text: m[2] }));
}
const fixPt = fixRules('rgFix'), fixEn = fixRules('rgFixEn');
if (fixPt.length !== fixEn.length)
  fail(`rgFix/rgFixEn desencontrados: PT=${fixPt.length} EN=${fixEn.length}`);
fixPt.forEach((r, i) => {
  if (fixEn[i] && fixEn[i].re !== r.re)
    fail(`rgFix/rgFixEn regra #${i} divergente: /${r.re}/ vs /${fixEn[i].re}/`);
});
fixEn.forEach(r => { if (PT.test(r.text)) fail(`correção EN com português (/${r.re}/): ${r.text.slice(0, 80)}`); });

/* ---------- 3. Exportações JSON/CSV por idioma ---------- */
for (const needle of [
  "findings:a.map(function(x){return{category:x.categoria,severity:sevEn[x.severidade]",
  "['category','severity','finding','detail','how_to_fix']",
  "'-analysis.json'", "'-findings.csv'",
  '{arquivo:last.name', "['categoria','severidade','achado','detalhe','como_corrigir']",
  'j.achados||j.findings', // comparação aceita os dois esquemas
]) if (!html.includes(needle)) fail(`exportação: trecho esperado ausente: ${needle}`);

/* ---------- 4. Literais dos scripts ---------- */
/* Regiões já validadas acima ou fora da interface. */
const regions = [];
for (const [a, b, why] of [
  ['const LIBRAW=`', 'const DL=', 'biblioteca validada na seção 2'],
  ['const RECS=[', 'function buildRec', 'receitas validadas na seção 2'],
  ['var DICT=', 'function tr(root)', 'o próprio dicionário'],
  ['function rgFix(t){', 'function rgFixEn(t){', 'correções validadas na seção 2'],
  ['async function demo(){', 'function buildNav()', 'dados fictícios do exemplo sintético'],
]) {
  const i = html.indexOf(a), j = html.indexOf(b, i);
  if (i >= 0 && j > i) regions.push([i, j, why]);
}
const inRegion = (pos) => regions.some(([a, b]) => pos >= a && pos < b);

/* Ramos por idioma com objeto/array: EN ? {...} : {...} / EN ? [...] : [...] */
const pairedRanges = [];
{
  const re = /\b(?:LANGEN|ENQ|ENM|EN|en)\s*\?\s*([[{])/g;
  let m;
  while ((m = re.exec(html))) {
    const open = m[1], close = open === '{' ? '}' : ']';
    const scan = (start) => {
      let depth = 0, i = start;
      while (i < html.length) {
        const c = html[i];
        if (c === "'" || c === '"' || c === '`') {
          const q = c; i++;
          while (i < html.length && html[i] !== q) { if (html[i] === '\\') i++; i++; }
        } else if (c === open) depth++;
        else if (c === close) { depth--; if (!depth) return i + 1; }
        i++;
      }
      return i;
    };
    const enEnd = scan(m.index + m[0].length - 1);
    const colon = html.slice(enEnd, enEnd + 8).match(/^\s*:\s*([[{])/);
    if (colon && colon[1] === open) {
      const ptStart = enEnd + colon[0].length - 1;
      pairedRanges.push([ptStart, scan(ptStart)]);
    }
  }
}
const inPaired = (pos) => pairedRanges.some(([a, b]) => pos >= a && pos < b);

/* Ramo PT de ternário por idioma quando a expressão é concatenada:
   EN ? "<b>" + x + " EN" : "<b>" + x + " PT";  (até o fim da expressão) */
const branchRanges = [];
{
  const re = /\b(?:LANGEN|ENQ|ENM|EN|en)\s*\?/g;
  let m;
  while ((m = re.exec(html))) {
    let i = m.index + m[0].length, depth = 0, q = 0, colon = -1;
    while (i < html.length) {
      const c = html[i];
      if (c === "'" || c === '"' || c === '`') {
        const quote = c; i++;
        while (i < html.length && html[i] !== quote) { if (html[i] === '\\') i++; i++; }
      } else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (!depth) break; depth--; }
      else if (!depth && c === '?') q++;
      else if (!depth && c === ':') { if (!q) { colon = i; break; } q--; }
      else if (!depth && c === ';') break;
      i++;
    }
    if (colon < 0) continue;
    i = colon + 1; depth = 0; q = 0;
    while (i < html.length) {
      const c = html[i];
      if (c === "'" || c === '"' || c === '`') {
        const quote = c; i++;
        while (i < html.length && html[i] !== quote) { if (html[i] === '\\') i++; i++; }
      } else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (!depth) break; depth--; }
      else if (!depth && c === '?') q++;
      else if (!depth && c === ':') { if (q) q--; }
      else if (!depth && (c === ';' || c === ',')) break;
      i++;
    }
    branchRanges.push([colon, i]);
  }
}
const inBranch = (pos) => branchRanges.some(([a, b]) => pos >= a && pos < b);

/* Exceções pontuais justificadas (valores internos, não interface). */
const EXCEPTIONS = [
  [/^(modelo|relatório)$/, 'valor interno de origem da medida'],
  [/\[A-Za-z_À-ÿ\]/, 'fonte de regex'],
  [/^(arquivo|achado|categoria|severidade|detalhe|comoCorrigir)$/, 'chave do esquema PT de exportação'],
];

function literals(code, off) {
  const out = [];
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2); i = e < 0 ? code.length : e + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      let j = i + 1, val = '';
      while (j < code.length) {
        const d = code[j];
        if (d === '\\') { val += code[j + 1] || ''; j += 2; continue; }
        if (q === '`' && d === '$' && code[j + 1] === '{') {
          let depth = 1; j += 2;
          while (j < code.length && depth) { if (code[j] === '{') depth++; else if (code[j] === '}') depth--; j++; }
          val += '\u0003'; continue;
        }
        if (d === q) break;
        if (q !== '`' && d === '\n') break;
        val += d; j++;
      }
      out.push({ val, pos: off + i, end: off + j + 1 });
      i = j + 1; continue;
    }
    i++;
  }
  return out;
}

let checked = 0;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const raw = literals(m[1], m.index + '<script>'.length);
  const chained = [];
  for (const lit of raw) {
    const prev = chained[chained.length - 1];
    const gap = prev ? html.slice(prev.end, lit.pos) : '';
    if (prev && /^\s*\+[^;]{0,80}\+\s*$/.test(gap)) {
      prev.val += '\u0003' + lit.val; prev.end = lit.end;
    } else chained.push({ ...lit });
  }
  for (const lit of chained) {
    if (inRegion(lit.pos) || inPaired(lit.pos) || inBranch(lit.pos)) continue;
    /* Template: interpolações viram valores de exemplo (número/nome). */
    const t = lit.val.replace(/\u0003/g, '1').trim();
    if (t.length < 3 || !PT.test(t)) continue;
    checked++;
    if (EXCEPTIONS.some(([re]) => re.test(t))) continue;
    /* Ramo PT de ternário por idioma: ... ? 'EN' : 'PT' (imediato). */
    const before = html.slice(Math.max(0, lit.pos - 400), lit.pos);
    if (/\b(?:LANGEN|ENQ|ENM|EN|en)\s*\?[^;]*:\s*$/.test(before)) continue;
    /* Literais concatenados ('1' + ' página(s)...') são testados com
       contexto de exemplo; tags/atributos HTML não são texto visível. */
    const bare = (x) => x.replace(/<[^>]+>/g, ' ');
    const variants = [t, '1 ' + t, ' ' + t + ' 1', t + ' 1', t + ' ', '1' + t, '; 1 ' + t];
    if (!variants.some(v => !PT.test(bare(trText(v)))))
      fail(`literal sem cobertura EN: "${t.slice(0, 120)}" => "${trText(t).slice(0, 120)}"`);
  }
}

if (failures) {
  console.error(`teste_i18n: ${failures} falha(s) (${checked} literais PT conferidos)`);
  process.exit(1);
}
console.log(`teste_i18n: ok (${checked} literais PT conferidos, ${DL.length} funções, ${RECS.length} receitas, ${fixPt.length} correções pareadas)`);
