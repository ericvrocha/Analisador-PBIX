// Testes sintéticos do núcleo de regras compartilhado (página + CLI).
// Uso: node tests/teste_regras.mjs
import fs from 'node:fs';
const core=fs.readFileSync(new URL('../src/regras-core.js',import.meta.url),'utf8');
const api=new Function(core+';return{rgAplicar,rgNota,rgExplicarNotaTexto,rgFix,rgFixEn,rgNaoUsados,rgMediaData};')();
let ok=0,falhas=0;
const t=(nome,cond)=>{if(cond){ok++;console.log('ok -',nome)}else{falhas++;console.log('FALHOU -',nome)}};
const base={fileSize:1000,layoutSize:1000,live:false,names:[],usize:()=>null,pages:[{name:'P1',W:1280,H:720,vs:[],nTotal:1}],
 cfg:{vis:20,sl:6,st:25},layout:{},layoutCfg:{themeCollection:{customTheme:true}},hasModel:true,M:'section Section1;\nshared Vendas = let\n    Fonte = 1\nin\n    Fonte;'};
const modelo={tables:[
 {name:'Vendas',dataCategory:'',columns:[{name:'Valor',dataType:'double'},{name:'ClienteID',dataType:'int64',summarizeBy:'none'}],measures:[],partitions:[{refreshPolicy:{}}]},
 {name:'Cliente',columns:[{name:'ID',dataType:'int64',summarizeBy:'none'}],measures:[]},
 {name:'Calendário',dataCategory:'Time',columns:[{name:'Data',dataType:'dateTime'}],measures:[]},
 {name:'Solta',columns:[{name:'X',dataType:'double'}],measures:[]}],
 relationships:[{fromTable:'Vendas',fromColumn:'ClienteID',toTable:'Cliente',toColumn:'ID',fromCardinality:'many',toCardinality:'one',crossFilteringBehavior:'bothDirections'},
  {fromTable:'Vendas',fromColumn:'Valor',toTable:'Solta',toColumn:'X',fromCardinality:'many',toCardinality:'many'}]};
const dx=[
 {t:'Vendas',name:'Total',expr:'SUM(Vendas[Valor])',dir:'M',desc:'d',src:'modelo'},
 {t:'Vendas',name:'CalcTab',expr:'CALCULATE([Total]; Cliente)',dir:'M',desc:'d',src:'modelo'},
 {t:'Vendas',name:'CalcCol',expr:'CALCULATE([Total]; Cliente[ID] = 1)',dir:'M',desc:'d',src:'modelo'},
 {t:'Vendas',name:'Iter',expr:'SUMX(Vendas; Vendas[Valor])',dir:'M',desc:'d',src:'modelo'},
 {t:'Vendas',name:'IterOk',expr:'SUMX(Vendas; Vendas[Valor] * 2)',dir:'M',desc:'d',src:'modelo'},
 {t:'Vendas',name:'SemRel',expr:'SUM(Calendário[Data]) + [Total]',dir:'M',desc:'d',src:'modelo'},
];
const r=api.rgAplicar({...base,model:modelo,dx:JSON.parse(JSON.stringify(dx))});
const titulos=r.achados.map(f=>f.t);
t('bidirecional atenção',r.achados.some(f=>/bidirecional/.test(f.t)&&f.s==='w'));
t('muitos-para-muitos atenção',r.achados.some(f=>/muitos-para-muitos/.test(f.t)&&f.s==='w'));
t('CALCULATE tabela inteira (só CalcTab)',r.achados.some(f=>/CALCULATE com filtro de tabela inteira/.test(f.t)&&f.d.includes('CalcTab')&&!f.d.includes('CalcCol')));
t('iterador tabela inteira (só Iter)',r.achados.some(f=>/Iterador sobre tabela inteira/.test(f.t)&&f.d.includes('Iter')&&!f.d.includes('IterOk')));
t('coluna sem relacionamento (SemRel)',r.achados.some(f=>/sem relacionamento com a tabela da medida/.test(f.t)&&f.d.includes('SemRel')));
t('todo achado tem como corrigir',r.achados.every(f=>f.fix&&f.fix.length>20));
const e=api.rgNota(r.achados,{c:12,w:6,i:2});
t('nota = 100 - penalidades',e.nota===Math.max(0,100-e.totalPenalidades));
t('explicação EN',api.rgExplicarNotaTexto(r.achados,{c:12,w:6,i:2},'en').linhas[0].startsWith('Why this score?'));
t('média de data ISO',api.rgMediaData({minData:'2015-07-01',media:42610.8})==='2016-08-28');

t('todo achado tem how to fix EN',r.achados.every(f=>f.fixEn&&f.fixEn.length>20));
const nu=api.rgNaoUsados(modelo,[{t:'Vendas',name:'Total',expr:'SUM(Vendas[Valor])',uso:1,by:0},{t:'Vendas',name:'Orfa',expr:'1',uso:0,by:0}],
 new Map([['Vendas.Valor',{n:1}]]),{tabelas:[{nome:'Calendário',colunas:[{nome:'Data',bytes:2048}]}]});
t('nao usados: coluna Calendário[Data] com tamanho',nu.colunas.some(c=>c.tabela==='Calendário'&&c.bytes===2048)&&nu.totalBytes>=2048);
t('nao usados: chave de relacionamento fora',!nu.colunas.some(c=>c.coluna==='ClienteID'||c.coluna==='ID'));
t('nao usados: medida orfa',nu.medidas.some(m=>m.medida==='Orfa'));
t('nao usados sem modelo = nao detectavel',api.rgNaoUsados(null,[],new Map(),null).detectavel===false);
console.log(ok+'/'+(ok+falhas)+' testes de regras');
process.exit(falhas?1:0);
