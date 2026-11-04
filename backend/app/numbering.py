import json
from sqlalchemy import func
from .models import Cliente, NumeracaoCliente


def preparar_numeracao(db):
    contador = db.get(NumeracaoCliente, 1)
    if contador is None:
        contador = NumeracaoCliente(id=1, ultimo_numero=0)
        db.add(contador)
        db.flush()
    contador = db.query(NumeracaoCliente).filter_by(id=1).with_for_update().one()
    contador.ultimo_numero = max(contador.ultimo_numero, db.query(func.max(Cliente.numero_cliente)).scalar() or 0)
    for cliente in db.query(Cliente).filter(Cliente.numero_cliente.is_(None)).order_by(Cliente.id).all():
        atribuir_numero(cliente, contador)
    return contador


def atribuir_numero(cliente, contador):
    if cliente.numero_contrato:
        try:
            extras = json.loads(cliente.dados_legados or '{}')
        except (ValueError, TypeError):
            extras = {'Dados anteriores': cliente.dados_legados}
        if not isinstance(extras, dict):
            extras = {'Dados anteriores': extras}
        extras['Número do contrato anterior'] = cliente.numero_contrato
        cliente.dados_legados = json.dumps(extras, ensure_ascii=False)
    contador.ultimo_numero += 1
    cliente.numero_cliente = contador.ultimo_numero
    cliente.numero_contrato = f'{cliente.numero_cliente:03d}'
