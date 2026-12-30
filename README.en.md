# PBIX Analyzer


![Demo: drag the file in and get the argued score](docs/demo.gif)

**[▶ Try it now](https://ericvrocha.github.io/Analisador-PBIX/?lang=en)** — online demo with synthetic data. The analyzed file never leaves your computer: all processing happens locally in the browser. License: [MIT](LICENSE). Current version: **v1.5.0** (Dec 29, 2026).

A tool that analyzes Power BI reports (`.pbix`, `.pbit`, PBIP projects in `.zip`) in the browser, without uploading the file anywhere, and flags layout, Power Query, data model, accessibility and governance issues. It produces a 0–100 score and a suggested decision (fix before publishing, publish with caveats, or ready for final review).

The score is a best-practice triage. It does not guarantee that the report numbers are correct.

## Features

- **Ready-to-apply fix on every finding** (PT and EN), with a copy-fix button.
- **Unused columns and measures**: outside visuals, DAX, relationships and detectable RLS, with estimated savings from VertiPaq aggregates; no model/size means "not detectable in this file".
- **Detailed relationship map**: bidirectional in red, many-to-many in orange, inactive dashed, relationship table, mobile scrolling.
- **History with per-file trend** (this browser only), with clear-history.
- **Compare two .pbix/.pbit files** directly (before/after: score, new, resolved and persistent findings), besides JSON comparison.
- **Batch analysis**: pick several files, sequential analysis, ranking by score, CSV/Markdown summary export.
- Findings by category and severity, with search and filters; copy summary; download JSON/CSV.
- Export the analysis as **HTML**, **PDF** (print) or **Markdown**, plus JSON/CSV.
- **Page JSON/CSV export format**: keys/headers and category/severity values follow the selected language. In PT the schema is unchanged (`arquivo`, `nota`, `achados[].categoria/severidade/achado/detalhe/comoCorrigir`, severity `critico`/`aviso`/`sugestao`); in EN (`?lang=en`) it becomes `file`, `score`, `findings[].category/severity/finding/detail/howToFix`, severity `critical`/`warning`/`suggestion` (CSV: `category;severity;finding;detail;how_to_fix`). Version comparison accepts JSON in either schema, including mixed pairs. The CLI keeps the Portuguese schema.
- **Compare two versions**: pick two exported JSON files (before/after) to see score change, new and resolved findings.
- Rules for RLS roles, incremental refresh, relationship cardinality and measures without display folders.
- **The `.pbix` model is actually read**: the compressed `DataModel` (single-threaded and multithreaded XPress9, uncompressed ABF, and legacy ABF with Xpress8 inner files) is decompressed in the browser itself — Microsoft's MIT XPress9 decoder compiled to WebAssembly and embedded in the page — and `metadata.sqlitedb` feeds the same model rules as `.pbit`/PBIP: tables, columns, DAX measures, relationships and RLS roles. Beyond metadata, it reads **VertiPaq sizes** (per table and column, including dictionary, segments and hierarchy index) and **aggregate column statistics** — distinct counts, nulls, min/max, averages and average text length — by decoding dictionaries (numeric/text hash with Huffman, value encoding) and segments (RLE + bit-packing, 123-style) in the browser itself. **No raw row values are shown or exported**; for text, only lengths. Unsupported encodings (e.g. fixed-width segments, value encoding with magnitude < 1) degrade only that column, with the reason shown, and safety caps limit decoded values/dictionaries on large models. If reading fails (corrupt file or above the safety limits), the tool reports the detected format and the reason, and the rest of the analysis continues. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **CLI** (Node ≥ 18, no dependencies): `node cli/analisador.mjs file.pbit --json` or `--md`. The CLI applies the same rules as the page, declares the analysis coverage (what was read and what was left out), and prints formatted numbers.
- **New DAX rules** (suggestions): `CALCULATE` filtering a whole table; iterators (`SUMX`, `AVERAGEX`, `COUNTX`, `MINX`, `MAXX`) over a whole table with no apparent filter; a measure referencing a column from a table with no relationship to the measure's table. Bidirectional and many-to-many relationships were already flagged.
- **"How to fix" guidance on every finding**, on the page and in exports; exports also include the **"Why this score?"** section.
- **VertiPaq on mobile**, with a notice when the displayed list is truncated. The new sections are translated in EN mode (`?lang=en`).

## Structure

- `src/analisador-pbix.html`: the tool, in a single file.
- `cli/analisador.mjs`: command-line version.
- `tests/`: synthetic test file generators and runner.
- `docs/`: scoring rules and project document.

## Running the tests

Requires Python 3 and Node ≥ 18. The `.github/workflows/testes.yml` workflow runs these same steps in CI on every push.

```bash
# DataModel and VertiPaq synthetic vectors
python3 tests/gerar_vetores_datamodel.py /tmp/vetores-datamodel
node tests/teste_datamodel.mjs /tmp/vetores-datamodel
python3 tests/gerar_vetores_vertipaq.py /tmp/vetores-vertipaq
node tests/teste_vertipaq.mjs /tmp/vetores-vertipaq

# Browser tests (Playwright/Chromium), run from tests/
pip install playwright && playwright install chromium
cd tests
mkdir -p files
python3 gerar_arquivos_de_teste.py
python3 executar_testes.py
```

## Data

All test files are synthetic and program-generated. There is no real or personal data in this repository.
