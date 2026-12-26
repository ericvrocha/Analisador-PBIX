# Changelog

## Não lançado
- Exportar análise em Markdown (PT/EN).
- DataModel do `.pbix` lido de verdade (página e CLI): XPress9 single-thread e multithread descomprimido no navegador com o decodificador MIT da Microsoft compilado para WASM embutido (CSP libera só `wasm-unsafe-eval`), parser do contêiner ABF (incl. arquivos internos em Xpress8) e leitor SQLite mínimo do `metadata.sqlitedb`. Tabelas, colunas, medidas DAX, relacionamentos e RLS alimentam as mesmas regras do `.pbit`/PBIP; valores das tabelas continuam fora. Falha de leitura degrada para o aviso com formato e motivo. Testes sintéticos de ponta a ponta em `tests/gerar_vetores_datamodel.py` + `tests/teste_datamodel.mjs`.

## v1.1.0 — 25/12/2026
- Exportar HTML/PDF; comparar duas versões (JSON antes/depois).
- Tradução EN (`?lang=en`) e README.en.md.
- Novas regras: RLS, atualização incremental, cardinalidade, medidas sem pasta.
- Aviso explícito de DataModel comprimido ilegível.
- CLI em Node sem dependências (`cli/analisador.mjs`).
- Repositório achatado (sem pasta aninhada), `prompts/` removido, screenshot no README.

## v1.0.0 — 25/12/2026
- Limpar/recomeçar, copiar resumo, baixar JSON/CSV, filtro por severidade, busca nos achados, tempo/tamanho da análise, aviso de arquivo grande e atalhos de teclado no desktop.
