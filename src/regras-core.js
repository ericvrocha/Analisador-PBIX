/* ---------- núcleo de regras compartilhado (página + CLI) ----------
   Fonte: src/regras-core.js, injetado nos dois por tools/inline-datamodel.py
   entre os marcadores regras-core. Mesmas regras, mesmos pesos e mesma
   fórmula nos dois lados: a nota da CLI converge com a da página quando a
   cobertura de leitura é a mesma (a CLI declara o que não leu).
   Privacidade: só metadados e agregados; nenhum valor cru de linha. */
const RG_CATS=['Design do relatório','Desempenho','Power Query','Acessibilidade','Organização do arquivo'];
const RG_DEC=new Set(['textbox','image','shape','basicShape','actionButton','group','pageNavigator','bookmarkNavigator']);
const rgA=x=>Array.isArray(x)?x:[];
const rgO=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const rgS=(x,max=200)=>(typeof x==='string'||typeof x==='number')?String(x).slice(0,max):'';
const rgN=(x,d=0)=>{const n=typeof x==='number'?x:(typeof x==='string'&&x.trim()!==''?Number(x):NaN);return Number.isFinite(n)?Math.max(-1e6,Math.min(1e6,n)):d};
const rgDim=(x,d)=>{const n=rgN(x,d);return n>=1&&n<=20000?n:d};
const rgFmt=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':n>1048576?(n/1048576).toFixed(1)+' MB':Math.round(n/1024)+' KB';
const rgList=a=>a.slice(0,5).join(', ')+(a.length>5?` e mais ${a.length-5}`:'');
const rgKind=t=>/slicer/i.test(t)?'slicer':/^(card|multiRowCard|kpi|gauge|cardVisual)$/.test(t)?'card':/tableEx|pivotTable/.test(t)?'tbl':/map/i.test(t)?'map':RG_DEC.has(t)?'dec':'chart';
const rgPj=s=>{try{return rgO(typeof s==='string'?JSON.parse(s):s)}catch(e){return{}}};

/* "Como corrigir": passo curto e concreto por tipo de achado. */
function rgFix(t){
  const regras=[
    [/Arquivo grande/,'No Power BI Desktop: Exibir > Analisador de desempenho e Modelagem > Gerenciar relações; remova colunas/tabelas não usadas (clique direito no campo > Excluir), separe data e hora e avalie agregações ou atualização incremental.'],
    [/Layout muito pesado/,'Divida em páginas menores (clique direito na aba da página > Duplicar e apague metade dos visuais em cada uma) ou em relatórios separados sobre o mesmo modelo semântico.'],
    [/Conexão ativa/,'Publique o modelo semântico no serviço, certifique-o (Configurações do modelo > Endosso) e crie medidas no relatório só quando forem específicas dele.'],
    [/imagem\(ns\) grande/,'Redimensione/comprima a imagem fora do Power BI (largura do visual em pixels) e reinsira em Inserir > Imagem; ou hospede e use URL em vez de embutir.'],
    [/tema personalizado/,'Exibir > Temas > Procurar temas e importe um JSON da marca; depois Formatar visual > Redefinir para o padrão nos visuais formatados à mão.'],
    [/indicadores \(bookmarks\)/,'Exibir > Indicadores: apague os sem uso e troque grupos de mostrar/ocultar por parâmetros de campo (Modelagem > Novo parâmetro > Campos).'],
    [/medida\(s\) criada\(s\) no nível do relatório/,'Recrie a medida no modelo (Modelagem > Nova medida, com a tabela certa selecionada), troque o uso nos visuais e exclua a do relatório.'],
    [/limites de segurança/,'Reduza páginas/visuais ou analise o arquivo em partes; confira no Power BI Desktop se há páginas ou visuais gigantes que podem ser divididos.'],
    [/visuais sobrepostos/,'Selecione os dois visuais (Ctrl+clique), Formato > Alinhar > Distribuir; confira a ordem em Exibir > Painel de seleção.'],
    [/fora da área da tela/,'Selecione o visual e, em Formatar visual > Geral > Propriedades, ajuste Posição horizontal/vertical e Tamanho para dentro da página (Formatar página > Informações da página).'],
    [/Tabela com \d+ colunas/,'No visual, remova campos do poço Colunas até ficar com 5 a 7; leve o restante para página de detalhamento (clique direito na página > Detalhamento) ou dica de ferramenta.'],
    [/mais de 20 visuais|13 a 20 visuais/,'Mova detalhes para páginas de drillthrough e agrupe métricas em um cartão de várias linhas; deixe na página só o que responde à pergunta principal.'],
    [/segmentações/,'Mova filtros para o painel Filtros (Exibir > Filtros) ou sincronize segmentações entre páginas em Exibir > Sincronizar segmentações.'],
    [/tabelas\/matrizes na mesma página/,'Separe cada tabela/matriz grande em sua página ou aplique filtro Top N no painel Filtros para limitar as linhas retornadas.'],
    [/^\d+ páginas/,'Agrupe páginas por assunto com um navegador de páginas (Inserir > Botões > Navegador de páginas) ou divida em relatórios menores.'],
    [/nome padrão/,'Clique direito na aba da página > Renomear e use a pergunta que a página responde (ex.: "Vendas por região").'],
    [/sem campos/,'Selecione o visual vazio e Delete; se era intencional, arraste os campos para os poços em Visualizações.'],
    [/agregações implícitas/,'Modelagem > Nova medida para cada métrica (ex.: Total = SUM(Tabela[Valor])), arraste a medida para o visual e remova a coluna somada implicitamente.'],
    [/visual\(is\) personalizado/,'Teste o visual no serviço e em exportações; havendo equivalente nativo, substitua pelo visual padrão da galeria Visualizações.'],
    [/texto alternativo/,'Selecione o visual > Formatar visual > Geral > Texto alternativo e descreva a conclusão do gráfico em uma frase.'],
    [/Layout do relatório não encontrado/,'Abra o arquivo no Power BI Desktop e salve como .pbix/.pbit; se for só modelo, analise um relatório ligado a ele ou use o Tabular Editor.'],
    [/hierarquia automática de data/,'Arquivo > Opções e configurações > Opções > Carregamento de dados: desmarque "Data/hora automática"; crie uma tabela Calendário e marque-a em Ferramentas de tabela > Marcar como tabela de datas.'],
    [/tamanhos diferentes/,'Formatar página > Informações da página > Tipo: padronize (ex.: 16:9, 1280×720) em todas as páginas.'],
    [/filtro\(s\) oculto/,'No painel Filtros, clique no olho para mostrar o filtro ao leitor ou documente a restrição num cartão de texto da página.'],
    [/DataModel não lido|Modelo do DataModel/,'Salve uma cópia como .pbit (Arquivo > Exportar > Modelo do Power BI) e analise o .pbit, ou abra o modelo no Tabular Editor/BPA.'],
    [/papel\(is\) de RLS sem permissão/,'Modelagem > Gerenciar papéis: selecione o papel, marque a tabela e escreva o filtro DAX (ex.: [Região] = USERPRINCIPALNAME()); teste em Modelagem > Exibir como.'],
    [/papel\(is\) de RLS no modelo/,'Modelagem > Exibir como: teste cada papel com um usuário de exemplo e confira os membros no serviço (segurança do modelo semântico).'],
    [/Campos pessoais sem RLS/,'Modelagem > Gerenciar papéis e crie papéis com filtro por usuário/grupo; para esconder colunas, use OLS no Tabular Editor.'],
    [/atualização incremental/,'Clique direito na tabela > Atualização incremental: defina arquivamento/atualização e crie os parâmetros RangeStart/RangeEnd (data/hora) filtrando a coluna de data no Power Query.'],
    [/cardinalidade explícita/,'Modelagem > Gerenciar relações > Editar: confirme a cardinalidade (um/muitos) e a direção do filtro de cada relacionamento.'],
    [/um-para-um/,'Avalie mesclar as tabelas no Power Query (Página Inicial > Mesclar consultas) ou documente por que ficam separadas.'],
    [/bidirecional/,'Modelagem > Gerenciar relações > Editar: direção do filtro = Única; onde precisar do sentido inverso, use CROSSFILTER(TabelaA[Chave]; TabelaB[Chave]; Both) só na medida.'],
    [/muitos-para-muitos/,'Crie uma tabela dimensão com chaves únicas (Power Query: remover duplicatas) e ligue as duas tabelas a ela em um-para-muitos.'],
    [/sem relacionamento/,'Modelagem > Gerenciar relações > Novo: ligue a tabela pela chave; se for parâmetro/medidas, documente e oculte da exibição de relatório se for o caso.'],
    [/tabela de datas marcada/,'Selecione a tabela Calendário > Ferramentas de tabela > Marcar como tabela de datas e escolha a coluna de data.'],
    [/automática\(s\) de data\/hora/,'Arquivo > Opções > Carregamento de dados: desmarque "Data/hora automática" e use uma única tabela Calendário relacionada às fatos.'],
    [/coluna\(s\) não usadas/,'Confira filtros/RLS/outros relatórios e, confirmando o desuso, exclua a coluna (clique direito no campo > Excluir) ou oculte-a (Ocultar na exibição de relatório).'],
    [/domina o tamanho|altíssima cardinalidade|majoritariamente nula|pesada\(s\) sem uso/,'Na tabela indicada: exclua colunas sem uso, separe data de hora, troque textos repetidos por códigos com dimensão e filtre linhas históricas no Power Query.'],
    [/identificador somáveis/,'Selecione a coluna > Ferramentas de coluna > Resumo: Não resumir.'],
    [/IF aninhado/,'Reescreva com SWITCH(TRUE(); condição1; valor1; condição2; valor2; padrão) na barra de fórmulas da medida.'],
    [/FILTER\(ALL\(\)\)/,'Troque FILTER(ALL(Tabela); ...) por REMOVEFILTERS(Tabela) ou KEEPFILTERS dentro do CALCULATE.'],
    [/SUMX\(FILTER\(\)\)/,'Troque SUMX(FILTER(Tabela; condição); Tabela[Valor]) por CALCULATE(SUM(Tabela[Valor]); condição) quando a condição for filtro simples.'],
    [/CALCULATE com filtro de tabela inteira/,'Substitua o argumento Tabela por filtro de coluna (Tabela[Coluna] = valor), REMOVEFILTERS(Tabela) para limpar filtros ou FILTER com condição explícita.'],
    [/Iterador sobre tabela inteira/,'Troque SUMX(Tabela; Tabela[Coluna]) por SUM(Tabela[Coluna]) (idem AVERAGE/COUNT/MIN/MAX) ou restrinja a tabela com FILTER/VALUES antes de iterar.'],
    [/sem relacionamento com a tabela da medida/,'Crie o relacionamento em Modelagem > Gerenciar relações, mova a medida para a tabela certa ou use TREATAS/USERELATIONSHIP de forma explícita e documentada.'],
    [/longas sem VAR/,'Quebre a expressão em VARs nomeadas (VAR vBase = ... RETURN ...) na barra de fórmulas; reutilize em vez de repetir subexpressões.'],
    [/expressão duplicada/,'Mantenha uma medida base e faça as outras referenciarem [Medida Base]; exclua as cópias após trocar os usos.'],
    [/nome\(s\) de medida duplicado/,'Renomeie uma das medidas (clique direito > Renomear) e ajuste as referências [Nome] que apontavam para ela.'],
    [/dado pessoal/,'Remova/mascare o campo no Power Query (substituir valores), restrinja com RLS/OLS e confira a base legal (LGPD) antes de publicar.'],
    [/sem pasta de exibição/,'Selecione as medidas (Ctrl+clique) > Propriedades > Pasta de exibição: informe a pasta (use \\ para subpastas).'],
    [/sem descrição/,'Selecione a medida > Propriedades > Descrição: escreva o que ela calcula e a regra de negócio em uma frase.'],
    [/Divisão com/,'Troque [A] / [B] por DIVIDE([A]; [B]) (ou DIVIDE([A]; [B]; 0) se zero for o retorno desejado).'],
    [/medida\(s\) sem uso/,'Confira outros relatórios/Analisar no Excel; sem uso, exclua a medida (clique direito > Excluir do modelo).'],
    [/contraste/,'Exibir > Temas > Personalizar tema atual: ajuste cores de dados/texto até contraste ≥ 4,5:1 (texto) e ≥ 3:1 (elementos gráficos) sobre o fundo.'],
    [/SQL montado por concatenação/,'No Power Query, use Value.NativeQuery(fonte, "select ... where x = @p", [p = valor], [EnableFolding = true]) em vez de concatenar texto.'],
    [/Datas fixas no código M/,'Troque #date(2024,1,1) por parâmetro (Página Inicial > Gerenciar parâmetros) ou Date.From(DateTime.LocalNow()).'],
    [/Table\.Sort/,'Remova a etapa de classificação no Power Query e ordene no visual (clique no cabeçalho ou ... > Classificar por).'],
    [/^\d+ consultas/,'Organize consultas em grupos (clique direito > Mover para grupo: staging, dimensões, fatos) e desmarque "Habilitar carregamento" nas intermediárias.'],
    [/mais de 25 etapas|etapas/,'Consolide etapas repetidas (tipos aplicados uma vez ao fim) e quebre em consulta de staging referenciada (clique direito > Referência).'],
    [/Caminhos de arquivo fixos/,'Troque o caminho por parâmetro (Gerenciar parâmetros) ou mova a fonte para SharePoint/OneDrive e reconecte pelo conector correspondente.'],
    [/credenciais escritas/,'Apague o segredo do código M, rotacione a credencial exposta e use o gerenciamento de credenciais da fonte (Arquivo > Opções > Configurações da fonte de dados).'],
    [/Table\.Buffer/,'Remova Table.Buffer/List.Buffer e confira se o query folding volta (clique direito na etapa > Exibir consulta nativa).'],
    [/SQL nativas|SELECT \*/,'Liste só as colunas necessárias no SELECT ou crie uma view no banco e conecte nela pelo conector, preservando o folding.'],
    [/Changed Type/,'Apague as etapas "Tipo Alterado" intermediárias e aplique os tipos uma única vez, na última etapa da consulta.'],
    [/nome genérico/,'Clique direito na consulta > Renomear para dim_Cliente, fato_Vendas etc., seguindo o papel dela no modelo.'],
    [/Power Query não lidas/,'Abra Transformar dados e confira se há consultas; salve como .pbit para o código M ficar legível à análise.'],
  ];
  for(const [re,fix] of regras)if(re.test(t))return fix;
  return 'Abra o item no Power BI Desktop, revise a configuração indicada no achado e reanalise o arquivo para confirmar a correção.';
}


/* "How to fix" (EN): same finding types, concise English guidance. */
function rgFixEn(t){
  const regras=[
    [/Arquivo grande/,'In Power BI Desktop: View > Performance analyzer and Modeling > Manage relationships; delete unused columns/tables (right-click field > Delete), split date and time, and consider aggregations or incremental refresh.'],
    [/Layout muito pesado/,'Split into smaller pages (right-click page tab > Duplicate, delete half the visuals on each) or separate reports over the same semantic model.'],
    [/Conexão ativa/,'Publish and endorse the semantic model (model settings > Endorsement); create report-level measures only when report-specific.'],
    [/imagem\(ns\) grande/,'Resize/compress the image outside Power BI to the visual pixel width and reinsert via Insert > Image, or host it and use a URL.'],
    [/tema personalizado/,'View > Themes > Browse for themes and import a brand JSON; then Format visual > Reset to default on hand-formatted visuals.'],
    [/indicadores \(bookmarks\)/,'View > Bookmarks: delete unused ones and replace show/hide groups with field parameters (Modeling > New parameter > Fields).'],
    [/medida\(s\) criada\(s\) no nível do relatório/,'Recreate the measure in the model (Modeling > New measure), switch visual usage, then delete the report-level one.'],
    [/limites de segurança/,'Reduce pages/visuals or analyze in parts; check in Power BI Desktop for oversized pages or visuals to split.'],
    [/visuais sobrepostos/,'Select both visuals (Ctrl+click), Format > Align > Distribute; check order in View > Selection pane.'],
    [/fora da área da tela/,'Select the visual and in Format visual > General > Properties set horizontal/vertical position and size inside the page.'],
    [/Tabela com \d+ colunas/,'Remove fields from the Columns well down to 5-7; move the rest to a drillthrough page or tooltip.'],
    [/mais de 20 visuais|13 a 20 visuais/,'Move detail to drillthrough pages and group metrics in a multi-row card; keep only what answers the main question.'],
    [/segmentações/,'Move filters to the Filters pane (View > Filters) or sync slicers across pages (View > Sync slicers).'],
    [/tabelas\/matrizes na mesma página/,'Put each large table/matrix on its own page or apply a Top N filter to limit returned rows.'],
    [/^\d+ páginas/,'Group pages by subject with a page navigator (Insert > Buttons > Page navigator) or split into smaller reports.'],
    [/nome padrão/,'Right-click the page tab > Rename, using the question the page answers (e.g. "Sales by region").'],
    [/sem campos/,'Select the empty visual and delete it; if intentional, drag fields into the Visualizations wells.'],
    [/agregações implícitas/,'Modeling > New measure per metric (e.g. Total = SUM(Table[Value])), drag the measure in and remove the implicitly summed column.'],
    [/visual\(is\) personalizado/,'Test the visual in the service and exports; if a native equivalent exists, replace it with the standard visual.'],
    [/texto alternativo/,'Select the visual > Format visual > General > Alt text and describe the chart conclusion in one sentence.'],
    [/Layout do relatório não encontrado/,'Open in Power BI Desktop and save as .pbix/.pbit; if model-only, analyze a connected report or use Tabular Editor.'],
    [/hierarquia automática de data/,'File > Options > Data Load: uncheck "Auto date/time"; create a Calendar table and mark it via Table tools > Mark as date table.'],
    [/tamanhos diferentes/,'Format page > Page information > Type: standardize (e.g. 16:9, 1280x720) on every page.'],
    [/filtro\(s\) oculto/,'In the Filters pane, click the eye to show the filter to readers or document the restriction in a text box.'],
    [/DataModel não lido|Modelo do DataModel/,'Save a copy as .pbit (File > Export > Power BI template) and analyze that, or open the model in Tabular Editor/BPA.'],
    [/papel\(is\) de RLS sem permissão/,'Modeling > Manage roles: select the role, check the table and write the DAX filter (e.g. [Region] = USERPRINCIPALNAME()); test via Modeling > View as.'],
    [/papel\(is\) de RLS no modelo/,'Modeling > View as: test each role with a sample user and check members in the service.'],
    [/Campos pessoais sem RLS/,'Modeling > Manage roles and create per-user/group filter roles; hide columns with OLS in Tabular Editor.'],
    [/atualização incremental/,'Right-click table > Incremental refresh: set archive/refresh ranges and create RangeStart/RangeEnd date-time parameters filtering the date column in Power Query.'],
    [/cardinalidade explícita/,'Modeling > Manage relationships > Edit: confirm cardinality (one/many) and filter direction per relationship.'],
    [/um-para-um/,'Consider merging the tables in Power Query (Home > Merge queries) or document why they stay separate.'],
    [/bidirecional/,'Modeling > Manage relationships > Edit: filter direction = Single; use CROSSFILTER(TableA[Key], TableB[Key], Both) inside the measure where reverse flow is needed.'],
    [/muitos-para-muitos/,'Create a dimension table with unique keys (Power Query: remove duplicates) and relate both tables one-to-many to it.'],
    [/sem relacionamento/,'Modeling > Manage relationships > New: relate the table by its key; if it is a parameter/measures table, document it.'],
    [/tabela de datas marcada/,'Select the Calendar table > Table tools > Mark as date table and pick the date column.'],
    [/automática\(s\) de data\/hora/,'File > Options > Data Load: uncheck "Auto date/time" and use a single Calendar table related to the facts.'],
    [/coluna\(s\) não usadas/,'Check filters/RLS/other reports; once confirmed unused, delete the column (right-click field > Delete) or hide it from report view.'],
    [/domina o tamanho|altíssima cardinalidade|majoritariamente nula|pesada\(s\) sem uso/,'In the flagged table: delete unused columns, split date from time, replace repeated text with codes plus a dimension, filter history in Power Query.'],
    [/identificador somáveis/,'Select the column > Column tools > Summarize: Do not summarize.'],
    [/IF aninhado/,'Rewrite with SWITCH(TRUE(), condition1, value1, condition2, value2, default) in the measure formula bar.'],
    [/FILTER\(ALL\(\)\)/,'Replace FILTER(ALL(Table), ...) with REMOVEFILTERS(Table) or KEEPFILTERS inside CALCULATE.'],
    [/SUMX\(FILTER\(\)\)/,'Replace SUMX(FILTER(Table, condition), Table[Value]) with CALCULATE(SUM(Table[Value]), condition) for simple filters.'],
    [/CALCULATE com filtro de tabela inteira/,'Replace the whole-table argument with a column filter (Table[Column] = value), REMOVEFILTERS(Table), or FILTER with an explicit condition.'],
    [/Iterador sobre tabela inteira/,'Replace SUMX(Table, Table[Column]) with SUM(Table[Column]) (same for AVERAGE/COUNT/MIN/MAX) or restrict the table with FILTER/VALUES first.'],
    [/sem relacionamento com a tabela da medida/,'Create the relationship in Modeling > Manage relationships, move the measure, or use TREATAS/USERELATIONSHIP explicitly and document it.'],
    [/longas sem VAR/,'Break the expression into named VARs (VAR vBase = ... RETURN ...) and reuse instead of repeating subexpressions.'],
    [/expressão duplicada/,'Keep one base measure and reference [Base Measure] from the others; delete copies after switching usage.'],
    [/nome\(s\) de medida duplicado/,'Rename one measure (right-click > Rename) and fix [Name] references pointing to it.'],
    [/dado pessoal/,'Remove/mask the field in Power Query (replace values), restrict with RLS/OLS and check the legal basis before publishing.'],
    [/sem pasta de exibição/,'Select the measures (Ctrl+click) > Properties > Display folder: set the folder (use \\ for subfolders).'],
    [/sem descrição/,'Select the measure > Properties > Description: write what it calculates and the business rule in one sentence.'],
    [/Divisão com/,'Replace [A] / [B] with DIVIDE([A], [B]) (or DIVIDE([A], [B], 0) if zero is the desired fallback).'],
    [/medida\(s\) sem uso/,'Check other reports/Analyze in Excel; if unused, delete the measure (right-click > Delete from model).'],
    [/contraste/,'View > Themes > Customize current theme: adjust data/text colors to contrast >= 4.5:1 (text) and >= 3:1 (graphics) over the background.'],
    [/SQL montado por concatenação/,'In Power Query use Value.NativeQuery(source, "select ... where x = @p", [p = value], [EnableFolding = true]) instead of concatenating text.'],
    [/Datas fixas no código M/,'Replace #date(2024,1,1) with a parameter (Home > Manage parameters) or Date.From(DateTime.LocalNow()).'],
    [/Table\.Sort/,'Remove the sort step in Power Query and sort in the visual instead.'],
    [/^\d+ consultas/,'Organize queries into groups (staging, dimensions, facts) and uncheck "Enable load" on intermediate ones.'],
    [/mais de 25 etapas|etapas/,'Consolidate repeated steps (types once at the end) and split into a referenced staging query.'],
    [/Caminhos de arquivo fixos/,'Replace the path with a parameter (Manage parameters) or move the source to SharePoint/OneDrive.'],
    [/credenciais escritas/,'Delete the secret from the M code, rotate the exposed credential and use data source credential management.'],
    [/Table\.Buffer/,'Remove Table.Buffer/List.Buffer and check query folding returns (right-click step > View native query).'],
    [/SQL nativas|SELECT \*/,'List only needed columns in the SELECT or create a database view and connect to it, preserving folding.'],
    [/Changed Type/,'Delete intermediate "Changed Type" steps and apply types once, in the last query step.'],
    [/nome genérico/,'Right-click the query > Rename to dim_Customer, fact_Sales etc., following its model role.'],
    [/Power Query não lidas/,'Open Transform data and check for queries; save as .pbit so the M code is readable.'],
  ];
  for(const [re,fix] of regras)if(re.test(t))return fix;
  return 'Open the item in Power BI Desktop, review the flagged setting and re-analyze the file to confirm the fix.';
}

/* Colunas/medidas sem uso detectável: fora de visuais, DAX, relacionamentos e RLS.
   Tamanho estimado só com agregados VertiPaq; sem eles, bytes=null. */
function rgNaoUsados(model,dx,fields,vertipaq){
  const A=rgA,O=rgO,S=rgS;
  if(!model||!A(O(model).tables).length)return{detectavel:false,colunas:[],medidas:[],totalBytes:null};
  const usados=new Set(),bare=new Set();
  const addRef=(t,c)=>{if(t&&c)usados.add(t+'.'+c)};
  if(fields instanceof Map)fields.forEach((v,k)=>usados.add(k));
  else if(fields&&typeof fields==='object')Object.keys(fields).forEach(k=>usados.add(k));
  const scan=expr=>{const e=S(expr,20000);let m;
    const re=/(?:'((?:[^']|'')+)'|([A-Za-z_À-ÿ][\wÀ-ÿ ]*?))\[([^\]\n]{1,100})\]/g;
    while((m=re.exec(e)))addRef((m[1]||m[2]||'').trim().replace(/''/g,"'"),m[3].trim());
    const re2=/\[([^\]\n]{1,100})\]/g;while((m=re2.exec(e)))bare.add(m[1].trim())};
  A(dx).forEach(m=>scan(O(m).expr));
  A(O(model).tables).forEach(t0=>{const t=O(t0);
    A(t.columns).forEach(c0=>{const c=O(c0);if(c.expression)scan(c.expression)});
    A(t.measures).forEach(m0=>{const m=O(m0);if(m.expression)scan(typeof m.expression==='string'?m.expression:A(m.expression).join('\n'))})});
  A(O(model).relationships).forEach(r0=>{const r=O(r0);addRef(S(r.fromTable,100),S(r.fromColumn,100));addRef(S(r.toTable,100),S(r.toColumn,100))});
  A(O(model).roles).forEach(r0=>A(O(r0).tablePermissions).forEach(p0=>scan(O(p0).filterExpression)));
  const tam=new Map();
  if(vertipaq)A(vertipaq.tabelas).forEach(t=>A(O(t).colunas).forEach(c=>tam.set(O(t).nome+'.'+O(c).nome,O(c).bytes)));
  const colunas=[];
  A(O(model).tables).forEach(t0=>{const t=O(t0),tn=S(t.name,100);
    A(t.columns).forEach(c0=>{const c=O(c0),cn=S(c.name,100);
      if(!cn||/^RowNumber/i.test(cn))return;
      if(usados.has(tn+'.'+cn)||bare.has(cn))return;
      const b=tam.has(tn+'.'+cn)?tam.get(tn+'.'+cn):null;
      colunas.push({tabela:tn,coluna:cn,bytes:(typeof b==='number'&&isFinite(b))?b:null})})});
  colunas.sort((a,b)=>(b.bytes||0)-(a.bytes||0));
  const medidas=A(dx).filter(m0=>{const m=O(m0);return !(m.uso>0)&&!(m.by>0)&&!usados.has(S(m.t,100)+'.'+S(m.name,150))})
    .map(m0=>{const m=O(m0);return{tabela:S(m.t,100),medida:S(m.name,150)}});
  const comTam=colunas.filter(c=>c.bytes!==null);
  return{detectavel:true,colunas,medidas,totalBytes:comTam.length?comTam.reduce((a,c)=>a+c.bytes,0):null,semTamanho:colunas.length-comTam.length};
}

/* ---------- preparação compartilhada (layout, PBIR, TMDL, tema) ---------- */
function rgNormSel(x){x=rgO(x);const n=rgS(x.Name,200);
  const c=rgO(x.Column||x.Measure||rgO(rgO(x.Aggregation).Expression).Column),e=rgO(rgO(c.Expression).SourceRef);
  const fid=rgS(e.Entity,80)&&rgS(c.Property,80)?rgS(e.Entity,80)+'.'+rgS(c.Property,80):'';
  return{Name:n,id:n.replace(/^\w+\((.*)\)$/,'$1')||fid,Aggregation:!!x.Aggregation,Measure:!!x.Measure}}
const rgMkV=(x,y,w,h,type,sel,alt)=>({x:rgN(x),y:rgN(y),w:rgN(w),h:rgN(h),type:rgS(type,60)||'unknown',sel:rgA(sel).slice(0,200).map(rgNormSel),alt:!!alt});
function rgPaginasLayout(L,lim){
  const secs=rgA(L.sections),out=[];
  for(const s0 of secs.slice(0,lim.pages)){const s=rgO(s0),vcs=rgA(s.visualContainers);
    const vs=vcs.slice(0,lim.vis).map(v0=>{const v=rgO(v0),c=rgPj(v.config),sv=rgO(c.singleVisual);
      const alt=rgO(rgO(rgA(rgO(sv.vcObjects).general)[0]).properties).altText;
      return rgMkV(v.x,v.y,v.width,v.height,sv.visualType||(c.singleVisualGroup?'group':'unknown'),rgO(sv.prototypeQuery).Select,alt)});
    out.push({name:rgS(s.displayName||s.name,120),hidden:rgPj(s.config).visibility===1,W:rgDim(s.width,1280),H:rgDim(s.height,720),vs,nTotal:vcs.length})}
  return{pages:out,cut:secs.length>lim.pages||secs.some(s=>rgA(rgO(s).visualContainers).length>lim.vis)};
}
async function rgPaginasPBIR(names,readJson,lim){
  const pg=new Map();let cut=false,skipped=0;
  for(const n of names){
    const m=n.match(/^Report\/definition\/pages\/([^/]+)\/(page\.json|visuals\/[^/]+\/visual\.json)$/);if(!m)continue;
    if(!pg.has(m[1])){if(pg.size>=lim.pages){cut=true;continue}pg.set(m[1],{name:rgS(m[1],120),vs:[],hidden:false,W:1280,H:720,nTotal:0})}
    const p=pg.get(m[1]),isPage=m[2]==='page.json';
    if(!isPage){p.nTotal++;if(p.vs.length>=lim.vis){cut=true;continue}}
    let j;try{j=await readJson(n)}catch(e){skipped++;continue}
    if(!j){skipped++;continue}
    if(isPage){p.name=rgS(j.displayName,120)||rgS(m[1],120);p.hidden=j.visibility==='HiddenInViewMode';p.W=rgDim(j.width,1280);p.H=rgDim(j.height,720)}
    else{const v=rgO(j.visual),sel=[];
      Object.values(rgO(rgO(v.query).queryState)).forEach(r=>rgA(rgO(r).projections).forEach(x=>{if(sel.length<200)sel.push(rgO(x).field)}));
      const o=rgO(j.position);p.vs.push(rgMkV(o.x,o.y,o.width,o.height,v.visualType||'group',sel,/altText/.test(JSON.stringify(j))))}
  }
  return{pages:[...pg.values()],cut,skipped};
}
function rgModeloTMDL(arquivos){ /* [{name,text}] -> {model,dx} */
  const uq=t=>t.trim().replace(/^'(.*)'$/,'$1').replace(/''/g,"'"),TB2=[],RL2=[],dx=[];
  for(const {text} of arquivos){let t=null,cur=null,r=null,fence=false,ds='';
    for(const l of text.split('\n')){const ln=l.replace(/\r$/,''),ind=(ln.match(/^\t*/)||[''])[0].length,x=ln.trim();
      if(fence){if(x.startsWith('```'))fence=false;else if(cur)cur.expression+=(cur.expression?'\n':'')+x;continue}
      if(x.startsWith('///')){ds=x.slice(3).trim();continue}
      let m;
      if(ind===0&&(m=x.match(/^table\s+(.+)$/))){t={name:uq(m[1]),columns:[],measures:[]};TB2.push(t);cur=null;r=null;ds=''}
      else if(ind===0&&/^relationship\s/.test(x)){r={};RL2.push(r);t=null;cur=null}
      else if(ind===1&&t&&(m=x.match(/^measure\s+('(?:[^']|'')+'|[^=\s]+)\s*=?\s*(.*)$/))){cur={name:uq(m[1]),expression:'',description:ds};t.measures.push(cur);ds='';
        let e=m[2];if(e.startsWith('```')){fence=true;e=e.slice(3)}cur.expression=e.trim()}
      else if(ind===1&&t&&(m=x.match(/^column\s+('(?:[^']|'')+'|[^=\s]+)/))){cur={name:uq(m[1])};t.columns.push(cur);ds=''}
      else if(ind===1&&t&&(m=x.match(/^dataCategory:\s*(.+)$/)))t.dataCategory=m[1].trim();
      else if(ind>=2&&cur&&(m=x.match(/^(formatString|displayFolder|description|dataType|summarizeBy|type):\s*(.*)$/)))cur[m[1]]=m[2];
      else if(ind===1&&r&&(m=x.match(/^(fromColumn|toColumn):\s*(.+)$/))){const q=uq(m[2]),i=q.lastIndexOf('.');r[m[1]]=uq(q.slice(i+1));r[m[1]==='fromColumn'?'fromTable':'toTable']=uq(q.slice(0,i))}
      else if(ind===1&&r&&(m=x.match(/^(crossFilteringBehavior|fromCardinality|toCardinality):\s*(.+)$/)))r[m[1]]=m[2].trim()}}
  if(!TB2.length)return null;
  TB2.forEach(t=>t.measures.forEach(m=>{if(dx.length<5000)dx.push({t:rgS(t.name,100),name:rgS(m.name,150),expr:rgS(m.expression,4000),fmt:rgS(m.formatString,100),dir:rgS(m.displayFolder,100),desc:rgS(m.description,500),src:'modelo'})}));
  return{model:{tables:TB2,relationships:RL2},dx};
}
function rgMedidasModelo(model,dx){
  const dxs=e=>typeof e==='string'?e:rgA(e).map(l=>rgS(l,2000)).join('\n');
  rgA(rgO(model).tables).slice(0,500).forEach(t0=>{const t=rgO(t0);rgA(t.measures).forEach(m0=>{const m=rgO(m0);
    if(dx.length<5000)dx.push({t:rgS(t.name,100),name:rgS(m.name,150),expr:dxs(m.expression).slice(0,4000),fmt:rgS(m.formatString,100),dir:rgS(m.displayFolder,100),desc:dxs(m.description).slice(0,500),src:'modelo'})})});
  return dx;
}
function rgTema(j,nome){
  const hx=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'',lum=c=>{const v=[1,3,5].map(i=>parseInt(c.substr(i,2),16)/255).map(x=>x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4));return .2126*v[0]+.7152*v[1]+.0722*v[2]},cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const cols=rgA(j.dataColors).map(c=>hx(rgS(c,9))).filter(Boolean).slice(0,20),fg=hx(rgS(j.foreground,9)),bg=hx(rgS(j.background,9))||'#ffffff',bad=cols.filter(c=>cr(c,bg)<3);
  return{name:rgS(j.name,80)||nome,cols,fg,bg,fonts:[...new Set(Object.values(rgO(j.textClasses)).map(t=>rgS(rgO(t).fontFace,60)).filter(Boolean))].slice(0,6),r:fg?cr(fg,bg):0,bad:bad.length,badCols:bad};
}
/* Argumentos de topo de FUNCAO(...) em DAX, respeitando aspas/parênteses/colchetes. */
function rgChamadas(expr,funcao){
  const out=[],re=new RegExp('\\b'+funcao+'\\s*\\(','gi');let m;
  while((m=re.exec(expr))){
    let i=re.lastIndex,prof=1,aspas=false,colch=false,inicio=i;const args=[];let atual='';
    for(;i<expr.length&&prof>0;i++){const ch=expr[i];
      if(aspas){atual+=ch;if(ch==='"')aspas=false;continue}
      if(colch){atual+=ch;if(ch===']')colch=false;continue}
      if(ch==='"'){aspas=true;atual+=ch;continue}
      if(ch==='['){colch=true;atual+=ch;continue}
      if(ch==='('){prof++;atual+=ch;continue}
      if(ch===')'){prof--;if(prof===0){args.push(atual.trim());break}atual+=ch;continue}
      if((ch===';'||ch===',')&&prof===1){args.push(atual.trim());atual='';continue}
      atual+=ch}
    if(prof===0)out.push(args);
    re.lastIndex=Math.max(re.lastIndex,inicio);
  }
  return out;
}
const rgNomeTabelaArg=a=>{
  a=(a||'').trim();
  let m=a.match(/^'((?:[^']|'')+)'$/);if(m)return m[1].replace(/''/g,"'");
  if(/^[A-Za-z_À-ÿ][\wÀ-ÿ ]*$/.test(a))return a;
  return null;
};

/* ---------- regras (ctx preparado pela página ou pela CLI) ---------- */
function rgAplicar(ctx){
  const A=rgA,O=rgO,S=rgS,list=rgList,fmt=rgFmt,DEC=RG_DEC;
  const lim=ctx.limites||{pages:500,vis:3000,ovVis:600,keep:200,types:200,queries:2000,findings:300,images:2000};
  const CF=ctx.cfg||{vis:20,sl:6,st:25};
  const pages=ctx.pages||[],cfg=O(ctx.layoutCfg),names=ctx.names||[];
  const F=[];const add=(c,s,t,d)=>{if(F.length<lim.findings)F.push({c,s,t,d,fix:rgFix(t),fixEn:rgFixEn(t)})};
  const X={fields:new Map(),kc:new Map(),FL:{rep:0,pg:0,vis:0,hid:0,top:0,rel:0},con:new Map(),fn:new Map(),qm:[]};
  // Estrutura / organização do arquivo
  if(ctx.fileSize>100*1048576)add('Desempenho','w','Arquivo grande ('+fmt(ctx.fileSize)+')','Arquivos acima de 100 MB demoram para abrir e publicar. Remova colunas e tabelas não usadas, reduza a cardinalidade (ex.: separe data e hora), use agregações ou importação incremental.');
  if(ctx.layoutSize>5*1048576)add('Desempenho','w','Layout muito pesado ('+fmt(ctx.layoutSize)+')','Muitos visuais e formatações pesam no layout. Divida o relatório em páginas menores ou em vários relatórios sobre o mesmo modelo.');
  if(ctx.live)add('Organização do arquivo','i','Conexão ativa (live connection)','O arquivo não contém modelo próprio. Mantenha o modelo semântico centralizado e certificado, e crie medidas apenas quando necessário.');
  const imgs=[];let ni=0;for(const n of names){if(!/StaticResources\/.*\.(png|jpe?g|gif|bmp)$/i.test(n))continue;if(++ni>lim.images)break;const s=ctx.usize?ctx.usize(n):null;if(s!==null&&s>500*1024)imgs.push(S(n.split('/').pop(),80)+' ('+fmt(s)+')')}
  if(imgs.length)add('Desempenho','w',imgs.length+' imagem(ns) grande(s) embutida(s)','Imagens acima de 500 KB aumentam o arquivo e o tempo de carga. Comprima ou redimensione: '+list(imgs)+'.');
  const th=O(cfg.themeCollection);
  if(pages.length&&!th.customTheme&&!ctx.themeRegistered)add('Design do relatório','i','Nenhum tema personalizado','Use um tema JSON da sua marca para garantir cores, fontes e formatação consistentes em todos os visuais, em vez de formatar visual a visual.');
  const bm=A(cfg.bookmarks).length;
  if(bm>15)add('Desempenho','i',bm+' indicadores (bookmarks)','Muitos indicadores deixam a manutenção difícil. Considere parâmetros de campo ou páginas de detalhamento (drillthrough) no lugar de alguns deles.');
  const ext=A(cfg.modelExtensions).flatMap(x=>A(O(x).entities)).flatMap(e=>A(O(e).measures)).length;
  if(ext)add('Organização do arquivo','i',ext+' medida(s) criada(s) no nível do relatório','Medidas no relatório não são reaproveitadas por outros relatórios. Mova as de uso geral para o modelo semântico.');
  if(ctx.cut||ctx.skipped)add('Organização do arquivo','i','Partes do arquivo foram ignoradas por limites de segurança','Para evitar travamentos, a análise considera até '+lim.pages+' páginas e '+lim.vis+' visuais por página'+(ctx.skipped?'; '+ctx.skipped+' arquivo(s) de visual grande(s) demais foram pulados':'')+'. Os números abaixo podem estar incompletos.');
  // Páginas e visuais
  let tot=0,imp=0,meas=0,empty=0,noAlt=0,dataV=0,custom=0;const types=new Map(),customN=new Set();
  pages.forEach(p=>{
    p.n=p.nTotal||p.vs.length;p.sl=p.vs.filter(v=>/slicer/i.test(v.type)).length;p.tb=p.vs.filter(v=>/tableEx|pivotTable/.test(v.type)).length;tot+=p.n;
    p.vs.forEach(v=>{const k=(types.has(v.type)||types.size<lim.types)?v.type:'(outros)';types.set(k,(types.get(k)||0)+1);if(DEC.has(v.type))return;dataV++;if(!v.alt)noAlt++;
      if(!v.sel.length&&!/scriptVisual|pythonVisual|rdlVisual|qnaVisual/.test(v.type))empty++;
      v.sel.forEach(s=>{if(s.Aggregation)imp++;if(s.Measure)meas++})});
  });
  pages.forEach(p=>{p.ov=[];p.off=[];p.ovN=0;p.offN=0;
    p.vs.forEach(v=>v.label=v.type+(v.sel[0]&&v.sel[0].Name?': '+v.sel[0].Name.replace(/^\w+\(|\)$/g,''):''));
    const rv=p.vs.filter(v=>!DEC.has(v.type)&&v.w).slice(0,lim.ovVis);
    for(let i=0;i<rv.length;i++){const a=rv[i];
      if(a.x+a.w>p.W+8||a.y+a.h>p.H+8||a.x<-8||a.y<-8){p.offN++;if(p.off.length<lim.keep)p.off.push(a);a.bad=1}
      for(let j=i+1;j<rv.length;j++){const b=rv[j];
        const ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
        if(ox>0&&oy>0&&ox*oy>.15*Math.min(a.w*a.h,b.w*b.h)){p.ovN++;if(p.ov.length<lim.keep)p.ov.push([a,b]);a.bad=b.bad=1}}}
    if(p.ovN)add('Design do relatório','w','Página "'+p.name+'": '+p.ovN+' par(es) de visuais sobrepostos','Ex.: '+p.ov.slice(0,3).map(([a,b])=>a.label+' × '+b.label).join('; ')+'. Aparecem em vermelho na ilustração.');
    if(p.offN)add('Design do relatório','w','Página "'+p.name+'": visuais fora da área da tela','Ex.: '+p.off.slice(0,3).map(a=>a.label).join('; ')+'. Parte do visual fica cortada ou escondida. Arraste-os para dentro dos limites da página.');
    p.vs.filter(v=>/tableEx|pivotTable/.test(v.type)&&v.sel.length>8).forEach(v=>add('Desempenho','w','Tabela com '+v.sel.length+' colunas em "'+p.name+'"','Campos: '+list(v.sel.map(x=>x.Name||'?'))+'.'));
  });
  const big=pages.filter(p=>p.n>CF.vis),mid=pages.filter(p=>p.n>CF.vis*.6&&p.n<=CF.vis),sl=pages.filter(p=>p.sl>CF.sl),tb=pages.filter(p=>p.tb>2);
  if(big.length)add('Desempenho','w','Páginas com mais de 20 visuais','Cada visual dispara ao menos uma consulta. Reduza, agrupe métricas em cartões de várias linhas ou mova detalhes para páginas de drillthrough. Páginas: '+list(big.map(p=>p.name+' ('+p.n+')'))+'.');
  if(mid.length)add('Desempenho','i','Páginas com 13 a 20 visuais','Vale revisar se todos agregam valor: '+list(mid.map(p=>p.name+' ('+p.n+')'))+'.');
  if(sl.length)add('Desempenho','w','Excesso de segmentações de dados','Mais de 6 segmentações por página geram muitas consultas e poluem o layout. Use o painel de filtros ou segmentações sincronizadas. Páginas: '+list(sl.map(p=>p.name))+'.');
  if(tb.length)add('Desempenho','i','Várias tabelas/matrizes na mesma página','Tabelas e matrizes grandes são os visuais mais caros. Limite linhas, use filtros Top N ou separe em páginas de detalhe: '+list(tb.map(p=>p.name))+'.');
  if(pages.length>15)add('Design do relatório','w',pages.length+' páginas','Relatórios longos confundem a navegação. Agrupe por assunto, use navegador de páginas ou divida em relatórios menores.');
  const dn=pages.filter(p=>/^(P[áa]gina|Page)\s*\d+$/i.test(p.name||''));
  if(dn.length)add('Design do relatório','i',dn.length+' página(s) com nome padrão','Nomes como "Página 1" não dizem nada ao usuário. Use nomes que descrevam a pergunta respondida pela página.');
  if(empty>0)add('Design do relatório','i',empty+' visual(is) aparentemente sem campos','Visuais vazios ocupam espaço e podem ser lixo de edição. Remova ou preencha.');
  if(imp>=5&&imp>meas)add('Organização do arquivo','w','Muitas agregações implícitas ('+imp+' contra '+meas+' medidas)','Arrastar colunas numéricas direto para o visual cria somas implícitas. Crie medidas explícitas no modelo, que são reutilizáveis, testáveis e documentáveis.');
  else if(imp>0)add('Organização do arquivo','i',imp+' agregação(ões) implícita(s)','Prefira medidas explícitas no modelo para as principais métricas.');
  for(const [t,n] of types)if(t!=='(outros)'&&(!/^[a-z][A-Za-z]+$/.test(t)||/[0-9]{5,}|PBI_CV|^[A-Z]/.test(t))){custom+=n;customN.add(t)}
  if(custom)add('Organização do arquivo','i',custom+' possível(is) visual(is) personalizado(s)','Visuais de terceiros podem quebrar com atualizações, não funcionar em exportações e ser bloqueados pela organização: '+list([...customN])+'. Prefira os nativos quando houver equivalente.');
  if(dataV>3&&noAlt/dataV>.8)add('Acessibilidade','w','Quase nenhum visual tem texto alternativo','Adicione texto alternativo aos visuais principais (Formatar > Geral > Texto alternativo) para leitores de tela, e garanta bom contraste e ordem de tabulação lógica.');
  else if(dataV>3&&noAlt>0)add('Acessibilidade','i',noAlt+' visual(is) sem texto alternativo','Complete os textos alternativos dos visuais restantes.');
  if(!pages.length)add('Organização do arquivo','i','Layout do relatório não encontrado','O arquivo pode não conter relatório (apenas modelo) ou usar um formato que este analisador não lê.');
  // Campos, filtros e composição
  let dh=0;
  pages.forEach(p=>p.vs.forEach(v=>{const k=rgKind(v.type);X.kc.set(k,(X.kc.get(k)||0)+1);let d=0;
    v.sel.forEach(s=>{if(/Date Hierarchy|\.Variation\./.test(s.Name))d=1;if(!s.id)return;let f=X.fields.get(s.id);
      if(!f){if(X.fields.size>=3000)return;f={n:0,m:s.Measure,a:0};X.fields.set(s.id,f)}
      f.n++;if(s.Aggregation)f.a++});dh+=d}));
  if(dh)add('Design do relatório','w',dh+' visual(is) com hierarquia automática de data','A data/hora automática cria tabelas ocultas por coluna de data e aumenta o modelo. Crie uma tabela Calendário (marcada como tabela de datas) e desative a opção nas configurações do arquivo.');
  if(new Set(pages.map(p=>p.W+'x'+p.H)).size>1)add('Design do relatório','i','Páginas com tamanhos diferentes','Tamanhos diferentes mudam a escala ao navegar entre páginas. Padronize (ex.: 1280×720).');
  if(ctx.layout){const L=ctx.layout,cf=(x,k)=>{let a=[];try{a=A(typeof x==='string'?JSON.parse(x):x)}catch(e){}a.slice(0,200).forEach(f=>{f=O(f);X.FL[k]++;if(f.isHiddenInViewMode)X.FL.hid++;if(f.type==='TopN')X.FL.top++;if(/Relative/.test(S(f.type,30)))X.FL.rel++})};
    cf(L.filters,'rep');A(L.sections).slice(0,lim.pages).forEach(s=>{cf(O(s).filters,'pg');A(O(s).visualContainers).slice(0,lim.vis).forEach(v=>cf(O(v).filters,'vis'))})}
  if(X.FL.hid)add('Organização do arquivo','i',X.FL.hid+' filtro(s) oculto(s) no modo de leitura','Filtros ocultos restringem os dados sem que o usuário perceba. Documente-os ou deixe-os visíveis para evitar números aparentemente errados.');
  if(ctx.dmFalha)add('Organização do arquivo','i',ctx.dmFalha.titulo,ctx.dmFalha.detalhe);
  const dx=ctx.dx||[];
  const dnm=new Set(dx.map(m=>m.name));
  dx.forEach(m=>{const f=X.fields.get(m.t+'.'+m.name);m.uso=f?f.n:0;m.dep=[...new Set((m.expr.match(/\[[^\]\n]{1,100}\]/g)||[]).map(r=>r.slice(1,-1)))].filter(n=>dnm.has(n)&&n!==m.name)});
  dx.forEach(m=>m.by=dx.filter(o=>o.dep.includes(m.name)).length);X.dax=dx;
  const sf2=[...X.fields.keys()].filter(id=>/(cpf|cnpj|e-?mail|salario|salário|telefone|celular|senha)/i.test(id));
  // Modelo: relacionamentos, tabelas e colunas
  if(ctx.model){const TB=A(ctx.model.tables).slice(0,500).map(t=>O(t)),RL=A(ctx.model.relationships).slice(0,2000).map(r=>O(r)),pr=r=>S(r.fromTable,60)+' ↔ '+S(r.toTable,60),auto=n=>/^(LocalDateTable|DateTableTemplate)/.test(n);
    X.mj=ctx.model;
    const roles=A(ctx.model.roles).map(r=>O(r));
    if(roles.length){const semFiltro=roles.filter(r=>!A(r.tablePermissions).length);
      add('Organização do arquivo','i',roles.length+' papel(is) de RLS no modelo','Confira se cada papel tem filtro testado com "Exibir como" e membros corretos no serviço: '+list(roles.map(r=>S(r.name,80)))+'.');
      if(semFiltro.length)add('Organização do arquivo','w',semFiltro.length+' papel(is) de RLS sem permissão de tabela','Papel sem filtro não restringe nada: '+list(semFiltro.map(r=>S(r.name,80)))+'.')}
    else if(sf2.length)add('Organização do arquivo','w','Campos pessoais sem RLS detectável','Há campos com nome de dado pessoal e nenhum papel de RLS no modelo legível. Avalie RLS/OLS e acesso restrito.');
    const parts=TB.flatMap(t=>A(t.partitions).map(x=>({t:S(t.name,80),p:O(x)})));
    const inc=parts.filter(x=>x.p.refreshPolicy||/RangeStart|RangeEnd/.test(JSON.stringify(x.p.source||{})));
    if(parts.length&&!inc.length)add('Desempenho','i','Sem atualização incremental detectável','Nenhuma partição com política de atualização incremental (RangeStart/RangeEnd). Em tabelas grandes, avalie incremental refresh para reduzir tempo e carga.');
    if(inc.length)add('Desempenho','i',inc.length+' partição(ões) com atualização incremental','Confira janela de arquivamento/atualização e se RangeStart/RangeEnd estão tipados como data/hora: '+list(inc.map(x=>x.t))+'.');
    const semCard=RL.filter(r=>!r.fromCardinality||!r.toCardinality);
    if(RL.length&&semCard.length)add('Organização do arquivo','i',semCard.length+' relacionamento(s) sem cardinalidade explícita','Cardinalidade não declarada pode esconder muitos-para-muitos. Declare e revise: '+list(semCard.map(pr))+'.');
    const umUm=RL.filter(r=>r.fromCardinality==='one'&&r.toCardinality==='one');
    if(umUm.length)add('Desempenho','i',umUm.length+' relacionamento(s) um-para-um','Avalie mesclar as tabelas ou confirmar se a separação é intencional: '+list(umUm.map(pr))+'.');
    const bi=RL.filter(r=>r.crossFilteringBehavior==='bothDirections');if(bi.length)add('Desempenho','w',bi.length+' relacionamento(s) bidirecional(is)','Filtro nos dois sentidos gera ambiguidade e lentidão. Prefira um sentido e use CROSSFILTER em medidas específicas: '+list(bi.map(pr))+'.');
    const mm=RL.filter(r=>r.fromCardinality==='many'&&r.toCardinality==='many');if(mm.length)add('Desempenho','w',mm.length+' relacionamento(s) muitos-para-muitos','Prefira modelo estrela, com uma tabela de dimensão entre as duas: '+list(mm.map(pr))+'.');
    const rel=new Set(RL.flatMap(r=>[S(r.fromTable,100),S(r.toTable,100)])),iso=TB.map(t=>S(t.name,100)).filter(n=>!rel.has(n)&&!auto(n));
    if(TB.length>1&&iso.length)add('Design do relatório','i',iso.length+' tabela(s) sem relacionamento','Tabelas isoladas só funcionam com medidas ou parâmetros; confirme se são intencionais: '+list(iso)+'.');
    if(!TB.some(t=>S(t.dataCategory,20)==='Time'))add('Design do relatório','w','Nenhuma tabela de datas marcada','Crie uma tabela Calendário e marque-a como tabela de datas para a inteligência de tempo funcionar de forma confiável.');
    const al=TB.filter(t=>auto(S(t.name,100))).length;if(al)add('Desempenho','i',al+' tabela(s) automática(s) de data/hora','Desative Data/hora automática e use uma única tabela Calendário para reduzir o modelo.');
    const refs=new Set(((dx.map(m=>m.expr).join('\n')).match(/\[[^\]\n]{1,100}\]/g)||[]).map(r=>r.slice(1,-1)));RL.forEach(r=>{refs.add(S(r.fromColumn,100));refs.add(S(r.toColumn,100))});
    const un=[],sm=[];TB.forEach(t=>{const tn=S(t.name,100);A(t.columns).forEach(c0=>{const c=O(c0),n=S(c.name,100);if(c.type==='rowNumber'||auto(tn))return;
      if(!X.fields.has(tn+'.'+n)&&!refs.has(n)&&un.length<5000)un.push(tn+'['+n+']');
      if(/^(int64|double|decimal)$/i.test(S(c.dataType,20))&&S(c.summarizeBy,20)!=='none'&&/(^|[_ ])(id|cod|codigo|código|chave|key)$/i.test(n))sm.push(tn+'['+n+']')})});
    if(un.length)add('Desempenho','i',un.length+' coluna(s) não usadas em visuais, medidas ou relacionamentos','Candidatas a remoção para reduzir o modelo (confira antes: podem alimentar filtros, ordenação, RLS ou outros relatórios): '+list(un)+'.');
    if(ctx.vertipaq){const vp=ctx.vertipaq,total=vp.bytesTabelasUsuario||0,unSet=new Set(un);
      const pesadas=[];
      for(const t of vp.tabelas){
        if(total>=10*1048576&&t.bytes/total>=0.7)
          add('Desempenho','i','Tabela "'+t.nome+'" domina o tamanho do modelo ('+Math.round(100*t.bytes/total)+'% de '+fmt(total)+')','Concentre a otimização nela: colunas não usadas, cardinalidade, tipos e separação de data/hora.');
        for(const c of t.colunas){if(c.rowNumber)continue;
          if(unSet.has(t.nome+'['+c.nome+']')&&c.bytes>=Math.max(1048576,total*0.05))
            pesadas.push(t.nome+'['+c.nome+'] ('+fmt(c.bytes)+')');
          if(c.linhas>=10000&&c.distintos!==null&&c.distintos/c.linhas>0.9&&c.bytes>=1048576)
            add('Desempenho','i','Coluna de altíssima cardinalidade: '+t.nome+'['+c.nome+'] ('+fmt(c.bytes)+')',c.distintos+' distintos em '+c.linhas+' linhas. IDs e textos quase únicos pesam no dicionário VertiPaq; remova se não for chave, filtro ou exibição necessária.');
          if(c.linhas>=10000&&c.nulos!==null&&c.nulos/c.linhas>0.5&&c.bytes>=1048576)
            add('Desempenho','i','Coluna majoritariamente nula: '+t.nome+'['+c.nome+'] ('+fmt(c.bytes)+')',Math.round(100*c.nulos/c.linhas)+'% de nulos. Avalie remover, filtrar na origem ou mover para tabela separada.');
        }}
      if(pesadas.length)add('Desempenho','w',pesadas.length+' coluna(s) pesada(s) sem uso detectável','Sem uso em visuais, medidas ou relacionamentos e ocupando espaço relevante do modelo: '+list(pesadas)+'. Confira filtros/RLS/outros relatórios antes de remover.')}
    if(sm.length)add('Design do relatório','i',sm.length+' coluna(s) de identificador somáveis','IDs numéricos com sumarização padrão viram soma sem sentido. Defina "Não resumir": '+list(sm)+'.')}
  // DAX
  if(dx.length){const lint=(re,t,d)=>{const l=dx.filter(m=>re(m.expr));if(l.length)add('Organização do arquivo','i',t,d+list(l.map(m=>m.name))+'.')};
    lint(e=>(e.match(/\bIF\s*\(/gi)||[]).length>=3,'Medidas com IF aninhado','Três ou mais IF costumam ficar mais claros com SWITCH(TRUE(); ...): ');
    lint(e=>/FILTER\s*\(\s*ALL\s*\(/i.test(e),'FILTER(ALL()) em medidas','Prefira REMOVEFILTERS ou KEEPFILTERS dentro do CALCULATE: ');
    lint(e=>/SUMX\s*\(\s*FILTER\s*\(/i.test(e),'SUMX(FILTER()) em medidas','Use CALCULATE(SUM(...); filtro) quando possível, evitando iterar linha a linha: ');
    lint(e=>e.length>400&&!/\bVAR\b/i.test(e),'Medidas longas sem VAR','Use VAR para nomear e reaproveitar cálculos: ');
    const seen=new Map(),dup=[];dx.forEach(m=>{const k=m.expr.replace(/\s+/g,'').replace(/'/g,'').toLowerCase();if(k.length>=10&&/\([^)]|\[/.test(k)){if(seen.has(k))dup.push(m.name+' = '+seen.get(k));else seen.set(k,m.name)}});
    if(dup.length)add('Organização do arquivo','i',dup.length+' medida(s) com expressão duplicada','Reaproveite uma medida base: '+list(dup)+'.');
    const nmz=new Map();dx.forEach(m=>{const k=m.name.toLowerCase();if(!nmz.has(k))nmz.set(k,[]);nmz.get(k).push(m.t+'['+m.name+'] ('+m.src+')')});
    const dn3=[...nmz.values()].filter(v=>v.length>1);
    if(dn3.length)add('Organização do arquivo','w',dn3.length+' nome(s) de medida duplicado(s)','Medidas com o mesmo nome tornam as referências [Nome] ambíguas e podem esconder conflitos, por exemplo entre o modelo e o relatório: '+list(dn3.map(v=>v.join(' e ')))+'.');
    // Novas regras DAX (heurísticas conservadoras, só quando afirmável)
    const tabelas=new Set();if(ctx.model)A(ctx.model.tables).forEach(t=>tabelas.add(S(O(t).name,100)));
    dx.forEach(m=>tabelas.add(m.t));
    const calcTab=dx.filter(m=>rgChamadas(m.expr,'CALCULATE').some(args=>args.slice(1).some(a=>{const n=rgNomeTabelaArg(a);return n&&tabelas.has(n)})));
    if(calcTab.length)add('Desempenho','i','CALCULATE com filtro de tabela inteira','Passar a tabela inteira como filtro do CALCULATE materializa a tabela e pode filtrar mais do que o pretendido; prefira filtro de coluna ou REMOVEFILTERS: '+list(calcTab.map(m=>m.name))+'.');
    const iteradores=['SUMX','AVERAGEX','COUNTX','MINX','MAXX'];
    const iterTab=dx.filter(m=>iteradores.some(fn=>rgChamadas(m.expr,fn).some(args=>{
      const n=args.length>=2?rgNomeTabelaArg(args[0]):null;
      if(!n||!tabelas.has(n))return false;
      const expr2=(args[1]||'').trim();
      // Conservador: só quando o 2º argumento é uma coluna/medida simples,
      // caso em que a agregação direta (SUM/AVERAGE/...) faz o mesmo sem iterar.
      return /^('(?:[^']|'')+'|[A-Za-z_À-ÿ][\wÀ-ÿ ]*)\[[^\]]+\]$/.test(expr2)||/^\[[^\]]+\]$/.test(expr2);
    })));
    if(iterTab.length)add('Desempenho','i','Iterador sobre tabela inteira sem filtro aparente','SUMX/AVERAGEX/COUNTX/MINX/MAXX sobre a tabela inteira iterando uma coluna simples custa mais que a agregação direta: '+list(iterTab.map(m=>m.name))+'.');
    if(ctx.model&&A(ctx.model.tables).length>1){
      const grafo=new Map();const liga=(a,b)=>{if(!grafo.has(a))grafo.set(a,new Set());grafo.get(a).add(b)};
      A(ctx.model.relationships).forEach(r0=>{const r=O(r0),a=S(r.fromTable,100),b=S(r.toTable,100);if(a&&b){liga(a,b);liga(b,a)}});
      const alcanca=(de,para)=>{const vistos=new Set([de]),fila=[de];while(fila.length){const x=fila.pop();if(x===para)return true;for(const y of grafo.get(x)||[])if(!vistos.has(y)){vistos.add(y);fila.push(y)}}return false};
      const semRel=[];
      dx.filter(m=>m.src==='modelo').forEach(m=>{
        const refs=[...m.expr.matchAll(/(?:'((?:[^']|'')+)'|([A-Za-z_À-ÿ][\wÀ-ÿ ]*?))\[([^\]]+)\]/g)]
          .map(x=>(x[1]?x[1].replace(/''/g,"'"):x[2].trim()));
        const ruins=[...new Set(refs.filter(t=>t&&t!==m.t&&tabelas.has(t)&&!alcanca(m.t,t)))];
        if(ruins.length)semRel.push(m.t+'['+m.name+'] → '+ruins.join(', '));
      });
      if(semRel.length)add('Organização do arquivo','i','Medida referenciando coluna de tabela sem relacionamento com a tabela da medida','Sem caminho de relacionamento, o filtro não propaga entre as tabelas e o resultado pode ignorar segmentações: '+list(semRel)+'.');
    }
  }
  const sf=[...X.fields.keys()].filter(id=>/(^|[^a-z])(cpf|cnpj|rg|e-?mail|salario|salário|telefone|celular|senha|nascimento|endereco|endereço|cartao|cartão)([^a-z]|$)/i.test(id));
  if(sf.length)add('Organização do arquivo','w',sf.length+' campo(s) com nome de dado pessoal nos visuais','Campos como CPF, e-mail ou salário exigem atenção à LGPD (mascaramento, RLS, acesso restrito): '+list(sf)+'.');
  if(dx.length){const mod=dx.filter(m=>m.src==='modelo');
    const semPasta=mod.filter(m=>!m.dir);if(semPasta.length&&mod.length>5)add('Organização do arquivo','i',semPasta.length+' medida(s) sem pasta de exibição','Organize medidas em pastas (display folders) para facilitar o uso no painel de campos: '+list(semPasta.map(m=>m.name))+'.');
    const nd=mod.filter(m=>!m.desc);if(nd.length)add('Organização do arquivo','i',nd.length+' medida(s) DAX sem descrição','Descrições alimentam a documentação e a dica de ferramenta do campo. Preencha ao menos as medidas principais: '+list(nd.map(m=>m.name))+'.');
    const dv=dx.filter(m=>/(\]|\))\s*\/\s*(\[|[A-Za-z]+\()/.test(m.expr)&&!/DIVIDE\s*\(/i.test(m.expr));if(dv.length)add('Organização do arquivo','w','Divisão com "/" em vez de DIVIDE','O operador / gera erro ou infinito quando o denominador é zero; DIVIDE trata o caso. Medidas: '+list(dv.map(m=>m.name))+'.');
    const un=mod.filter(m=>!m.uso&&!m.by);if(un.length)add('Organização do arquivo','i',un.length+' medida(s) sem uso neste arquivo','Não aparecem em visuais nem em outras medidas. Podem servir a outros relatórios ou ao Analisar no Excel; caso contrário, remova: '+list(un.map(m=>m.name))+'.')}
  // Tema
  if(ctx.theme){X.th=ctx.theme;
    if(ctx.theme.badCols&&ctx.theme.badCols.length)add('Acessibilidade','w',ctx.theme.badCols.length+' cor(es) da paleta com contraste baixo com o fundo','Cores com contraste inferior a 3:1 em relação ao fundo ficam difíceis de ver em barras, linhas e legendas. Revise: '+ctx.theme.badCols.join(', ')+'.');
    if(ctx.theme.fg&&ctx.theme.r<4.5)add('Acessibilidade','w','Contraste de texto baixo no tema ('+ctx.theme.r.toFixed(1)+':1)','O mínimo recomendado (WCAG AA) é 4,5:1 entre texto e fundo.')}
  // Power Query
  let nq=0;const M=ctx.M;
  if(M){
    const qs=M.split(/^shared\s+/m).slice(1,1+lim.queries).map(b0=>{const b=b0.slice(0,1000000);return{nm:S(((b.match(/^(#"[^"]+"|[\w.]+)/)||[''])[0]).replace(/^#"|"$/g,''),120),b,st:(b.match(/^\s{4}(?:#"[^"]+"|[\w.]+)\s*=/gm)||[]).length}});
    nq=qs.length;const q=(re)=>qs.filter(x=>re.test(x.b)).map(x=>x.nm);
    const CN=[['Excel',/Excel\.(Workbook|CurrentWorkbook)/],['CSV/Texto',/Csv\.Document|Lines\.FromBinary/],['SQL Server',/Sql\.Databases?\(/],['Oracle',/Oracle\.Database/],['PostgreSQL',/PostgreSQL\.Database/],['MySQL',/MySQL\.Database/],['Snowflake',/Snowflake\./],['BigQuery',/GoogleBigQuery/],['SharePoint',/SharePoint\./],['Pasta',/Folder\.(Files|Contents)/],['Web/API',/Web\.(Contents|BrowserContents|Page)/],['OData',/OData\.Feed/],['ODBC/OLE DB',/Odbc\.|OleDb\./],['Azure Storage/Lake',/AzureStorage\.|AzureDataLake/],['Dataflows/Fabric',/Dataflows|Lakehouse|Fabric\./],['JSON/XML',/Json\.Document|Xml\.Tables/],['Analysis Services',/AnalysisServices\./]];
    const qnames=new Set(qs.map(x=>x.nm));
    qs.forEach(x=>{x.src=CN.filter(([,r])=>r.test(x.b)).map(([n])=>n);x.src.forEach(n=>X.con.set(n,(X.con.get(n)||0)+1));
      const tk=new Set((x.b.match(/#"[^"]+"|[A-Za-z_][\w.]*/g)||[]).map(t=>t.replace(/^#"|"$/g,'')));
      const own=new Set((x.b.match(/^\s{4}(?:#"[^"]+"|[\w.]+)(?=\s*=)/gm)||[]).map(t=>t.trim().replace(/^#"|"$/g,'')));
      x.dep=[...tk].filter(t=>qnames.has(t)&&t!==x.nm&&!own.has(t));
      (x.b.match(/\b[A-Z][A-Za-z]*\.[A-Z][A-Za-z]*(?=\()/g)||[]).forEach(f=>{if(X.fn.has(f)||X.fn.size<300)X.fn.set(f,(X.fn.get(f)||0)+1)})});
    qs.forEach(x=>x.by=qs.filter(y=>y.dep.includes(x.nm)).length);X.qm=qs;
    const sq=q(/Query\s*=\s*"[^"]{0,5000}"\s*&|Value\.NativeQuery\([^,]{0,200},\s*"[^"]{0,5000}"\s*&/);if(sq.length)add('Power Query','w','SQL montado por concatenação de texto','Concatenar valores no SQL abre espaço para injeção de SQL e quebra o folding. Use Value.NativeQuery com parâmetros: '+list(sq)+'.');
    const dt=q(/#date(time)?\(\s*\d{4}/);if(dt.length)add('Power Query','i','Datas fixas no código M','Datas escritas no código deixam de acompanhar o tempo. Prefira parâmetros ou Date.From(DateTime.LocalNow()): '+list(dt)+'.');
    const so=q(/Table\.Sort\(/);if(so.length)add('Power Query','i','Table.Sort no Power Query','O modelo não preserva a ordem das linhas: ordene no visual e use Table.Sort só antes de remover duplicatas ou criar índice: '+list(so)+'.');
    if(nq>30)add('Power Query','i',nq+' consultas','Muitas consultas dificultam a manutenção. Organize em pastas (staging, dimensões, fatos) e remova as que não alimentam o modelo.');
    const lg=qs.filter(x=>x.st>CF.st);if(lg.length)add('Power Query','w','Consultas com mais de 25 etapas','Cadeias longas são lentas e difíceis de auditar. Consolide etapas e quebre em consultas de staging: '+list(lg.map(x=>x.nm+' ('+x.st+')'))+'.');
    const pa=q(/[A-Za-z]:\\|\\\\[\w.$-]+\\|\/Users\/|\/home\//);if(pa.length)add('Power Query','c','Caminhos de arquivo fixos (locais ou de rede)','O relatório quebra em outro computador ou no serviço. Troque por parâmetros, SharePoint/OneDrive ou gateway. Consultas: '+list(pa)+'.');
    const se=q(/(api[_-]?key|token|password|pwd|secret|authorization)[^=\n]{0,12}=\s*"[^"{]{6,200}"/i);if(se.length)add('Power Query','c','Possíveis credenciais escritas no código','Segredos dentro do M ficam visíveis a quem abrir o arquivo. Use parâmetros protegidos e o gerenciamento de credenciais da fonte. Consultas: '+list(se)+'.');
    const bf=q(/Table\.Buffer|List\.Buffer/);if(bf.length)add('Power Query','w','Uso de Table.Buffer / List.Buffer','O buffer carrega tudo em memória e quebra o query folding. Use só quando necessário: '+list(bf)+'.');
    const nat=q(/Value\.NativeQuery|Query\s*=\s*"/);if(nat.length)add('Power Query','i','Consultas SQL nativas','SQL nativo desativa o query folding das etapas seguintes. Prefira views no banco e confira se o folding foi mantido: '+list(nat)+'.');
    const st=q(/select\s+\*/i);if(st.length)add('Power Query','w','SELECT * em consulta nativa','Traga só as colunas necessárias. Isso reduz tamanho do modelo e tempo de atualização: '+list(st)+'.');
    const ct=qs.filter(x=>(x.b.match(/Changed Type/g)||[]).length>3).map(x=>x.nm);if(ct.length)add('Power Query','i','Várias etapas "Changed Type" na mesma consulta','Aplique os tipos uma vez, ao final. Elimine as etapas redundantes: '+list(ct)+'.');
    const dn2=qs.filter(x=>/^(Query|Table|Planilha|Sheet|Consulta|Tabela)\d*$/i.test(x.nm)).map(x=>x.nm);if(dn2.length)add('Power Query','i','Consultas com nome genérico','Dê nomes claros (dim_Cliente, fato_Vendas) para facilitar o entendimento do modelo: '+list(dn2)+'.');
  }else if(ctx.hasModel)add('Power Query','i','Consultas do Power Query não lidas','Nenhum código M legível foi encontrado no arquivo (pode não haver consultas ou o formato é diferente).');
  return{achados:F,X,types,stats:{tot,nq,imp,meas}};
}

/* ---------- nota e explicação (mesma fórmula página/CLI) ---------- */
function rgNota(achados,pen){
  pen=pen||{c:12,w:6,i:2};
  const tot=achados.reduce((a,f)=>a+(pen[f.s]||0),0);
  const nota=Math.max(0,Math.round(100-tot));
  const categorias=RG_CATS.map(c=>{
    const fs=achados.filter(f=>f.c===c),v=fs.reduce((a,f)=>a+(pen[f.s]||0),0);
    return{categoria:c,penalidades:v,nota:Math.max(0,Math.round(100-3*v)),achados:fs};
  });
  const contagens={c:achados.filter(f=>f.s==='c').length,w:achados.filter(f=>f.s==='w').length,i:achados.filter(f=>f.s==='i').length};
  const maiores=[...achados].sort((a,b)=>(pen[b.s]||0)-(pen[a.s]||0)).slice(0,8);
  return{nota,totalPenalidades:tot,pesos:{critico:pen.c,atencao:pen.w,sugestao:pen.i},contagens,categorias,maiores,
    restoPenalidades:tot-maiores.reduce((a,f)=>a+(pen[f.s]||0),0),restoAchados:achados.length-maiores.length};
}
function rgExplicarNotaTexto(achados,pen,lang){
  const e=rgNota(achados,pen),en=lang==='en';
  const sev=en?{c:'Critical',w:'Warning',i:'Suggestion'}:{c:'Crítico',w:'Atenção',i:'Sugestão'};
  const catEn={'Design do relatório':'Report design','Desempenho':'Performance','Power Query':'Power Query','Acessibilidade':'Accessibility','Organização do arquivo':'File organization'};
  const L=[];
  L.push((en?'Why this score? ':'Por que esta nota? ')+e.nota+' = 100 − '+e.totalPenalidades+(en?' penalty points':' de penalidades'));
  L.push(en
    ?`The overall score starts at 100 and loses points per finding: critical −${e.pesos.critico}, warning −${e.pesos.atencao}, suggestion −${e.pesos.sugestao}. In this file: ${e.contagens.c} critical × ${e.pesos.critico} + ${e.contagens.w} warning(s) × ${e.pesos.atencao} + ${e.contagens.i} suggestion(s) × ${e.pesos.sugestao} = ${e.totalPenalidades} points, so 100 − ${e.totalPenalidades} = ${e.nota}.`
    :`A nota geral começa em 100 e perde pontos por achado: crítico −${e.pesos.critico}, atenção −${e.pesos.atencao}, sugestão −${e.pesos.sugestao} (pesos ajustáveis em Configurações). Neste arquivo: ${e.contagens.c} crítico(s) × ${e.pesos.critico} + ${e.contagens.w} de atenção × ${e.pesos.atencao} + ${e.contagens.i} sugestão(ões) × ${e.pesos.sugestao} = ${e.totalPenalidades} pontos, logo 100 − ${e.totalPenalidades} = ${e.nota}.`);
  L.push(en?'Each bar: 100 − 3 × category penalties.':'Cada barra: 100 − 3 × penalidades da categoria.');
  for(const c of e.categorias){
    L.push('- '+(en?catEn[c.categoria]:c.categoria)+': '+c.nota+' = 100 − '+'3'+' × '+c.penalidades+
      (c.achados.length?' — '+c.achados.map(f=>'−'+(pen?pen[f.s]:{c:12,w:6,i:2}[f.s])+' '+f.t).join('; '):(en?' — no findings':' — nenhum achado')));
  }
  if(e.maiores.length){
    L.push(en?'Largest deductions:':'Maiores descontos:');
    for(const f of e.maiores)L.push('- −'+(pen?pen[f.s]:{c:12,w:6,i:2}[f.s])+' · '+sev[f.s]+' ('+(en?catEn[f.c]:f.c)+'): '+f.t);
    if(e.restoPenalidades>0)L.push('- −'+e.restoPenalidades+(en?' · remaining ':' · demais ')+e.restoAchados+(en?' finding(s)':' achado(s)'));
  }
  L.push(en
    ?'The bars measure each category on its own (100 − 3 × category penalties), which is why they sit higher than the overall score, which adds up penalties from every category. Fixing the largest deductions above is the shortest path to a higher score.'
    :'As barras medem cada categoria isolada (100 − 3 × penalidades da categoria), por isso ficam mais altas que a nota geral, que soma os descontos de todas as categorias. Corrigir os maiores descontos acima é o caminho mais curto para subir a nota.');
  return{explicacao:e,linhas:L};
}
/* Média de coluna de data: serial Excel -> ISO (só exibição). */
function rgMediaData(c){
  if(!c||!(c.minData||c.maxData)||typeof c.media!=='number'||!Number.isFinite(c.media))return null;
  const d=new Date(Math.round((c.media-25569)*86400000));
  return Number.isNaN(d.getTime())?null:d.toISOString().slice(0,10);
}
const rgNum2=v=>v===null||v===undefined?null:(typeof v==='number'&&Number.isFinite(v)?Math.round(v*100)/100:v);
