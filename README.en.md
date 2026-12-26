# PBIX Analyzer

**[▶ Try it now](https://ericvrocha.github.io/Analisador-PBIX/?lang=en)** — online demo with synthetic data. The analyzed file never leaves your computer: all processing happens locally in the browser. License: [MIT](LICENSE).

A tool that analyzes Power BI reports (`.pbix`, `.pbit`, PBIP projects in `.zip`) in the browser, without uploading the file anywhere, and flags layout, Power Query, data model, accessibility and governance issues. It produces a 0–100 score and a suggested decision (fix before publishing, publish with caveats, or ready for final review).

The score is a best-practice triage. It does not guarantee that the report numbers are correct.

## Features

- Findings by category and severity, with search and filters; copy summary; download JSON/CSV.
- Export the analysis as **HTML**, **PDF** (print) or **Markdown**, plus JSON/CSV.
- **Compare two versions**: pick two exported JSON files (before/after) to see score change, new and resolved findings.
- Rules for RLS roles, incremental refresh, relationship cardinality and measures without display folders.
- **The `.pbix` model is actually read**: the compressed `DataModel` (single-threaded and multithreaded XPress9, uncompressed ABF, and legacy ABF with Xpress8 inner files) is decompressed in the browser itself — Microsoft's MIT XPress9 decoder compiled to WebAssembly and embedded in the page — and `metadata.sqlitedb` feeds the same model rules as `.pbit`/PBIP: tables, columns, DAX measures, relationships and RLS roles. Beyond metadata, it reads **VertiPaq sizes** (per table and column, including dictionary, segments and hierarchy index) and **aggregate column statistics** — distinct counts, nulls, min/max, averages and average text length — by decoding dictionaries (numeric/text hash with Huffman, value encoding) and segments (RLE + bit-packing, 123-style) in the browser itself. **No raw row values are shown or exported**; for text, only lengths. Unsupported encodings (e.g. fixed-width segments, value encoding with magnitude < 1) degrade only that column, with the reason shown, and safety caps limit decoded values/dictionaries on large models. If reading fails (corrupt file or above the safety limits), the tool reports the detected format and the reason, and the rest of the analysis continues. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **CLI** (Node ≥ 18, no dependencies): `node cli/analisador.mjs file.pbit --json` or `--md`.

## Structure

- `src/analisador-pbix.html`: the tool, in a single file.
- `cli/analisador.mjs`: command-line version.
- `tests/`: synthetic test file generators and runner.
- `docs/`: scoring rules and project document.

## Data

All test files are synthetic and program-generated. There is no real or personal data in this repository.
