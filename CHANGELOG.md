# Changelog

## Não lançado
- "Por que esta nota?": a tela da nota agora argumenta o cálculo — fórmula, penalidades por severidade e por categoria, maiores descontos e por que as barras ficam mais altas que a nota geral.
- **VertiPaq completo (página e CLI)**: tamanhos por tabela/coluna a partir dos arquivos internos do ABF mapeados pelo catálogo de storage; dicionários decodificados (hash numérico, texto com páginas cruas e Huffman single/multiple charset, value encoding) e segmentos `.idf` decodificados (RLE + bit-packing 1–32 bits, 123-style) para estatísticas agregadas por coluna (linhas reconstruídas, distintos, nulos, min/max, média, comprimento médio, bytes/linha, taxa de compressão estimada). Só agregados na interface e nas exportações — nenhum valor cru de linha; de texto, só comprimentos. Novos achados de Desempenho: coluna pesada sem uso (atenção, −6), tabela dominando o tamanho, coluna de altíssima cardinalidade e coluna majoritariamente nula (sugestões, −2 cada; limiares no código). Degradação por coluna com motivo: segmento de largura fixa, value encoding com magnitude < 1 (min/max/média omitidos), tetos de valores/dicionários/texto decodificados. CLI expõe `vertipaq` no JSON e seção no Markdown. Testes: vetor sintético com valores conhecidos (`tests/gerar_vetores_vertipaq.py` + `tests/teste_vertipaq.mjs`) e invariantes contra `.pbix` real opcional (`tests/teste_vertipaq_real.mjs`, sem embutir nem baixar arquivo).
- Exportar análise em Markdown (PT/EN).
- DataModel do `.pbix` lido de verdade (página e CLI): XPress9 single-thread e multithread descomprimido no navegador com o decodificador MIT da Microsoft compilado para WASM embutido (CSP libera só `wasm-unsafe-eval`), parser do contêiner ABF (incl. arquivos internos em Xpress8) e leitor SQLite mínimo do `metadata.sqlitedb`. Tabelas, colunas, medidas DAX, relacionamentos e RLS alimentam as mesmas regras do `.pbit`/PBIP; Falha de leitura degrada para o aviso com formato e motivo. Testes sintéticos de ponta a ponta em `tests/gerar_vetores_datamodel.py` + `tests/teste_datamodel.mjs`.

## v1.1.0 — 25/12/2026
- Exportar HTML/PDF; comparar duas versões (JSON antes/depois).
- Tradução EN (`?lang=en`) e README.en.md.
- Novas regras: RLS, atualização incremental, cardinalidade, medidas sem pasta.
- Aviso explícito de DataModel comprimido ilegível.
- CLI em Node sem dependências (`cli/analisador.mjs`).
- Repositório achatado (sem pasta aninhada), `prompts/` removido, screenshot no README.

## v1.0.0 — 25/12/2026
- Limpar/recomeçar, copiar resumo, baixar JSON/CSV, filtro por severidade, busca nos achados, tempo/tamanho da análise, aviso de arquivo grande e atalhos de teclado no desktop.
