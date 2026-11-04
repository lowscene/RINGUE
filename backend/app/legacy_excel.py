from datetime import date
from fastapi import HTTPException
import re, json
# Importação: prévia sem gravar; confirmação explícita, transação e proteção contra reimportação.
LEGACY_COLUMNS = ['PROP.','CLIENTE','DESCRIÇÃO DO LOCAL','DATA','RAZÃO SOCIAL','C.N.P.J.','INSC. ESTADUAL','CONTATO','RUA - AVENIDA - ESTRADA - TRAVESSA ...','NÚMERO','COMPLEMENTO','BAIRRO','CIDADE','EST.','C.E.P.','E-MAIL','TELEFONE','SERVIÇOS','CUPIM: LOCAIS DE APLICAÇÃO','AGENCIADOR','PREÇO (R$)','FORMA DE PAGAMENTO (R$)','TIPO DE PAGAMENTO','ORDEM DE SERVIÇO FEEMA','Nº N. FISCAL / RECIBO','OBSERVAÇÕES PARA ORDEM DE SERVIÇO 1','OBSERVAÇÕES PARA ORDEM DE SERVIÇO 2','OBSERVAÇÕES PARA ORDEM DE SERVIÇO 3','OBSERVAÇÕES OCULTAS','POSIÇÃO','DIAS DE CONTRATO','FALTA / ULTRAPASSOU']
def clean(v):
    if v is None: return ''
    return str(v).strip()
def norm(v):
    return re.sub(r'\s+', ' ', clean(v)).casefold()
def parse_sheet(content):
    from openpyxl import load_workbook
    from io import BytesIO
    if len(content)>25_000_000: raise HTTPException(413,'Planilha muito grande (limite 25 MB)')
    try: book=load_workbook(BytesIO(content),read_only=True,data_only=True)
    except Exception: raise HTTPException(400,'Arquivo Excel inválido')
    sheet=book.active
    headers=next(sheet.iter_rows(min_row=6,max_row=6,values_only=True),())
    if clean(headers[1] if len(headers)>1 else '')!='CLIENTE' or clean(headers[5] if len(headers)>5 else '')!='C.N.P.J.':
        raise HTTPException(400,'Formato não reconhecido: esperadas as colunas da planilha SISTEMA GERAL na linha 6')
    records=[]; invalid=[]; seen=set()
    for line,row in enumerate(sheet.iter_rows(min_row=7,values_only=True),7):
        v=list(row)+[None]*max(0,32-len(row)); name=clean(v[1]); address=' '.join(x for x in (clean(v[8]),clean(v[9])) if x)
        if not name:
            if any(clean(x) for x in v[:17]): invalid.append({'linha':line,'motivo':'Nome ausente'})
            continue
        # Mesmo CNPJ pode possuir várias unidades: não usar CNPJ isoladamente.
        key=(norm(v[0]),norm(name),norm(address),norm(v[12])) if clean(v[0]) else ('',norm(name),norm(address),norm(v[12]))
        if key in seen:
            invalid.append({'linha':line,'motivo':'Registro repetido na planilha'});continue
        seen.add(key)
        extra={LEGACY_COLUMNS[i]: (v[i].isoformat() if hasattr(v[i],'isoformat') else str(v[i])) for i in range(32) if i not in (0,1,2,3,4,5,6,7,8,9,10,11,15,16) and v[i] is not None and clean(v[i])}
        # Endereço estruturado preservado no histórico; endereço principal fica legível.
        extra.update({'Número':clean(v[9]),'Cidade':clean(v[12]),'UF':clean(v[13]),'CEP':clean(v[14])})
        dt=v[3].date() if hasattr(v[3],'date') else (v[3] if isinstance(v[3],date) else None)
        records.append({'numero_contrato':clean(v[0])[:80] or None,'nome':name[:180],'tipo_estabelecimento':clean(v[2])[:120] or None,'data_cadastro':dt,'razao_social':clean(v[4])[:300] or None,'cnpj':clean(v[5])[:30] or None,'inscricao_estadual':clean(v[6])[:60] or None,'nome_contato':clean(v[7])[:180] or None,'endereco':address[:350],'bairro':clean(v[11])[:120] or None,'complemento':clean(v[10])[:180] or None,'email':clean(v[15])[:180] or None,'telefone':clean(v[16])[:80],'dados_legados':json.dumps(extra,ensure_ascii=False),'_linha':line})
    book.close()
    return records,invalid

