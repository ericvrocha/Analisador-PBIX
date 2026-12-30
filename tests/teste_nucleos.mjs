// Garante que página e CLI usam exatamente os núcleos-fonte:
// src/datamodel-core.js (com WASM injetado) e src/regras-core.js,
// entre os marcadores /* == nome:inicio/fim == */.
// A duplicação é cópia injetada por tools/inline-datamodel.py para manter
// página e CLI em arquivo único; este teste impede divergência silenciosa.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const ler = (f) => readFileSync(join(raiz, f), "utf8");
const erros = [];

const wasmB64 = readFileSync(join(raiz, "src/xpress9-dec.wasm")).toString("base64");
const fontes = {
  "datamodel-core": ler("src/datamodel-core.js").replace("__X9_B64__", wasmB64).trim(),
  "regras-core": ler("src/regras-core.js").trim(),
};

for (const alvo of ["src/analisador-pbix.html", "cli/analisador.mjs"]) {
  const texto = ler(alvo);
  for (const [nome, fonte] of Object.entries(fontes)) {
    const m = texto.match(new RegExp(`/\\* == ${nome}:inicio == \\*/([\\s\\S]*?)/\\* == ${nome}:fim == \\*/`));
    if (!m) { erros.push(`${alvo}: marcadores de ${nome} ausentes`); continue; }
    if (m[1].trim() !== fonte) {
      erros.push(`${alvo}: bloco ${nome} diverge da fonte — rode tools/inline-datamodel.py`);
    }
  }
}

if (erros.length) {
  console.error(`teste_nucleos: ${erros.length} problema(s)`);
  for (const e of erros) console.error(" - " + e);
  process.exit(1);
}
console.log("teste_nucleos: ok (página e CLI idênticos às fontes datamodel/regras)");
