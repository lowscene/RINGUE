"""Migração única e explícita da planilha para o banco MySQL.
Uso: python -m app.migrate_excel [--confirmar-substituicao]
Sem a flag, só analisa; com a flag, substitui clientes E serviços ligados a eles.
"""
import argparse
from pathlib import Path
from sqlalchemy import func
from .database import SessionLocal
from .models import Cliente, Servico
from .main import startup_migrations
from .numbering import preparar_numeracao
from .legacy_excel import parse_sheet


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--confirmar-substituicao',action='store_true')
    args=ap.parse_args()
    file=Path(__file__).resolve().parent / 'data' / 'SISTEMA GERAL.xlsx'
    if not file.exists():
        raise SystemExit(f'ERRO: planilha não encontrada em {file}')
    rows, issues=parse_sheet(file.read_bytes())
    print(f'Planilha: {len(rows)} clientes válidos, {len(issues)} linhas para revisão')
    for issue in issues[:10]: print('Revisar:',issue)
    if not rows: raise SystemExit('Nenhum cliente válido; nada alterado')
    startup_migrations()
    with SessionLocal() as db:
        count=db.query(func.count(Cliente.id)).scalar()
        services=db.query(func.count(Servico.id)).scalar()
        print(f'Banco atual: {count} clientes, {services} serviços vinculados')
        if not args.confirmar_substituicao:
            print('PRÉVIA APENAS. Nenhuma alteração realizada.')
            print('ATENÇÃO: substituir também apagará os serviços existentes vinculados aos clientes.')
            return
        try:
            # DELETE de serviços primeiro para evitar conflitos de chaves estrangeiras.
            db.query(Servico).delete(synchronize_session=False)
            db.query(Cliente).delete(synchronize_session=False)
            for i in range(0,len(rows),500):
                batch=[{k:v for k,v in r.items() if k!='_linha'} for r in rows[i:i+500]]
                db.bulk_insert_mappings(Cliente,batch)
            preparar_numeracao(db)
            db.commit()
            print(f'SUCESSO: {len(rows)} clientes importados. Serviços anteriores removidos.')
        except Exception:
            db.rollback()
            raise

if __name__=='__main__': main()
