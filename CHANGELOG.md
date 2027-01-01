# Changelog

## v1.5.1 — 01/01/2027
- Categoria "Governança" renomeada para "Organização do arquivo" (EN: "File organization") em toda a ferramenta: página (barras por categoria, filtros, exportações e dicionário EN), núcleo de regras, CLI, READMEs, documentação das regras, saída do exemplo e resultados de teste registrados. Só o nome muda — as verificações, severidades, pesos e a fórmula são os mesmos, e a nota do exemplo sintético segue 20/100 com 15 achados (a categoria renomeada continua com 65, 22 de penalidades). Nenhuma chave salva no navegador guardava o nome da categoria (configurações guardam só limites e pesos; históricos, só nome do arquivo, nota e contagem de achados), então não há migração nem perda de histórico.

## v1.5.0 — 29/12/2026
- Princípios de design aplicados ao conteúdo (hierarquia, grade de 8 e escala enxuta de fontes), sem tocar no topo/menu replicados do portfólio: a nota vira o elemento dominante do resultado (anel 112→160px, número 30→64px, com respiro ao redor), veredito e barras por categoria em segundo plano e contadores depois; na tela inicial, título (26→32px) e ação principal (botão do exemplo maior) dominam. Escala de fontes do conteúdo reduzida de 21 tamanhos distintos para 5 degraus (64 nota, 32 título, 20 subtítulo/contador, 16 corpo/apoio, 12 legenda), com o A−/A+ seguindo sobre a escala. Espaçamentos do conteúdo normalizados na grade de 8 (4 como meio passo): paddings, margens e gaps fora da grade arredondados com critério, mantendo os 44/48px de toque do topo. Só CSS; sem mudança de regras, textos, funcionalidade ou nota do exemplo (20/100, 15 achados).

## v1.4.2 — 29/12/2026
- Correção do transbordo residual do topo no desktop (1920px): com o Menu oculto acima de 1280px (v1.4.1), quem esticava era o botão de tema (~1250px), empurrando A−/A+, compartilhar e GitHub pra fora, com rolagem horizontal. Causa raiz: regras genéricas legadas da antiga barra lateral (`#nav button{width:100%;display:flex;...}` e variantes de flex/padding/margin em várias larguras) venciam por especificidade as regras dos controles novos (tema/compartilhar 44×44, PT|EN, A−/A+, Menu). Em vez de exceção por botão, as regras genéricas foram removidas/neutralizadas na raiz — inclusive as que escondiam A−/A+ e compartilhar no celular, escondiam o Menu entre 761–1280px e quebravam o flex das duas linhas do celular. Agora cada controle do topo fica no tamanho natural do portfólio, sem rolagem horizontal no desktop e com o celular em duas linhas como na v1.4.0. Só CSS; sem mudança de regras ou nota do exemplo (20/100, 15 achados).

## v1.4.1 — 29/12/2026
- Correção do transbordo do topo no desktop: uma regra legada (`#nav button{display:flex;width:100%}`) vencia o `.menu-btn{display:none}` por especificidade, então o botão Menu aparecia muito largo acima de 1280px e empurrava PT|EN, tema, A−/A+, compartilhar e GitHub pra fora da tela, com rolagem horizontal. Agora acima do breakpoint o Menu fica oculto (como no portfólio) e os itens em linha cabem sem rolagem horizontal (respiros do topo levemente menores a partir de 1281px); abaixo de 1280px o menu em lista vertical e o celular em duas linhas seguem como na v1.4.0. Só CSS; sem mudança de regras ou nota do exemplo (20/100, 15 achados).

## v1.4.0 — 29/12/2026
- Topo e menu replicados do portfólio (layout e comportamento), substituindo a barra lateral: barra superior fixa translúcida (94% + blur) de 62px no desktop com marca, itens em linha, PT|EN segmentado, tema só ícone (sol/lua), A−/A+ e compartilhar, e botão amarelo do GitHub (equivalente ao LinkedIn do portfólio); até 1280px os itens vão para o botão Menu e abrem em lista vertical à esquerda com divisórias sobre o fundo translúcido, como no portfólio; no celular (≤640px) o topo quebra em duas linhas na mesma ordem do portfólio (marca + GitHub + PT|EN + tema / A−/A+ + compartilhar + Menu, controles de 48px). A−/A+ ajusta a fonte do conteúdo (100%/112%/125%, com aviso e persistência), compartilhar usa Web Share no toque e copia o link nos demais casos. Menu fecha ao clicar num item, com Esc (foco volta ao Menu) e clique fora; tema, idioma, fonte e compartilhar não fecham. As seções do resultado (antes na barra lateral) viram faixa horizontal rolável abaixo do topo, com o destaque da seção visível mantido. Sem mudança de regras, traduções ou nota do exemplo (20/100, 15 achados).

## v1.3.8 — 29/12/2026
- Quatro ajustes no menu do celular (comparação clique a clique com o portfólio): o botão vira "✕ Fechar" ao abrir ("✕ Close" em EN, aria-expanded acompanhando) e volta a "☰ Menu" ao fechar; abertura/fechamento com animação curta de altura e fade dos itens, desligada para quem prefere movimento reduzido (prefers-reduced-motion); fechar com Esc (devolvendo o foco ao botão Menu) e com clique fora do menu; clicar no botão Tema não fecha mais o menu. De quebra, "Enviar arquivo" do menu agora abre o seletor de arquivo direto (antes só rolava ao topo). PT|EN sempre visível, grade de duas colunas, topo translúcido e scrollspy mantidos; sem mudança de regras ou nota do exemplo.

## v1.3.7 — 29/12/2026
- Quatro alinhamentos visuais ao portfólio, só CSS: textos de apoio no nível intermediário de texto secundário do portfólio (#bcc6d2 no escuro, #3d4a5a no claro; legendas e metadados seguem no tom apagado); bloco de código no padrão do portfólio (raio 10px, padding 15px 17px, borda e cor de texto própria); botões PT|EN com 44px de altura de toque (larguras fixas mantidas, layout estável na troca de idioma; links do topo e botão Tema acompanham os 44px para o menu seguir alinhado); topo translúcido no celular/tablet (fundo 94% opaco com blur, como o portfólio). Sem mudança de funcionalidade, regras, textos ou nota do exemplo.

## v1.3.6 — 29/12/2026
- Correção do rótulo do botão de tema em inglês: aparecia misturado ("Theme claro"/"Theme escuro"), porque o dicionário traduzia só "Tema" e o clique recolocava o texto em português. Agora o botão monta o rótulo no idioma da página ("Tema claro"/"Tema escuro" em PT, "Light theme"/"Dark theme" em EN), com aria-label/title no padrão do portfólio ("Mudar para modo claro/escuro" / "Switch to light/dark mode"). Na mesma varredura: "Documentação" e "Navegação" ganharam tradução e a tradução passa a cobrir aria-label/title. Largura fixa do botão mantida; sem mudança de regras ou nota do exemplo.

## v1.3.5 — 29/12/2026
- Layout estável ao trocar PT/EN: seletor de idioma e botão Tema com largura fixa (o texto muda de tamanho entre idiomas e deslocava o topo/menu), barra de rolagem com espaço reservado e posição da página + estado do menu preservados na troca de idioma. Sem mudança de regras, textos, traduções ou nota do exemplo.

## v1.3.4 — 29/12/2026
- Correção no celular: o seletor PT|EN não aparecia com o menu fechado, porque a regra mobile que esconde os botões do menu também atingia os botões de idioma. Agora PT|EN fica sempre visível e tocável no topo, ao lado do Tema, como no portfólio. Só CSS; sem mudança de funcionalidade, regras ou nota do exemplo.

## v1.3.3 — 29/12/2026
- Seletor de idioma igual ao do portfólio: controle segmentado PT|EN no menu (antes do botão Tema), com estado ativo (aria-pressed) e troca via ?lang=pt/en preservando os demais parâmetros. Antes era um link único "EN"/"PT" sem estado. Sem mudança de regras, traduções ou nota do exemplo.

## v1.3.2 — 29/12/2026
- Menu alinhado: marca em linha própria, links/Tema/idioma na mesma altura e no mesmo eixo dos botões, respiro uniforme entre os itens da barra lateral e, no celular, menu aberto em duas colunas com botões centralizados. Só CSS do cabeçalho; sem mudança de funcionalidade, regras ou nota do exemplo.

## v1.3.1 — 29/12/2026
- Visual alinhado ao portfólio: mesma paleta (fundo, painéis, amarelo #e8bd2a com hover), botões no mesmo padrão (raio 9px, altura mínima 47px, primário amarelo e secundário fantasma), tipografia, sombras e tema escuro como padrão (claro quando o sistema prefere claro; escolha salva no navegador vence). Sem mudança de funcionalidade, regras ou nota do exemplo.

## v1.3.0 — 29/12/2026
- Correção pronta em cada achado em PT e EN, com botão "Copiar correção".
- Seção de colunas e medidas não usadas (visuais/DAX/relacionamentos/RLS), economia estimada via agregados VertiPaq e "não detectável neste arquivo" quando falta modelo ou tamanho.
- Mapa de relacionamentos detalhado: bidirecional vermelho, muitos-para-muitos laranja, inativo tracejado, tabela de relacionamentos, rolagem no celular.
- Histórico local com evolução da nota por arquivo e limpar histórico.
- Comparar dois arquivos .pbix/.pbit direto (nota, novos, resolvidos, persistentes).
- Lote de arquivos sequencial com ranking por nota e exportação CSV/Markdown do resumo.

## v1.2.0 — 26/12/2026
- **CLI convergente com a página**: a CLI aplica as mesmas regras da página e declara a cobertura da análise (o que foi lido e o que ficou de fora), para a nota da CLI ser comparável à da página só quando a cobertura é a mesma. Números da CLI saem formatados.
- **Novas regras DAX/relacionamentos** (sugestões, −2 cada): `CALCULATE` com filtro de tabela inteira; iteradores (`SUMX`, `AVERAGEX`, `COUNTX`, `MINX`, `MAXX`) sobre tabela inteira sem filtro aparente (heurística conservadora); medida referenciando coluna de tabela sem relacionamento com a tabela da medida (só quando isso é afirmável a partir do modelo lido). As regras de relacionamento bidirecional e muitos-para-muitos (atenção, −6) já existiam e seguem como estavam.
- **"Como corrigir" em cada achado**: cada achado passa a trazer a orientação de correção, na página e nas exportações.
- **Exportações completas**: as exportações passam a incluir a seção "Por que esta nota?" e o "como corrigir" de cada achado.
- **VertiPaq no mobile e aviso de truncamento**: a seção VertiPaq se adapta a telas estreitas e avisa quando a lista exibida foi truncada.
- **EN das seções novas**: as seções novas também estão traduzidas no modo `?lang=en`.
- **Workflow de testes corrigido**: `.github/workflows/testes.yml` aponta para a estrutura atual do repositório (sem a pasta aninhada antiga), configura Node, gera os vetores sintéticos e roda `tests/teste_datamodel.mjs` e `tests/teste_vertipaq.mjs`, além dos testes Playwright a partir de `tests/`.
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
