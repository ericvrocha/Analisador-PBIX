# Analisador de PBIX

**[▶ Testar agora](https://ericvrocha.github.io/Analisador-PBIX/)** — demonstração online, com exemplo de dados sintéticos. O arquivo analisado nunca sai do seu computador: todo o processamento acontece localmente, no navegador. Licença: [MIT](LICENSE).  [![Testes](https://github.com/ericvrocha/Analisador-PBIX/actions/workflows/testes.yml/badge.svg)](https://github.com/ericvrocha/Analisador-PBIX/actions/workflows/testes.yml)  **Exemplo completo:** abra a [demonstração](https://ericvrocha.github.io/Analisador-PBIX/), clique em “Ver exemplo” (arquivo sintético gerado no navegador, sem dados reais) e veja a [saída em Markdown](exemplo/saida-do-exemplo.md). **Como a nota é calculada:** [regras e pesos da nota 0–100](docs/regras-da-nota.md).

Ferramenta que analisa, no navegador e sem enviar o arquivo a nenhum serviço, relatórios do Power BI (`.pbix`, `.pbit` e projetos PBIP em `.zip`) e aponta problemas de layout, Power Query, modelo de dados, acessibilidade e governança. Produz uma nota de 0 a 100 e uma sugestão de decisão (corrigir antes de publicar, publicar com ressalvas ou apto à revisão final).

A nota e a sugestão são uma triagem de boas práticas. Elas não garantem que os números do relatório estejam corretos.

## Estrutura

- `src/analisador-pbix.html`: a ferramenta, em um único arquivo. Abra no navegador e arraste o arquivo a analisar.
- `tests/gerar_arquivos_de_teste.py`: gera os arquivos sintéticos de teste (defeitos plantados, bem construídos e casos-limite).
- `tests/executar_testes.py`: envia cada arquivo de teste à ferramenta, em um navegador (Playwright/Chromium), e grava os achados.
- `tests/resultados_rodada2.json` e `tests/resultados_rodada3.json`: resultados registrados nas rodadas de teste.
- `docs/`: documento do projeto aplicado.

## Como executar os testes

```bash
pip install playwright && playwright install chromium
cd tests
mkdir -p files
python3 gerar_arquivos_de_teste.py
python3 executar_testes.py
```

## Dados

Todos os arquivos de teste são sintéticos, gerados por programa. Não há dados reais nem dados pessoais neste repositório.

## Uso de IA generativa


![Analisador de PBIX](docs/screenshot.png)

## Novidades (25/12/2026)

- Exportar análise em **HTML**, **PDF** (imprimir) e **Markdown**, além de JSON/CSV.
- **Comparar duas versões**: selecione dois JSON exportados (antes/depois) e veja nota, achados novos e resolvidos.
- **English**: abra com `?lang=en` (alternância PT/EN na navegação). [README in English](README.en.md)
- Novas regras: RLS (papéis sem filtro / campos pessoais sem RLS), atualização incremental, cardinalidade (sem declaração, um-para-um, muitos-para-muitos) e medidas sem pasta de exibição.
- `DataModel` de `.pbix`: a ferramenta detecta o formato (ABF sem compressão, XPress9 ou XPress9 multithread) e, no XPress9, conta os chunks e estima o tamanho descomprimido. A leitura completa (DAX, relacionamentos, RLS) continua fora do navegador — exige decodificador XPress9 e parser do contêiner ABF; use `.pbit`/PBIP ou Tabular Editor/BPA para essa parte.
- **CLI** (Node ≥ 18, sem dependências): `node cli/analisador.mjs arquivo.pbit --json` ou `--md`.
- Histórico: [CHANGELOG.md](CHANGELOG.md)
