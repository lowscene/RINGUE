from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from dateutil.relativedelta import relativedelta
from io import BytesIO
import json

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_, desc, func, text, inspect
from sqlalchemy.orm import Session

from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.enums import TA_CENTER

from .database import Base, engine, get_db
from .numbering import preparar_numeracao, atribuir_numero
from .models import Cliente, Servico, Contrato, CONTRACT_SERVICES, SERVICE_CATEGORIES, CONTRACT_TYPES, calcular_vencimento_contrato

app = FastAPI(title="RINGUE / Nocaute — Dedetizadora API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    # Antes restrito a localhost:5173/3000 — bloqueava o acesso caso o sistema
    # fosse aberto por IP de rede local ou domínio do servidor. Como não há
    # cookies/sessão envolvidos, liberar qualquer origem é seguro aqui.
    allow_origins=["*"],
    allow_credentials=False, allow_methods=["*"], allow_headers=["*"]
)

def startup_migrations():
    Base.metadata.create_all(bind=engine)
    insp = inspect(engine)
    tables = insp.get_table_names()
    if "servicos" in tables:
        cols = {c["name"] for c in insp.get_columns("servicos")}
        if "causa" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE servicos ADD COLUMN causa VARCHAR(20) NULL"))
        if "operador" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE servicos ADD COLUMN operador VARCHAR(40) NULL"))
        if "tipo_contrato" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE servicos ADD COLUMN tipo_contrato VARCHAR(20) NOT NULL DEFAULT 'Avulso'"))
    if "clientes" in tables:
        cols = {c["name"] for c in insp.get_columns("clientes")}
        additions = {
            "numero_cliente": "INTEGER NULL UNIQUE",
            "numero_contrato": "VARCHAR(80) NULL",
            "tipo_estabelecimento": "VARCHAR(120) NULL",
            "data_cadastro": "DATE NULL",
            "razao_social": "VARCHAR(300) NULL",
            "cnpj": "VARCHAR(30) NULL",
            "inscricao_estadual": "VARCHAR(60) NULL",
            "nome_contato": "VARCHAR(180) NULL",
            "bairro": "VARCHAR(120) NULL",
            "cidade": "VARCHAR(120) NULL",
            "complemento": "VARCHAR(180) NULL",
            "email": "VARCHAR(180) NULL",
            "dados_legados": "TEXT NULL",
        }
        with engine.begin() as conn:
            for name, definition in additions.items():
                if name not in cols:
                    conn.execute(text(f"ALTER TABLE clientes ADD COLUMN {name} {definition}"))
    with Session(bind=engine) as db:
        preparar_numeracao(db)
        db.commit()

@app.on_event("startup")
def startup():
    startup_migrations()
    # Dados existentes nunca devem ser apagados automaticamente.

class ClienteIn(BaseModel):
    numero_contrato: str | None = None
    nome: str = Field(min_length=1, max_length=180)
    tipo_estabelecimento: str | None = None
    data_cadastro: date | None = None
    razao_social: str | None = None
    cnpj: str | None = None
    inscricao_estadual: str | None = None
    nome_contato: str | None = None
    endereco: str = Field(default="", max_length=350)
    bairro: str | None = None
    cidade: str | None = Field(default=None, max_length=120)
    complemento: str | None = None
    email: str | None = None
    telefone: str = Field(default="", max_length=80)
    dados_legados: str | None = None

class ClienteOut(ClienteIn):
    id: int
    numero_cliente: int | None = None
    class Config:
        from_attributes = True

class ServicoIn(BaseModel):
    categoria: str
    tipo_servico: str
    data_agendamento: date
    horario: str | None = None
    status: str = "Agendado"
    valor: float | None = None
    observacoes: str | None = None
    operador: str | None = None
    tipo_contrato: str = "Avulso"
    causa: str | None = None

class ServicoOut(ServicoIn):
    id: int
    cliente_id: int
    data_vencimento: date | None = None
    class Config:
        from_attributes = True

class ContratoIn(BaseModel):
    servicos: dict[str, list[str]]
    data_inicio: date
    periodo_meses: int

class ContratoOut(ContratoIn):
    id: int
    cliente_id: int
    data_vencimento: date
    model_config = {"from_attributes": True}

@app.put("/api/clientes/{cliente_id}/contrato", response_model=ContratoOut)
def salvar_contrato(cliente_id: int, data: ContratoIn, db: Session = Depends(get_db)):
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(404, "Cliente não encontrado")
    if data.periodo_meses not in (3, 6):
        raise HTTPException(400, "O período deve ser de 3 ou 6 meses")
    if not data.servicos or any(
        categoria not in CONTRACT_SERVICES or not tipos or len(tipos) != len(set(tipos))
        or any(tipo not in CONTRACT_SERVICES[categoria] for tipo in tipos)
        for categoria, tipos in data.servicos.items()
    ):
        raise HTTPException(400, "Selecione pelo menos um serviço válido por categoria")
    contrato = cliente.contrato
    if contrato is None:
        contrato = Contrato(cliente_id=cliente_id)
        db.add(contrato)
    for campo, valor in data.model_dump().items():
        setattr(contrato, campo, valor)
    db.commit()
    db.refresh(contrato)
    return contrato


class ServicoUpdate(BaseModel):
    operador: str = Field(min_length=1, max_length=120)


@app.get("/api/health")
def health(): return {"status": "ok"}

@app.get("/api/catalogo")
def catalogo(): return SERVICE_CATEGORIES

@app.get("/api/tipos-contrato")
def tipos_contrato(): return CONTRACT_TYPES


@app.get("/api/clientes/letras")
def contar_clientes_por_letra(db: Session = Depends(get_db)):
    # Calculado no banco, sem transferir os registros para o navegador.
    counts = dict(db.query(func.upper(func.left(Cliente.nome, 1)), func.count(Cliente.id)).group_by(func.upper(func.left(Cliente.nome, 1))).all())
    return {"counts": {chr(i): int(counts.get(chr(i), 0)) for i in range(65, 91)}}

@app.get("/api/clientes")
def listar_clientes(q: str = Query(""), letter: str = Query("", max_length=1), limit: int = Query(200, ge=1, le=20000), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    query = db.query(Cliente)
    q = q.strip()
    if q:
        term = f"%{q}%"
        query = query.filter(or_(
            Cliente.nome.like(term), Cliente.numero_contrato.like(term), Cliente.telefone.like(term), Cliente.endereco.like(term),
            Cliente.bairro.like(term), Cliente.cnpj.like(term), Cliente.razao_social.like(term),
            Cliente.nome_contato.like(term), Cliente.email.like(term)
        ))
    if letter:
        if letter.upper() not in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
            raise HTTPException(400, "Letra inválida")
        query = query.filter(func.upper(Cliente.nome).like(letter.upper() + "%"))
    total = query.count()
    clientes = query.order_by(Cliente.nome.asc(), Cliente.id.asc()).offset(offset).limit(limit).all()
    return {"items": [ClienteOut.model_validate(c).model_dump() for c in clientes], "total": total}

@app.post("/api/clientes", response_model=ClienteOut)
def criar_cliente(data: ClienteIn, db: Session = Depends(get_db)):
    c = Cliente(**data.model_dump())
    contador = preparar_numeracao(db)
    atribuir_numero(c, contador)
    db.add(c); db.commit(); db.refresh(c)
    return c

@app.get("/api/clientes/{cliente_id}")
def obter_cliente(cliente_id: int, db: Session = Depends(get_db)):
    c = db.get(Cliente, cliente_id)
    if not c: raise HTTPException(404, "Cliente não encontrado")
    servicos = db.query(Servico).filter(Servico.cliente_id == cliente_id).order_by(desc(Servico.data_agendamento), desc(Servico.id)).all()
    return {"cliente": ClienteOut.model_validate(c), "servicos": [ServicoOut.model_validate(s) for s in servicos], "contrato": ContratoOut.model_validate(c.contrato) if c.contrato else None}

@app.put("/api/clientes/{cliente_id}", response_model=ClienteOut)
def editar_cliente(cliente_id: int, data: ClienteIn, db: Session = Depends(get_db)):
    c = db.get(Cliente, cliente_id)
    if not c: raise HTTPException(404, "Cliente não encontrado")
    for k, v in data.model_dump(exclude={"numero_contrato"}).items(): setattr(c, k, v)
    db.commit(); db.refresh(c)
    return c

@app.delete("/api/clientes/{cliente_id}")
def excluir_cliente(cliente_id: int, db: Session = Depends(get_db)):
    c = db.get(Cliente, cliente_id)
    if not c: raise HTTPException(404, "Cliente não encontrado")
    db.delete(c); db.commit()
    return {"ok": True}

@app.post("/api/clientes/{cliente_id}/servicos", response_model=ServicoOut)
def criar_servico(cliente_id: int, data: ServicoIn, db: Session = Depends(get_db)):
    if not db.get(Cliente, cliente_id): raise HTTPException(404, "Cliente não encontrado")
    if data.categoria not in SERVICE_CATEGORIES or data.tipo_servico not in SERVICE_CATEGORIES[data.categoria]:
        raise HTTPException(400, "Tipo de serviço inválido para a categoria")
    if data.causa not in ("Reforço", "Contrato"):
        raise HTTPException(400, "Selecione a causa: Reforço ou Contrato")
    if data.tipo_contrato not in CONTRACT_TYPES:
        raise HTTPException(400, "Tipo de contrato inválido")
    if data.categoria == "Dedetização" and data.operador not in ("Operador 19", "Operador 15"):
        raise HTTPException(400, "Selecione o operador da dedetização")
    if data.categoria == "Higienização" and not data.operador:
        raise HTTPException(400, "Informe os operadores da equipe de limpeza")
    s = Servico(cliente_id=cliente_id, **data.model_dump())
    db.add(s); db.commit(); db.refresh(s)
    return s

@app.delete("/api/servicos/{servico_id}")
def excluir_servico(servico_id: int, db: Session = Depends(get_db)):
    servico = db.get(Servico, servico_id)
    if not servico:
        raise HTTPException(404, "Serviço não encontrado")
    if servico.status != "Agendado":
        raise HTTPException(400, "Somente serviços agendados podem ser apagados")
    db.delete(servico)
    db.commit()
    return {"ok": True}


@app.patch("/api/servicos/{servico_id}")
def atualizar_operadores(servico_id: int, data: ServicoUpdate, db: Session = Depends(get_db)):
    s = db.get(Servico, servico_id)
    if not s: raise HTTPException(404, "Serviço não encontrado")
    if s.categoria != "Higienização":
        raise HTTPException(400, "A lista de operadores só pode ser editada na equipe de limpeza")
    s.operador = data.operador.strip()
    db.commit(); db.refresh(s)
    return s

@app.patch("/api/servicos/{servico_id}/status")
def atualizar_status(servico_id: int, status: str, db: Session = Depends(get_db)):
    if status not in ("Agendado", "Confirmado", "Realizado", "Cancelado", "Aguardando pagamento", "Pago"):
        raise HTTPException(400, "Status de serviço inválido")
    s = db.get(Servico, servico_id)
    if not s: raise HTTPException(404, "Serviço não encontrado")
    s.status = status; db.commit(); db.refresh(s)
    return s

@app.get("/api/agenda")
def agenda(data: date | None = None, status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Servico, Cliente).join(Cliente, Cliente.id == Servico.cliente_id)
    if data: q = q.filter(Servico.data_agendamento == data)
    if status: q = q.filter(Servico.status == status)
    q = q.order_by(Servico.data_agendamento.asc(), Servico.horario.asc(), Cliente.nome.asc())
    return [{
        "id": s.id, "cliente_id": c.id, "cliente_nome": c.nome, "telefone": c.telefone,
        "endereco": c.endereco, "bairro": c.bairro, "cidade": c.cidade,
        "nome_contato": c.nome_contato, "complemento": c.complemento,
        "numero_contrato": c.numero_contrato, "categoria": s.categoria, "tipo_servico": s.tipo_servico,
        "data_agendamento": s.data_agendamento, "horario": s.horario, "status": s.status,
        "valor": float(s.valor) if s.valor is not None else None, "observacoes": s.observacoes,
        "operador": s.operador, "causa": s.causa
    } for s, c in q.all()]

@app.get("/api/dashboard")
def dashboard(periodo: str = "mes", referencia: date | None = None, db: Session = Depends(get_db)):
    referencia = referencia or datetime.now(ZoneInfo("America/Sao_Paulo")).date()
    if periodo == "semana":
        inicio = referencia - timedelta(days=referencia.weekday())
        fim = inicio + timedelta(days=7)
    elif periodo == "mes":
        inicio = referencia.replace(day=1)
        fim = inicio + relativedelta(months=1)
    elif periodo == "ano":
        inicio = referencia.replace(month=1, day=1)
        fim = inicio + relativedelta(years=1)
    else:
        raise HTTPException(400, "Período inválido")
    base = db.query(Servico).filter(Servico.data_agendamento >= inicio, Servico.data_agendamento < fim)
    ativos = base.filter(Servico.status != "Cancelado")
    total_clientes = ativos.with_entities(func.count(func.distinct(Servico.cliente_id))).scalar() or 0
    servicos = base.count()
    agendados = base.filter(Servico.status.in_(["Agendado", "Confirmado"])).count()
    realizados = base.filter(Servico.status.in_(["Realizado", "Aguardando pagamento", "Pago"])).count()
    pendentes = agendados
    reforcos = ativos.filter(Servico.causa == "Refor\u00e7o").count()
    recebido = base.filter(Servico.status == "Pago").with_entities(func.coalesce(func.sum(Servico.valor), 0)).scalar() or 0
    a_receber = ativos.filter(Servico.status != "Pago").with_entities(func.coalesce(func.sum(Servico.valor), 0)).scalar() or 0
    ticket_medio = ativos.filter(Servico.valor.isnot(None)).with_entities(func.coalesce(func.avg(Servico.valor), 0)).scalar() or 0

    # Contract expirations within the selected period.
    contratos_q = db.query(Servico, Cliente).join(Cliente, Cliente.id == Servico.cliente_id).filter(
        Servico.tipo_contrato != "Avulso"
    ).all()
    contratos_vencendo = []
    for s, c in contratos_q:
        venc = calcular_vencimento_contrato(s.data_agendamento, s.tipo_contrato)
        if not venc or c.contrato is not None:
            continue
        dias_restantes = (venc - referencia).days
        if inicio <= venc < fim:
            contratos_vencendo.append({
                "servico_id": s.id, "cliente_id": c.id, "cliente_nome": c.nome,
                "telefone": c.telefone, "nome_contato": c.nome_contato,
                "tipo_servico": s.tipo_servico, "tipo_contrato": s.tipo_contrato,
                "data_vencimento": venc.isoformat(), "dias_restantes": dias_restantes
            })
    for contrato, cliente in db.query(Contrato, Cliente).join(Cliente, Cliente.id == Contrato.cliente_id).all():
        dias = (contrato.data_vencimento - referencia).days
        if inicio <= contrato.data_vencimento < fim:
            contratos_vencendo.append({
                "contrato_id": contrato.id, "cliente_id": cliente.id, "cliente_nome": cliente.nome,
                "telefone": cliente.telefone, "nome_contato": cliente.nome_contato,
                "tipo_contrato": f"{contrato.periodo_meses} meses",
                "data_vencimento": contrato.data_vencimento.isoformat(), "dias_restantes": dias,
            })
    contratos_vencendo.sort(key=lambda x: x["dias_restantes"])

    return {
        "clientes": total_clientes, "agendados": agendados, "servicos": servicos,
        "a_receber": float(a_receber), "recebido": float(recebido), "pendentes": pendentes,
        "realizados": realizados, "reforcos": reforcos, "ticket_medio": float(ticket_medio),
        "periodo": periodo, "inicio": inicio.isoformat(), "fim": (fim - timedelta(days=1)).isoformat(),
        "contratos_vencendo": {
            "total": len(contratos_vencendo),
            "itens": contratos_vencendo
        }
    }

@app.get("/api/clientes/{cliente_id}/documento")
def documento(cliente_id: int, servico_id: int, tipo: str = "ordem", db: Session = Depends(get_db)):
    c = db.get(Cliente, cliente_id); s = db.get(Servico, servico_id)
    if not c or not s or s.cliente_id != cliente_id: raise HTTPException(404, "Cliente/serviço não encontrado")
    titulo = "ORDEM DE SERVIÇO" if tipo == "ordem" else "COMPROVANTE DE SERVIÇO"
    pdf = make_pdf(c, s, titulo)
    return StreamingResponse(pdf, media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="documento_{cliente_id}_{servico_id}.pdf"'})
