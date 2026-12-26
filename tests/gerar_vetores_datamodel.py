#!/usr/bin/env python3
"""Gera vetores sintéticos de ponta a ponta para a leitura do DataModel.

Cria um metadata.sqlitedb real (sqlite3) com esquema tabular plausível,
embrulha num ABF (header/VD/BackupLog/CRC) e produz variantes:
  abf-cru.dm        ABF sem compressão (ApplyCompression=false)
  abf-x8.dm         ABF sem XPress9, arquivos internos em Xpress8
  single.dm         XPress9 single-thread (encoder MIT nativo via ./x9)
  mt.dm             XPress9 multithread
  single.pbix       .pbix sintético (Layout + DataModel single)
  mt.pbix, cru.pbix idem
  truncado.pbix     DataModel cortado no meio de um chunk
  corrompido.pbix   bytes trocados num chunk
Uso: python3 gerar-vetores.py [dir-saida]
"""
import json, os, pathlib, shutil, sqlite3, struct, subprocess, sys, tempfile, zipfile

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vetores-datamodel'
ROOT = pathlib.Path(__file__).resolve().parent.parent
os.makedirs(OUT, exist_ok=True)
def build_encoder():
    """Compila o encoder XPress9 (MIT) só para gerar os vetores de teste."""
    tmp = tempfile.mkdtemp(prefix='x9-enc-')
    src = ROOT / 'third-party' / 'xpress9'
    for f in list(src.glob('*.c')) + list(src.glob('*.h')) + list(src.glob('*.i')):
        shutil.copy(f, tmp)
    for f in (src / 'encoder').iterdir():
        shutil.copy(f, tmp)
    shutil.copy(src / 'xpress9.h', os.path.join(tmp, 'Xpress9.h'))
    shutil.copy(src / 'encoder' / 'xpress9lookup.i2', os.path.join(tmp, 'Xpress9Lookup.i2'))
    shutil.copy(src / 'encoder' / 'xpress9lookup.i3', os.path.join(tmp, 'Xpress9Lookup.i3'))
    out = os.path.join(tmp, 'x9')
    subprocess.run(['gcc', '-O2', '-w', '-DUNIX', '-D_M_AMD64',
                    '-DXPRESS9_USE_SSE2=0', '-DXPRESS9_USE_SSE4=0', '-DXPRESS9_CALL=',
                    '-DXPRESS9_MAX_TRACE_LEVEL=0', '-include', os.path.join(tmp, 'port.h'),
                    '-I', tmp, '-o', out, os.path.join(tmp, 'gerador.c'),
                    os.path.join(tmp, 'Xpress9EncHuffman.c'),
                    os.path.join(tmp, 'Xpress9EncLz77.c'),
                    os.path.join(tmp, 'Xpress9DecHuffman.c'),
                    os.path.join(tmp, 'Xpress9DecLz77.c'),
                    os.path.join(tmp, 'Xpress9Misc.c')], check=True)
    return out

X9 = build_encoder()

def build_metadata(path):
    if os.path.exists(path):
        os.remove(path)
    db = sqlite3.connect(path)
    c = db.cursor()
    c.executescript("""
    CREATE TABLE [Table] (ID INTEGER PRIMARY KEY, ModelID INTEGER, Name TEXT,
      DataCategory TEXT, Description TEXT, IsHidden INTEGER, SystemFlags INTEGER,
      ShowAsVariationsOnly INTEGER, IsPrivate INTEGER, CalculationGroupID INTEGER);
    CREATE TABLE [Column] (ID INTEGER PRIMARY KEY, TableID INTEGER,
      ExplicitName TEXT, InferredName TEXT, ExplicitDataType INTEGER,
      InferredDataType INTEGER, DataCategory TEXT, Description TEXT,
      IsHidden INTEGER, State INTEGER, IsUnique INTEGER, IsKey INTEGER,
      IsNullable INTEGER, Alignment INTEGER, SummarizeBy INTEGER,
      ColumnStorageID INTEGER, Type INTEGER, SourceColumn TEXT, Expression TEXT,
      FormatString TEXT, IsAvailableInMDX INTEGER, SortByColumnID INTEGER,
      AttributeHierarchyID INTEGER, DisplayFolder TEXT);
    CREATE TABLE [Measure] (ID INTEGER PRIMARY KEY, TableID INTEGER, Name TEXT,
      Description TEXT, DataType INTEGER, Expression TEXT, FormatString TEXT,
      IsHidden INTEGER, KPIID INTEGER, IsSimpleMeasure INTEGER, DisplayFolder TEXT);
    CREATE TABLE [Relationship] (ID INTEGER PRIMARY KEY, ModelID INTEGER, Name TEXT,
      IsActive INTEGER, Type INTEGER, CrossFilteringBehavior INTEGER,
      JoinOnDateBehavior INTEGER, RelyOnReferentialIntegrity INTEGER,
      SecurityFilteringBehavior INTEGER, FromTableID INTEGER, FromColumnID INTEGER,
      FromCardinality INTEGER, ToTableID INTEGER, ToColumnID INTEGER,
      ToCardinality INTEGER);
    CREATE TABLE [Role] (ID INTEGER PRIMARY KEY, ModelID INTEGER, Name TEXT,
      Description TEXT, ModelPermission INTEGER);
    CREATE TABLE [TablePermission] (ID INTEGER PRIMARY KEY, RoleID INTEGER,
      TableID INTEGER, FilterExpression TEXT, MetadataPermission INTEGER);
    CREATE TABLE [Partition] (ID INTEGER PRIMARY KEY, TableID INTEGER, Name TEXT,
      Description TEXT, DataSourceID INTEGER, QueryDefinition TEXT, State INTEGER,
      Type INTEGER, Mode INTEGER, RefreshedTime TEXT);
    CREATE TABLE [RefreshPolicy] (ID INTEGER PRIMARY KEY, TableID INTEGER,
      PolicyType INTEGER, RollingWindowGranularity INTEGER, RollingWindowPeriods INTEGER,
      IncrementalGranularity INTEGER, IncrementalPeriods INTEGER,
      IncrementalPeriodsOffset INTEGER, PollingExpression TEXT,
      SourceExpression TEXT, Mode INTEGER);
    CREATE TABLE [Annotation] (ID INTEGER PRIMARY KEY, ObjectType INTEGER,
      ObjectID INTEGER, Name TEXT, Value TEXT);
    """)
    # Tabelas: 1 Vendas, 2 Cliente, 3 Calendário, 4 Produto, 5 Parametro,
    # 6 LocalDateTable (gerada), 7 H$ interna (SystemFlags=1, deve sumir)
    tables = [
        (1, 'Vendas', None, 0, 0), (2, 'Cliente', None, 0, 0),
        (3, 'Calendário', 'Time', 0, 0), (4, 'Produto', None, 0, 0),
        (5, 'Parametro', None, 0, 0),
        (6, 'LocalDateTable_abc123', None, 1, 0),
        (7, 'H$Vendas (1)', None, 1, 1),
    ]
    for tid, name, cat, hidden, flags in tables:
        c.execute("INSERT INTO [Table] VALUES (?,?,?,?,?,?,?,?,?,NULL)",
                  (tid, 1, name, cat, None, hidden, flags,
                   1 if tid == 6 else 0, 1 if tid == 6 else 0))
    # Colunas: (id, tabela, nome, tipo_dado, summarize, type)
    # DataType: 2 string, 6 int64, 8 double, 9 dateTime. Summarize: 1 default, 2 none, 3 sum
    cols = [
        (10, 1, 'Valor', 8, 3, 1), (11, 1, 'ClienteID', 6, 1, 1),
        (12, 1, 'ProdutoID', 6, 2, 1), (13, 1, 'Data', 9, 2, 1),
        (14, 1, 'Obs', 2, 2, 1), (15, 1, 'CPF', 2, 2, 1),
        (16, 1, 'RowNumber-xyz', 6, 2, 3),
        (20, 2, 'ID', 6, 2, 1), (21, 2, 'Nome', 2, 2, 1), (22, 2, 'Estado', 2, 2, 1),
        (30, 3, 'Data', 9, 2, 1), (31, 3, 'Ano', 6, 2, 2),
        (40, 4, 'ID', 6, 2, 1), (41, 4, 'Nome', 2, 2, 1),
        (50, 5, 'ValorParametro', 8, 2, 1),
        (60, 6, 'Date', 9, 2, 1),
    ]
    for cid, tid, name, dt, summ, typ in cols:
        c.execute("""INSERT INTO [Column] (ID,TableID,ExplicitName,InferredName,
          ExplicitDataType,InferredDataType,IsHidden,SummarizeBy,Type,SourceColumn,
          Expression) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                  (cid, tid, name, None, dt, dt, 0, summ, typ,
                   name if typ == 1 else None,
                   'YEAR(Calendário[Data])' if cid == 31 else None))
    measures = [
        (100, 1, 'Total Vendas', 'SUM(Vendas[Valor])', 'R$ #,0', 'Vendas', 'Soma das vendas'),
        (101, 1, 'Margem', '[Total Vendas] / [Custo]', None, None, None),
        (102, 1, 'Custo', 'SUM(Vendas[Valor]) * 0.7', None, None, None),
        (103, 1, 'Total Vendas Copia', 'SUM(Vendas[Valor])', None, None, None),
        (104, 1, 'Filtro All', 'CALCULATE([Total Vendas], FILTER(ALL(Cliente), Cliente[Estado] = "SP"))', None, None, None),
        (105, 1, 'Faixa', 'IF([Total Vendas] > 100, IF([Total Vendas] > 200, IF([Total Vendas] > 300, "A", "B"), "C"), "D")', None, None, None),
        (106, 1, 'Nunca Usada', 'COUNTROWS(Vendas)', None, None, None),
    ]
    for mid, tid, name, expr, fmt, folder, desc in measures:
        c.execute("""INSERT INTO [Measure] (ID,TableID,Name,Description,DataType,
          Expression,FormatString,IsHidden,DisplayFolder) VALUES (?,?,?,?,?,?,?,?,?)""",
                  (mid, tid, name, desc, 8, expr, fmt, 0, folder))
    rels = [
        # Vendas->Cliente muitos-um bidirecional; Vendas->Produto muitos-muitos;
        # Vendas->Calendário muitos-um normal
        (200, 1, 11, 2, 2, 20, 1, 2),
        (201, 1, 12, 2, 4, 40, 2, 1),
        (202, 1, 13, 2, 3, 30, 1, 1),
    ]
    for rid, ft, fc, fcard, tt, tc, tcard, cross in rels:
        c.execute("""INSERT INTO [Relationship] (ID,ModelID,Name,IsActive,Type,
          CrossFilteringBehavior,FromTableID,FromColumnID,FromCardinality,
          ToTableID,ToColumnID,ToCardinality) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                  (rid, 1, 'rel-%d' % rid, 1, 1, cross, ft, fc, fcard, tt, tc, tcard))
    c.execute("INSERT INTO [Role] VALUES (300,1,'Vendedor',NULL,2)")
    c.execute("INSERT INTO [Role] VALUES (301,1,'SemFiltro',NULL,2)")
    c.execute("""INSERT INTO [TablePermission] VALUES
      (400,300,2,'Cliente[Estado] = "SP"',2)""")
    c.execute("""INSERT INTO [Partition] VALUES
      (500,1,'Vendas',NULL,NULL,'let Fonte = Sql.Database("srv","dw") in Fonte',1,4,0,NULL)""")
    c.execute("""INSERT INTO [Partition] VALUES
      (501,2,'Cliente',NULL,NULL,'let Fonte = Excel.Workbook(File.Contents("c.xlsx")) in Fonte',1,4,0,NULL)""")
    # Enche um pouco para o SQLite ter várias páginas e overflow de expressão longa
    c.execute("UPDATE [Measure] SET Expression=? WHERE ID=106",
              ('COUNTROWS(Vendas) /* ' + 'x' * 9000 + ' */',))
    db.commit()
    db.close()
    return open(path, 'rb').read()

def xpress8_literal(data):
    """Encoder Xpress8 só com literais (válido; flags 0 + padding 1)."""
    out = bytearray()
    for i in range(0, len(data), 60000):
        chunk = data[i:i + 60000]
        body = bytearray()
        for j in range(0, len(chunk), 32):
            part = chunk[j:j + 32]
            flags = (1 << (32 - len(part))) - 1 if len(part) < 32 else 0
            body += struct.pack('<I', flags) + part
        if len(body) >= len(chunk):  # stored
            out += struct.pack('<HH', len(chunk), len(chunk)) + chunk
        else:
            out += struct.pack('<HH', len(chunk), len(body)) + body
    return bytes(out)

def build_abf(metadata, apply_compression=False, filler=b''):
    """ABF: header 4KB + arquivos(+CRC) + padding + VirtualDirectory."""
    files = [  # (caminho lógico, conteúdo)
        (r'\\?\C:\modelo\{guid}.db\metadata.sqlitedb', metadata),
        (r'\\?\C:\modelo\{guid}.db\0.CryptKey.bin', b'\x01\x02\x03\x04' * 16),
    ]
    if filler:
        files.append((r'\\?\C:\modelo\{guid}.db\Vendas (1).tbl\dados.idf', filler))
    stored = []
    for i, (path, content) in enumerate(files):
        body = xpress8_literal(content) if apply_compression else content
        stored.append((path, 'storage-%d' % i, body, len(content)))
    # BackupLog (último arquivo)
    log_xml = ('<BackupLog><FileGroups><FileGroup><Class>0</Class><ID>1</ID>'
               '<Name>db</Name><PersistLocationPath>\\\\?\\C:\\modelo\\{guid}.db</PersistLocationPath>'
               '<FileList>' + ''.join(
                   '<BackupFile><Path>%s</Path><StoragePath>%s</StoragePath>'
                   '<Size>%d</Size></BackupFile>' % (p, s, len(b))
                   for p, s, b, _ in stored) +
               '</FileList></FileGroup></FileGroups></BackupLog>')
    log_bytes = b'\xff\xfe' + log_xml.encode('utf-16le')
    stored.append((r'\\?\C:\modelo\BackupLog.xml', 'storage-log', log_bytes, len(log_bytes)))

    body = bytearray()
    entries = []
    offset = 4096
    for path, storage, content, _ in stored:
        entries.append((storage, offset, len(content) + 4))  # +CRC
        body += content + b'\xde\xad\xbe\xef'
        offset += len(content) + 4
    while offset % 4096:
        body += b'\0'; offset += 1
    vd_xml = ('<VirtualDirectory>' + ''.join(
        '<BackupFile><Path>%s</Path><Size>%d</Size><m_cbOffsetHeader>%d</m_cbOffsetHeader>'
        '<Delete>false</Delete></BackupFile>' % (s, size, off)
        for s, off, size in entries) + '</VirtualDirectory>')
    vd = vd_xml.encode('utf-8')
    header_xml = ('<BackupLog><BackupRestoreSyncVersion>140</BackupRestoreSyncVersion>'
                  '<Fault>false</Fault><faultcode>0</faultcode>'
                  '<ErrorCode>true</ErrorCode><EncryptionFlag>false</EncryptionFlag>'
                  '<ApplyCompression>%s</ApplyCompression>'
                  '<m_cbOffsetHeader>%d</m_cbOffsetHeader><DataSize>%d</DataSize>'
                  '<Files>%d</Files><m_cbOffsetData>4096</m_cbOffsetData></BackupLog>'
                  % ('true' if apply_compression else 'false', offset, len(vd), len(entries)))
    sig = b'\xff\xfe' + 'STREAM_STORAGE_SIGNATURE_)!@#$%^&*('.encode('utf-16le')
    assert len(sig) == 72, len(sig)
    page = sig + header_xml.encode('utf-16le')
    page = page + b'\0' * (4096 - len(page))
    return page + bytes(body) + vd

def layout():
    def vc(t, x, y, fields):
        return {'x': x, 'y': y, 'width': 200, 'height': 100,
                'config': json.dumps({'singleVisual': {'visualType': t,
                    'prototypeQuery': {'Select': [
                        {'Name': f, 'Measure': {}} if f.startswith('*')
                        else {'Name': f} for f in fields]}}})}
    lay = {'sections': [{'displayName': 'Resumo', 'width': 1280, 'height': 720,
            'config': '{}', 'visualContainers': [
                vc('card', 20, 20, ['*Vendas.Total Vendas']),
                vc('slicer', 20, 140, ['Calendário.Ano']),
                vc('tableEx', 240, 20, ['Cliente.Nome', 'Vendas.CPF']),
            ]}], 'config': '{}'}
    return json.dumps(lay)

def pbix(path, dm):
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_STORED) as z:
        z.writestr('Report/Layout', layout())
        z.writestr('DataModel', dm)

def main():
    metadata = build_metadata(os.path.join(OUT, 'metadata.sqlitedb'))
    print('metadata.sqlitedb', len(metadata), 'bytes')
    # filler grande p/ exercitar vários chunks e o caminho de intervalos (>256MB não;
    # aqui só vários chunks) — padrão repetitivo comprime bem
    filler = (b'Vendas Cliente Produto Calendario ' * 20000)  # ~680KB
    abf = build_abf(metadata, filler=filler)
    abf_x8 = build_abf(metadata, apply_compression=True)
    open(os.path.join(OUT, 'abf-cru.dm'), 'wb').write(abf)
    open(os.path.join(OUT, 'abf-x8.dm'), 'wb').write(abf_x8)
    open(os.path.join(OUT, 'abf.bin'), 'wb').write(abf)
    subprocess.run([X9, 'encstream', os.path.join(OUT, 'abf.bin'),
                    os.path.join(OUT, 'single.dm'), '65536'], check=True)
    # chunks de 65536: total = ceil(len/65536); prefixo 1x2, main 2x resto/2
    total = (len(abf) + 65535) // 65536
    rest = total - 2
    assert rest % 2 == 0, total
    subprocess.run([X9, 'encmt', os.path.join(OUT, 'abf.bin'),
                    os.path.join(OUT, 'mt.dm'), '65536', '1', '2', '2'], check=True)
    single = open(os.path.join(OUT, 'single.dm'), 'rb').read()
    mt = open(os.path.join(OUT, 'mt.dm'), 'rb').read()
    pbix(os.path.join(OUT, 'single.pbix'), single)
    pbix(os.path.join(OUT, 'mt.pbix'), mt)
    pbix(os.path.join(OUT, 'cru.pbix'), abf)
    pbix(os.path.join(OUT, 'x8.pbix'), abf_x8)
    pbix(os.path.join(OUT, 'truncado.pbix'), single[:len(single) // 2])
    bad = bytearray(single); bad[200] ^= 0xFF; bad[201] ^= 0xFF
    pbix(os.path.join(OUT, 'corrompido.pbix'), bytes(bad))
    print('vetores em', OUT, 'abf', len(abf), 'single', len(single), 'mt', len(mt))

if __name__ == '__main__':
    main()
