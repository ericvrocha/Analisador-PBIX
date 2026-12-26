# Changelog

## Não lançado
- Exportar análise em Markdown (PT/EN).
- DataModel: detecção do formato (ABF sem compressão, XPress9, XPress9 multithread) com contagem de chunks e tamanho descomprimido estimado no aviso; a leitura completa continua exigindo decodificador XPress9 + parser ABF.

## v1.1.0 — 25/12/2026
- Exportar HTML/PDF; comparar duas versões (JSON antes/depois).
- Tradução EN (`?lang=en`) e README.en.md.
- Novas regras: RLS, atualização incremental, cardinalidade, medidas sem pasta.
- Aviso explícito de DataModel comprimido ilegível.
- CLI em Node sem dependências (`cli/analisador.mjs`).
- Repositório achatado (sem pasta aninhada), `prompts/` removido, screenshot no README.

## v1.0.0 — 25/12/2026
- Limpar/recomeçar, copiar resumo, baixar JSON/CSV, filtro por severidade, busca nos achados, tempo/tamanho da análise, aviso de arquivo grande e atalhos de teclado no desktop.
