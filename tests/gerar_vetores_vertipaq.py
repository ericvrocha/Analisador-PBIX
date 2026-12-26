#!/usr/bin/env python3
"""Vetor sintético VertiPaq: .pbix com ABF cru contendo dicionários e
segmentos .idf/.idfmeta construídos à mão, com valores conhecidos.

Tabela Vendas, 10 linhas:
  Valor   (double, hash numérico)  [10.5, 20.0, 10.5, null, 30.25, 20.0, 10.5, 40.0, 20.0, 10.5]
  Cliente (texto, hash, página crua) [Ana, Bruno, Ana, Ana, null, Bruno, Carla, Ana, Bruno, Ana]
  Qtd     (int64, value encoding)  [1, 2, 3, 1, 2, 3, 1, 2, 3, null]  (BaseId=-3, Magnitude=1)
  RowNumber (123-style)            0..9
Uso: python3 tests/gerar_vetores_vertipaq.py [dir-saida]
"""
import json, os, sqlite3, struct, sys, zipfile

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/vetores-vertipaq'
os.makedirs(OUT, exist_ok=True)

def idfmeta(records, sub, min_id, max_id, rows, has_nulls, count_bp):
    b = b'<1:CP\0' + struct.pack('<Q', 1)
    b += b'<1:CS\0' + struct.pack('<QQI', records, 1, 0xABA5A)
    b += struct.pack('<IQQQI', sub, 10, 0, 0, 0) + b'\0'
    b += b'<1:SS\0' + struct.pack('<QIIIqQBQQ', 0, min_id, max_id, 2, -1,
                                  rows, 1 if has_nulls else 0, 0, 0)
    b += b'SS:1>\0' + b'\1'
    b += b'<1:CS\0' + struct.pack('<QQ', count_bp, 0) + b'\0' + b'CS:1>\0'
    b += b'CS:1>\0' + b'CP:1>\0'
    return b

WIDTH_CLASS = {1: 0xABA37, 2: 0xABA38, 3: 0xABA39, 4: 0xABA3A}

def idf(ids, has_nulls):
    """Híbrido: 1ª metade RLE (runs), resto bit-packing. ids: data_ids."""
    base = 2 if has_nulls else min(ids)
    half = len(ids) // 2
    entries, i = [], 0
    while i < half:
        j = i
        while j < half and ids[j] == ids[i]:
            j += 1
        entries.append((ids[i], j - i)); i = j
    packed = ids[half:]
    entries.append(((0xFFFFFFFF - 0) & 0xFFFFFFFF, len(packed)))  # marcador, offset 0
    raws = [v - base for v in packed]
    width = max(1, max(raws).bit_length()) if raws else 1
    per = 64 // width
    words = []
    for k in range(0, len(raws), per):
        w = 0
        for n, r in enumerate(raws[k:k + per]):
            w |= r << (n * width)
        words.append(w)
    b = struct.pack('<Q', len(entries))
    for dv, rep in entries:
        b += struct.pack('<II', dv, rep)
    b += struct.pack('<Q', len(words))
    for w in words:
        b += struct.pack('<Q', w)
    meta = idfmeta(len(ids), WIDTH_CLASS[width], min(i for i in ids if i != 2),
                   max(ids), len(ids), has_nulls, len(packed))
    return b, meta

def dict_numeric(values, tipo):
    # tipo 0=int64 (elem 4), 1=float64 (elem 8)
    b = struct.pack('<iIIIIIq', tipo, 0xFFFFFFFF, 8, 64, 6, 0, -1)[:28]
    b += struct.pack('<QI', len(values), 8 if tipo == 1 else 4)
    for v in values:
        b += struct.pack('<d', v) if tipo == 1 else struct.pack('<i', v)
    return b

def dict_string(strings):
    b = struct.pack('<iIIIIIq', 2, 1, 8, 64, 6, 0, -1)[:28]
    longest = max(len(s) for s in strings)
    b += struct.pack('<QBQQ', len(strings), 1, longest, 1)
    buffer = b''.join(s.encode('utf-16le') + b'\0\0' for s in strings)
    used = len(buffer) // 2
    b += struct.pack('<QBQQB', 0, 0, 0, len(strings), 0)  # máscara,nulos,início,qtde,comprimida
    b += struct.pack('<I', 0xAABBCCDD)
    b += struct.pack('<QQQ', 0, used, len(buffer)) + buffer
    b += struct.pack('<I', 0xABCDABCD)
    b += struct.pack('<QI', len(strings), 8)
    off = 0
    for s in strings:
        b += struct.pack('<II', off, 0); off += len(s) + 1
    return b

# colunas: (id, nome, datatype, type, dict_bytes|None, ds_type, base, magnitude, ids, has_nulls)
VALOR_DICT = [10.5, 20.0, 30.25, 40.0]
VALOR_IDS = [3, 4, 3, 2, 5, 4, 3, 6, 4, 3]
CLIENTE_DICT = ['Ana', 'Bruno', 'Carla']
CLIENTE_IDS = [3, 4, 3, 3, 2, 4, 5, 3, 4, 3]
QTD_IDS = [4, 5, 6, 4, 5, 6, 4, 5, 6, 2]  # valor = id-3
COLS = [
    (10, 'Valor', 8, 1, dict_numeric(VALOR_DICT, 1), 1, 2, 0.0, VALOR_IDS, True),
    (11, 'Cliente', 2, 1, dict_string(CLIENTE_DICT), 1, 2, 0.0, CLIENTE_IDS, True),
    (12, 'Qtd', 6, 1, None, 2, -3, 1.0, QTD_IDS, True),
    (13, 'RowNumber-xyz', 6, 3, None, 2, -3, 1.0, list(range(3, 13)), False),
]

def build_metadata(path, files):
    if os.path.exists(path):
        os.remove(path)
    db = sqlite3.connect(path); c = db.cursor()
    c.executescript("""
    CREATE TABLE [Table] (ID INTEGER PRIMARY KEY, Name TEXT, DataCategory TEXT,
      IsHidden INTEGER, SystemFlags INTEGER);
    CREATE TABLE [Column] (ID INTEGER PRIMARY KEY, TableID INTEGER,
      ExplicitName TEXT, InferredName TEXT, ExplicitDataType INTEGER,
      InferredDataType INTEGER, IsHidden INTEGER, SummarizeBy INTEGER,
      ColumnStorageID INTEGER, Type INTEGER, Expression TEXT,
      FormatString TEXT, DisplayFolder TEXT, Description TEXT);
    CREATE TABLE [Measure] (ID INTEGER PRIMARY KEY, TableID INTEGER, Name TEXT,
      Expression TEXT, FormatString TEXT, DisplayFolder TEXT, Description TEXT, IsHidden INTEGER);
    CREATE TABLE [Relationship] (ID INTEGER PRIMARY KEY, FromTableID INTEGER,
      FromColumnID INTEGER, ToTableID INTEGER, ToColumnID INTEGER,
      FromCardinality INTEGER, ToCardinality INTEGER,
      CrossFilteringBehavior INTEGER, IsActive INTEGER);
    CREATE TABLE [Role] (ID INTEGER PRIMARY KEY, Name TEXT);
    CREATE TABLE [TablePermission] (ID INTEGER PRIMARY KEY, RoleID INTEGER,
      TableID INTEGER, FilterExpression TEXT, MetadataPermission INTEGER);
    CREATE TABLE [Partition] (ID INTEGER PRIMARY KEY, TableID INTEGER, Name TEXT,
      QueryDefinition TEXT);
    CREATE TABLE [RefreshPolicy] (ID INTEGER PRIMARY KEY, TableID INTEGER);
    CREATE TABLE [Annotation] (ID INTEGER PRIMARY KEY, ObjectType INTEGER,
      ObjectID INTEGER, Name TEXT, Value TEXT);
    CREATE TABLE [ColumnStorage] (ID INTEGER PRIMARY KEY, ColumnID INTEGER,
      DictionaryStorageID INTEGER, Statistics_DistinctStates INTEGER,
      Statistics_RowCount INTEGER, Statistics_HasNulls INTEGER,
      Statistics_MinDataID INTEGER, Statistics_MaxDataID INTEGER,
      Statistics_OriginalMinSegmentDataID INTEGER);
    CREATE TABLE [DictionaryStorage] (ID INTEGER PRIMARY KEY, Type INTEGER,
      BaseId INTEGER, Magnitude REAL, LastId INTEGER, DataType INTEGER,
      StorageFileID INTEGER);
    CREATE TABLE [StorageFile] (ID INTEGER PRIMARY KEY, StorageFolderID INTEGER,
      FileName TEXT);
    CREATE TABLE [StorageFolder] (ID INTEGER PRIMARY KEY, Path TEXT);
    CREATE TABLE [ColumnPartitionStorage] (ID INTEGER PRIMARY KEY,
      ColumnStorageID INTEGER, PartitionStorageID INTEGER,
      SegmentStorageID INTEGER, StorageFileID INTEGER);
    CREATE TABLE [SegmentStorage] (ID INTEGER PRIMARY KEY,
      ColumnPartitionStorageID INTEGER, SegmentCount INTEGER, StorageFileID INTEGER);
    CREATE TABLE [AttributeHierarchy] (ID INTEGER PRIMARY KEY, ColumnID INTEGER,
      AttributeHierarchyStorageID INTEGER);
    CREATE TABLE [AttributeHierarchyStorage] (ID INTEGER PRIMARY KEY,
      StorageFileID INTEGER);
    """)
    c.execute("INSERT INTO [Table] VALUES (1,'Vendas',NULL,0,0)")
    c.execute("INSERT INTO [StorageFolder] VALUES (1,'Vendas (1).tbl')")
    c.execute("INSERT INTO [StorageFolder] VALUES (2,'Vendas (1).tbl\\1.prt')")
    sf = 100
    for cid, nome, dt, typ, dict_b, ds_type, base, mag, ids, has_nulls in COLS:
        cs_id, ds_id = cid * 10, cid * 10 + 1
        dict_sf = 0
        if dict_b is not None:
            sf += 1; dict_sf = sf
            fname = '100.Vendas (1).%s (%d).dictionary' % (nome, cid)
            c.execute("INSERT INTO [StorageFile] VALUES (?,?,?)", (sf, 1, fname))
            files.append(('Vendas (1).tbl\\' + fname, dict_b))
        if typ == 3:  # RowNumber 123-style
            idf_b = struct.pack('<Q', 1) + struct.pack('<II', 0xFFFFFFFF, len(ids))
            idf_b += struct.pack('<Q', 0)
            meta_b = idfmeta(len(ids), 0xABA5B, 3, 12, len(ids), False, len(ids))
        else:
            idf_b, meta_b = idf(ids, has_nulls)
        sf += 1; idf_sf = sf
        fname = '100.Vendas (1).%s (%d).0.idf' % (nome, cid)
        c.execute("INSERT INTO [StorageFile] VALUES (?,?,?)", (sf, 2, fname))
        files.append(('Vendas (1).tbl\\1.prt\\' + fname, idf_b))
        sf += 1; meta_sf = sf
        fname = '100.Vendas (1).%s (%d).0.idfmeta' % (nome, cid)
        c.execute("INSERT INTO [StorageFile] VALUES (?,?,?)", (sf, 2, fname))
        files.append(('Vendas (1).tbl\\1.prt\\' + fname, meta_b))
        c.execute("INSERT INTO [Column] VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (cid, 1, nome, None, dt, dt, 0, 2, cs_id, typ, None, None, None, None))
        distinct = len(set(i for i in ids if i != 2))
        c.execute("INSERT INTO [ColumnStorage] VALUES (?,?,?,?,?,?,?,?,?)",
                  (cs_id, cid, ds_id, distinct, len(ids), 1 if has_nulls else 0,
                   min(i for i in ids if i != 2), max(ids), 2))
        c.execute("INSERT INTO [DictionaryStorage] VALUES (?,?,?,?,?,?,?)",
                  (ds_id, ds_type, base, mag, max(ids), dt, dict_sf))
        cp_id, ss_id = cid * 10 + 2, cid * 10 + 3
        c.execute("INSERT INTO [ColumnPartitionStorage] VALUES (?,?,?,?,?)",
                  (cp_id, cs_id, 1, ss_id, idf_sf))
        c.execute("INSERT INTO [SegmentStorage] VALUES (?,?,?,?)",
                  (ss_id, cp_id, 1, meta_sf))
    c.execute("INSERT INTO [Measure] VALUES (100,1,'Total','SUM(Vendas[Valor])',NULL,NULL,NULL,0)")
    c.execute("INSERT INTO [Partition] VALUES (500,1,'Vendas','let Fonte = 1 in Fonte')")
    db.commit(); db.close()
    return open(path, 'rb').read()

def build_abf(files):
    stored = [(r'\\?\C:\modelo\{guid}.db\\' + p, 'storage-%d' % i, b)
              for i, (p, b) in enumerate(files)]
    log_xml = ('<BackupLog><FileGroups><FileGroup><FileList>' + ''.join(
        '<BackupFile><Path>%s</Path><StoragePath>%s</StoragePath><Size>%d</Size></BackupFile>'
        % (p, s, len(b)) for p, s, b in stored) +
        '</FileList></FileGroup></FileGroups></BackupLog>')
    log_bytes = b'\xff\xfe' + log_xml.encode('utf-16le')
    stored.append((r'\\?\C:\modelo\BackupLog.xml', 'storage-log', log_bytes))
    body, entries, offset = bytearray(), [], 4096
    for path, storage, content in stored:
        entries.append((storage, offset, len(content) + 4))
        body += content + b'\xde\xad\xbe\xef'
        offset += len(content) + 4
    while offset % 4096:
        body += b'\0'; offset += 1
    vd = ('<VirtualDirectory>' + ''.join(
        '<BackupFile><Path>%s</Path><Size>%d</Size><m_cbOffsetHeader>%d</m_cbOffsetHeader></BackupFile>'
        % (s, size, off) for s, off, size in entries) + '</VirtualDirectory>').encode()
    header_xml = ('<BackupLog><ErrorCode>true</ErrorCode>'
                  '<ApplyCompression>false</ApplyCompression>'
                  '<m_cbOffsetHeader>%d</m_cbOffsetHeader><DataSize>%d</DataSize></BackupLog>'
                  % (offset, len(vd)))
    sig = b'\xff\xfe' + 'STREAM_STORAGE_SIGNATURE_)!@#$%^&*('.encode('utf-16le')
    page = sig + header_xml.encode('utf-16le')
    page += b'\0' * (4096 - len(page))
    return page + bytes(body) + vd

def main():
    files = []
    metadata = build_metadata(os.path.join(OUT, 'metadata.sqlitedb'), files)
    files.insert(0, ('metadata.sqlitedb', metadata))
    abf = build_abf(files)
    layout = json.dumps({'sections': [{'displayName': 'Resumo', 'width': 1280,
        'height': 720, 'config': '{}', 'visualContainers': []}]})
    with zipfile.ZipFile(os.path.join(OUT, 'vertipaq.pbix'), 'w',
                         zipfile.ZIP_STORED) as z:
        z.writestr('Report/Layout', layout)
        z.writestr('DataModel', abf)
    print('vetor vertipaq em', OUT, 'abf', len(abf), 'arquivos internos', len(files))

if __name__ == '__main__':
    main()
