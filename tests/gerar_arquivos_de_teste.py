import json,zipfile,io,struct
def sel(kind,n):
    return {'M':{'Name':n,'Measure':{}},'C':{'Name':n},'A':{'Name':'Sum('+n+')','Aggregation':{}}}[kind]
def vc(t,x,y,w,h,fields,alt=True,filters=None):
    sv={'visualType':t,'prototypeQuery':{'Select':[sel(k,n) for k,n in fields]}}
    if alt: sv['vcObjects']={'general':[{'properties':{'altText':{'expr':{'Literal':{'Value':"'descrição'"}}}}}]}
    d={'x':x,'y':y,'width':w,'height':h,'config':json.dumps({'singleVisual':sv})}
    if filters: d['filters']=json.dumps(filters)
    return d
def layout(pages,theme=True):
    cfg={'themeCollection':{'customTheme':{'name':'Tema'}}} if theme else {}
    secs=[{'displayName':n,'width':1280,'height':720,'config':'{}','visualContainers':v} for n,v in pages]
    return json.dumps({'sections':secs,'config':json.dumps(cfg)}).encode('utf-16le')
def dmash(m):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z: z.writestr('Formulas/Section1.m',m)
    return struct.pack('<II',0,len(b.getvalue()))+b.getvalue()
def write(name,files):
    with zipfile.ZipFile('files/'+name,'w',zipfile.ZIP_DEFLATED) as z:
        for k,v in files.items(): z.writestr(k,v)
CLEAN_M='section Section1;\nshared Caminho = "https://srv/dados" meta [IsParameterQuery=true, Type="Text"];\nshared dim_Cliente = let\n    Source = Sql.Database("srv-dw", "vendas"),\n    Clientes = Source{[Schema="dbo",Item="Cliente"]}[Data]\nin\n    Clientes;\nshared fato_Vendas = let\n    Source = Sql.Database("srv-dw", "vendas"),\n    Vendas = Source{[Schema="dbo",Item="Vendas"]}[Data]\nin\n    Vendas;\n'
def clean_page(extra=None):
    v=[vc('slicer',20,20,290,100,[('C','Calendário.Ano')]),vc('card',330,20,290,100,[('M','Vendas.Total')]),vc('card',640,20,290,100,[('M','Vendas.Custo Total')]),vc('card',950,20,290,100,[('M','Vendas.Margem %')]),
       vc('lineChart',20,140,620,300,[('C','Calendário.Mês'),('M','Vendas.Total')]),vc('barChart',660,140,600,300,[('C','Cliente.Nome'),('M','Vendas.Total')]),
       vc('tableEx',20,460,1200,240,[('C','Cliente.Nome'),('C','Calendário.Ano'),('M','Vendas.Total'),('M','Vendas.Custo Total'),('M','Vendas.Margem %')])]
    return [('Visão geral de vendas',v)]
def col(n,t='string',**k): d={'name':n,'dataType':t};d.update(k);return d
def meas(n,e,d='Descrição da medida',f='#,0'): return {'name':n,'expression':e,'description':d,'formatString':f}
def clean_model():
    return {'model':{'tables':[
      {'name':'Vendas','columns':[col('ClienteID','int64',summarizeBy='none'),col('Data','dateTime'),col('Valor','double'),col('Custo','double')],
       'measures':[meas('Total','SUM(Vendas[Valor])'),meas('Custo Total','SUM(Vendas[Custo])'),meas('Margem %','DIVIDE([Total] - [Custo Total], [Total])',f='0.0%')]},
      {'name':'Cliente','columns':[col('ID','int64',summarizeBy='none'),col('Nome')],'measures':[]},
      {'name':'Calendário','dataCategory':'Time','columns':[col('Data','dateTime'),col('Ano','int64',summarizeBy='none'),col('Mês')],'measures':[]}],
     'relationships':[{'fromTable':'Vendas','fromColumn':'ClienteID','toTable':'Cliente','toColumn':'ID'},{'fromTable':'Vendas','fromColumn':'Data','toTable':'Calendário','toColumn':'Data'}]}}
J=lambda o:json.dumps(o).encode('utf-16le')

# ---- BEM CONSTRUÍDOS ----
write('L1_pbix_bem_construido.pbix',{'Report/Layout':layout(clean_page()),'DataMashup':dmash(CLEAN_M),'DataModel':b'x'})
write('L2_modelo_bem_construido.pbit',{'Report/Layout':layout(clean_page()),'DataMashup':dmash(CLEAN_M),'DataModelSchema':J(clean_model())})
tmdl_v="table Vendas\n\tcolumn ClienteID\n\t\tdataType: int64\n\t\tsummarizeBy: none\n\tcolumn Data\n\t\tdataType: dateTime\n\tcolumn Valor\n\t\tdataType: double\n\tcolumn Custo\n\t\tdataType: double\n\t/// Soma da receita\n\tmeasure Total = SUM(Vendas[Valor])\n\t\tformatString: #,0\n\t/// Soma do custo\n\tmeasure 'Custo Total' = SUM(Vendas[Custo])\n\t\tformatString: #,0\n\t/// Margem percentual\n\tmeasure 'Margem %' = DIVIDE([Total] - [Custo Total], [Total])\n\t\tformatString: 0.0%\n"
tmdl_c="table Cliente\n\tcolumn ID\n\t\tdataType: int64\n\t\tsummarizeBy: none\n\tcolumn Nome\n\t\tdataType: string\n"
tmdl_k="table Calendário\n\tdataCategory: Time\n\tcolumn Data\n\t\tdataType: dateTime\n\tcolumn Ano\n\t\tdataType: int64\n\t\tsummarizeBy: none\n\tcolumn Mês\n\t\tdataType: string\n"
rel="relationship r1\n\tfromColumn: Vendas.ClienteID\n\ttoColumn: Cliente.ID\nrelationship r2\n\tfromColumn: Vendas.Data\n\ttoColumn: Calendário.Data\n"
def pv(ent,prop,x,y,w,h,kind='Measure'):
    return json.dumps({'visual':{'visualType':'card','query':{'queryState':{'Values':{'projections':[{'field':{kind:{'Expression':{'SourceRef':{'Entity':ent}},'Property':prop}}}]}}},'visualContainerObjects':{'general':[{'properties':{'altText':'descrição'}}]}},'position':{'x':x,'y':y,'width':w,'height':h}})
files={'P.Report/definition/pages/p1/page.json':json.dumps({'displayName':'Visão geral de vendas','width':1280,'height':720}),
 'P.Report/StaticResources/RegisteredResources/tema.json':json.dumps({'name':'Tema da empresa','dataColors':['#1F3A5F','#0B6E4F','#8A3B12','#5B2C83'],'foreground':'#222222','background':'#FFFFFF'}),
 'P.SemanticModel/definition/tables/Vendas.tmdl':tmdl_v,'P.SemanticModel/definition/tables/Cliente.tmdl':tmdl_c,'P.SemanticModel/definition/tables/Calendário.tmdl':tmdl_k,'P.SemanticModel/definition/relationships.tmdl':rel}
for i,(e,p,x) in enumerate([('Vendas','Total',20),('Vendas','Custo Total',330),('Vendas','Margem %',640)]): files[f'P.Report/definition/pages/p1/visuals/v{i}/visual.json']=pv(e,p,x,20,290,100)
files['P.Report/definition/pages/p1/visuals/v9/visual.json']=pv('Cliente','Nome',20,140,600,300,'Column')
files['P.Report/definition/pages/p1/visuals/v10/visual.json']=pv('Calendário','Ano',660,140,500,300,'Column')
write('L3_projeto_pbip_bem_construido.zip',files)

# ---- COM PROBLEMAS CONHECIDOS ----
v=[vc('slicer',10+i*175,10,140,50,[('C','Calendário.Ano')],alt=False) for i in range(7)]
v+=[vc('card',10+i*200,80,190,80,[('A','Vendas.Valor')],alt=False) for i in range(6)]
v+=[vc('lineChart',10+(i%4)*300,180+(i//4)*220,290,210,[('C','Calendário.Mês'),('C','Vendas.Obs')],alt=False) for i in range(8)]
v+=[vc('tableEx',10,620,1000,90,[('C','Cliente.c%d'%i) for i in range(10)],alt=False),
    vc('lineChart',20,190,250,150,[('C','Calendário.Mês'),('C','Vendas.Obs')],alt=False),
    vc('lineChart',1200,700,200,100,[('C','Calendário.Mês'),('C','Vendas.Obs')],alt=False),
    vc('barChart',1010,620,200,80,[('C','Calendário.Mês'),('C','Vendas.Obs')],alt=False)]
write('A1_layout_com_problemas.pbix',{'Report/Layout':layout([('Página 1',v)],theme=False),'DataMashup':dmash(CLEAN_M),'DataModel':b'x'})
steps=''.join('    S%d = Table.Distinct(S%d),\n'%(i,i-1) for i in range(2,31))
BAD_M=('section Section1;\nshared Query1 = let\n    Source = Excel.Workbook(File.Contents("C:\\Users\\ana\\dados.xlsx"), null, true),\n    api_key = "abcdefghijk",\n    S1 = Table.Buffer(Source),\n'+steps+
 '    Ordenado = Table.Sort(S30, {{"a", Order.Ascending}})\nin\n    Ordenado;\nshared fato_Vendas = let\n    Source = Sql.Database("srv","db",[Query="select * from vendas where ano = " & Text.From(Ano)]),\n    Filtro = Table.SelectRows(Source, each [Data] >= #date(2023,1,1))\nin\n    Filtro;\n')
write('A2_powerquery_com_problemas.pbix',{'Report/Layout':layout(clean_page()),'DataMashup':dmash(BAD_M),'DataModel':b'x'})
bad={'model':{'tables':[
 {'name':'Vendas','columns':[col('ID','int64'),col('ClienteID','int64'),col('Data','dateTime'),col('Valor','double'),col('Obs')],
  'measures':[{'name':'Total','expression':'SUM(Vendas[Valor])'},{'name':'Total2','expression':'SUM(Vendas[Valor])'},{'name':'Custo','expression':'SUM(Vendas[Valor]) * 0.7'},
              {'name':'Margem','expression':'[Total] / [Custo]'},{'name':'Faixa','expression':'IF([Total]>100,"A",IF([Total]>50,"B",IF([Total]>10,"C","D")))'}]},
 {'name':'Cliente','columns':[col('ID','int64',summarizeBy='none'),col('Nome'),col('CPF')],'measures':[]},
 {'name':'Segmento','columns':[col('Chave','int64',summarizeBy='none'),col('Nome')],'measures':[]},
 {'name':'Metas','columns':[col('Mês'),col('Meta','double')],'measures':[]},
 {'name':'Calendário','columns':[col('Data','dateTime'),col('Ano','int64',summarizeBy='none')],'measures':[]}],
 'relationships':[{'fromTable':'Vendas','fromColumn':'ClienteID','toTable':'Cliente','toColumn':'ID','crossFilteringBehavior':'bothDirections'},
  {'fromTable':'Vendas','fromColumn':'Data','toTable':'Calendário','toColumn':'Data'},
  {'fromTable':'Vendas','fromColumn':'ClienteID','toTable':'Segmento','toColumn':'Chave','fromCardinality':'many','toCardinality':'many'}]}}
pg=[('Visão geral',[vc('card',20,20,290,100,[('M','Vendas.Total')]),vc('card',330,20,290,100,[('M','Vendas.Margem')]),vc('card',640,20,290,100,[('M','Vendas.Faixa')]),
   vc('tableEx',20,140,1200,300,[('C','Cliente.Nome'),('C','Cliente.CPF'),('M','Vendas.Total')]),vc('lineChart',20,460,800,240,[('C','Calendário.Data.Variation.Date Hierarchy.Ano'),('M','Vendas.Total')]),
   vc('barChart',840,460,380,240,[('C','Segmento.Nome'),('M','Vendas.Custo')])])]
write('A3_modelo_com_problemas.pbit',{'Report/Layout':layout(pg),'DataModelSchema':J(bad)})

# ---- CASOS-LIMITE ----
m1=clean_model();m1['model']['tables'][2]['columns'].append(col('MêsNum','int64',summarizeBy='none'));m1['model']['tables'][2]['columns'][2]['sortByColumn']='MêsNum'
m1['model']['tables'].append({'name':'Meta (parâmetro)','columns':[col('Meta','double')],'measures':[]})
M1=CLEAN_M+'shared Calendario = let\n    Inicio = #date(2020, 1, 1),\n    Datas = List.Dates(Inicio, 3650, #duration(1,0,0,0))\nin\n    Datas;\n'
write('C1_legitimo_mas_sinalizado.pbit',{'Report/Layout':layout(clean_page()),'DataMashup':dmash(M1),'DataModelSchema':J(m1)})
m2=clean_model();vt=m2['model']['tables']
vt[0]['columns']=[col('ClienteID','int64',summarizeBy='none'),col('Data','dateTime'),col('Valor','double'),col('Custo','double')]
vt[0]['measures']=[meas('Receita','SUM(Vendas[Custo])','Receita total'),meas('Custo Total','SUM(Vendas[Valor])','Custo total'),meas('Margem %','DIVIDE([Receita] - [Custo Total], [Receita])','Margem percentual','0.0%')]
vt[1]['columns']=[col('ID','int64',summarizeBy='none'),col('Nome'),col('doc_pessoa')]
pg2=[('Visão geral de vendas',[vc('slicer',20,20,290,100,[('C','Calendário.Ano')]),vc('card',330,20,290,100,[('M','Vendas.Receita')]),vc('card',640,20,290,100,[('M','Vendas.Custo Total')]),vc('card',950,20,290,100,[('M','Vendas.Margem %')]),
  vc('lineChart',20,140,620,300,[('C','Calendário.Mês'),('M','Vendas.Receita')],filters=[{'name':'f1','type':'Categorical'}]),vc('barChart',660,140,600,300,[('C','Cliente.Nome'),('M','Vendas.Receita')]),
  vc('tableEx',20,460,1200,240,[('C','Cliente.Nome'),('C','Cliente.doc_pessoa'),('M','Vendas.Receita'),('M','Vendas.Custo Total'),('M','Vendas.Margem %')])])]
write('C2_errado_mas_sem_alertas.pbit',{'Report/Layout':layout(pg2),'DataMashup':dmash(CLEAN_M),'DataModelSchema':J(m2)})
print('ok')

# ---- A4: complemento da rodada 3 (duplicidade de medidas) ----
m4={'model':{'tables':[{'name':'Vendas','columns':[col('Valor','double')],
   'measures':[meas('Total','SUM(Vendas[Valor])'),meas('Linhas','COUNTROWS(Vendas)'),meas('Qtd','COUNTROWS(Vendas)'),meas('Soma','sum( Vendas[Valor] )')]}],'relationships':[]}}
lay4=json.dumps({'sections':[{'displayName':'Resumo','width':1280,'height':720,'config':'{}','visualContainers':[
   vc('card',20,20,290,100,[('M','Vendas.Total')]),vc('card',330,20,290,100,[('M','Vendas.Linhas')]),vc('card',640,20,290,100,[('M','Vendas.Qtd')]),vc('card',950,20,290,100,[('M','Vendas.Soma')])]}],
   'config':json.dumps({'themeCollection':{'customTheme':{'name':'T'}},'modelExtensions':[{'name':'ext','entities':[{'name':'Vendas','measures':[{'name':'Total','expression':'SUM(Vendas[Valor]) * 1.1'}]}]}]})}).encode('utf-16le')
write('A4_medidas_duplicadas.pbit',{'Report/Layout':lay4,'DataModelSchema':J(m4)})
print('A4 ok')
