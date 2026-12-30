# Analisador de PBIX


![Demonstração: arrastar o arquivo e receber a nota argumentada](docs/demo.gif)

**[▶ Testar agora](https://ericvrocha.github.io/Analisador-PBIX/)** — demonstração online, com exemplo de dados sintéticos. O arquivo analisado nunca sai do seu computador: todo o processamento acontece localmente, no navegador. Licença: [MIT](LICENSE). Versão atual: **v1.5.0** (29/12/2026).  [![Testes](https://github.com/ericvrocha/Analisador-PBIX/actions/workflows/testes.yml/badge.svg)](https://github.com/ericvrocha/Analisador-PBIX/actions/workflows/testes.yml)  **Exemplo completo:** abra a [demonstração](https://ericvrocha.github.io/Analisador-PBIX/), clique em “Ver exemplo” (arquivo sintético gerado no navegador, sem dados reais) e veja a [saída em Markdown](exemplo/saida-do-exemplo.md). **Como a nota é calculada:** [regras e pesos da nota 0–100](docs/regras-da-nota.md).

Ferramenta que analisa, no navegador e sem enviar o arquivo a nenhum serviço, relatórios do Power BI (`.pbix`, `.pbit` e projetos PBIP em `.zip`) e aponta problemas de layout, Power Query, modelo de dados, acessibilidade e governança. Produz uma nota de 0 a 100 e uma sugestão de decisão (corrigir antes de publicar, publicar com ressalvas ou apto à revisão final).

A nota e a sugestão são uma triagem de boas práticas. Elas não garantem que os números do relatório estejam corretos.

## Estrutura

- `src/analisador-pbix.html`: a ferramenta, em um único arquivo. Abra no navegador e arraste o arquivo a analisar.
- `src/datamodel-core.js` + `src/xpress9-dec.wasm`: núcleo de leitura do DataModel (fonte do código injetado na página e na CLI por `tools/inline-datamodel.py`; WASM reconstruível com `tools/build-xpress9-wasm.sh`).
- `third-party/xpress9/`: código MIT da Microsoft vendorizado (decodificador; encoder só para gerar vetores de teste).
- `tests/gerar_arquivos_de_teste.py`: gera os arquivos sintéticos de teste (defeitos plantados, bem construídos e casos-limite).
- `tests/executar_testes.py`: envia cada arquivo de teste à ferramenta, em um navegador (Playwright/Chromium), e grava os achados.
- `tests/resultados_rodada2.json` e `tests/resultados_rodada3.json`: resultados registrados nas rodadas de teste.
- `docs/`: documento do projeto aplicado.

## Como executar os testes

Pré-requisitos: Python 3 e Node ≥ 18 (para os testes de DataModel/VertiPaq e para a CLI). O workflow `.github/workflows/testes.yml` roda exatamente estes passos no CI, a cada push.

Testes no navegador (Playwright/Chromium) — os scripts geram e leem `tests/files/`, por isso rodam a partir de `tests/`:

```bash
pip install playwright && playwright install chromium
cd tests
mkdir -p files
python3 gerar_arquivos_de_teste.py
python3 executar_testes.py
```

Leitura do DataModel (vetores sintéticos de ponta a ponta, sem arquivo real):

```bash
python3 tests/gerar_vetores_datamodel.py /tmp/vetores-datamodel
node tests/teste_datamodel.mjs /tmp/vetores-datamodel
python3 tests/gerar_vetores_vertipaq.py /tmp/vetores-vertipaq
node tests/teste_vertipaq.mjs /tmp/vetores-vertipaq
# opcional, contra um .pbix real seu (nada é baixado nem embutido):
node tests/teste_vertipaq_real.mjs caminho/para/arquivo.pbix
```

## Dados

Todos os arquivos de teste são sintéticos, gerados por programa. Não há dados reais nem dados pessoais neste repositório.

## Uso de IA generativa


![Analisador de PBIX](docs/screenshot.png)

## Novidades (29/12/2026) — v1.3.0

- **Correção pronta em cada achado** (PT e EN), com botão para copiar a correção.
- **Colunas e medidas não usadas**: fora de visuais, DAX, relacionamentos e RLS detectáveis, com economia estimada pelos agregados VertiPaq; sem modelo/tamanho, "não detectável neste arquivo".
- **Mapa de relacionamentos detalhado**: bidirecional em vermelho, muitos-para-muitos em laranja, inativo tracejado, tabela de relacionamentos e rolagem no celular.
- **Histórico com evolução por arquivo** (só neste navegador), com limpar histórico.
- **Comparar dois arquivos** .pbix/.pbit direto (antes/depois: nota, achados novos, resolvidos e persistentes), além da comparação por JSON.
- **Lote de arquivos**: selecione vários, análise sequencial, ranking por nota e exportação do resumo em CSV/Markdown.

## Novidades (26/12/2026) — v1.2.0

- **CLI convergente**: a CLI aplica as mesmas regras da página e declara a cobertura da análise (o que foi lido e o que ficou de fora); números formatados na saída. `node cli/analisador.mjs arquivo.pbit --json` ou `--md`.
- **Novas regras DAX** (sugestões): `CALCULATE` com filtro de tabela inteira; iteradores (`SUMX`, `AVERAGEX`, `COUNTX`, `MINX`, `MAXX`) sobre tabela inteira sem filtro aparente; medida referenciando coluna de tabela sem relacionamento. Relacionamento bidirecional e muitos-para-muitos já eram apontados.
- **"Como corrigir" em cada achado**, na página e nas exportações; as exportações também incluem a seção **"Por que esta nota?"**.
- **VertiPaq no mobile**, com aviso quando a lista exibida é truncada.
- Seções novas traduzidas no modo EN (`?lang=en`); workflow de testes do CI corrigido para a estrutura atual, incluindo os testes de DataModel e VertiPaq.

## Novidades (25/12/2026)

- Exportar análise em **HTML**, **PDF** (imprimir) e **Markdown**, além de JSON/CSV.
- **Formato das exportações JSON/CSV da página**: chaves/cabeçalhos e valores de categoria/severidade seguem o idioma selecionado. Em PT, o esquema é o de sempre (`arquivo`, `nota`, `achados[].categoria/severidade/achado/detalhe/comoCorrigir`, severidade `critico`/`aviso`/`sugestao`); em EN (`?lang=en`), vira `file`, `score`, `findings[].category/severity/finding/detail/howToFix`, severidade `critical`/`warning`/`suggestion` (CSV: `category;severity;finding;detail;how_to_fix`). A comparação de versões aceita JSON nos dois esquemas, inclusive misturados. A CLI mantém o esquema em português.
- **Comparar duas versões**: selecione dois JSON exportados (antes/depois) e veja nota, achados novos e resolvidos.
- **English**: abra com `?lang=en` (alternância PT/EN na navegação). [README in English](README.en.md)
- Novas regras: RLS (papéis sem filtro / campos pessoais sem RLS), atualização incremental, cardinalidade (sem declaração, um-para-um, muitos-para-muitos) e medidas sem pasta de exibição.
- **Modelo do `.pbix` lido de verdade**: o `DataModel` comprimido (XPress9 single-thread e multithread, ABF sem compressão e ABF antigo com arquivos internos em Xpress8) é descomprimido no próprio navegador — decodificador XPress9 da Microsoft (MIT) compilado para WebAssembly e embutido na página — e o `metadata.sqlitedb` alimenta as mesmas regras de modelo do `.pbit`/PBIP: tabelas, colunas, medidas DAX, relacionamentos e papéis de RLS. Além dos metadados, são lidos os **tamanhos VertiPaq** (por tabela e coluna, incluindo dicionário, segmentos e índice de hierarquia) e **estatísticas agregadas** das colunas — distintos, nulos, min/max, média e comprimento médio de texto — decodificando dicionários (hash numérico/texto com Huffman, value encoding) e segmentos (RLE + bit-packing, 123-style) no próprio navegador. **Nenhum valor cru de linha é exibido ou exportado**; de texto, só comprimentos. Codificações não suportadas (ex.: segmento de largura fixa, value encoding com magnitude < 1) degradam só aquela coluna, com o motivo indicado, e tetos de segurança limitam valores/dicionários decodificados em modelos grandes. Se a leitura falhar (arquivo corrompido ou acima dos limites de segurança), a ferramenta avisa o formato detectado e o motivo, e o restante da análise segue. Ver [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **CLI** (Node ≥ 18, sem dependências): `node cli/analisador.mjs arquivo.pbit --json` ou `--md`.
- Histórico: [CHANGELOG.md](CHANGELOG.md)

## Agent skill

Prefer an AI agent to run the audit for you? Get the Power BI Report Audit skill: https://skillhq.dev/skills/ericvrocha/power-bi-audit

