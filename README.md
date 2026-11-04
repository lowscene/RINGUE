# RINGUE — Sistema Nocaute

Aplicação web para gestão da empresa de dedetização/higienização.

## Stack
- Frontend: React + Vite
- Backend: Python + FastAPI + SQLAlchemy
- Banco: MySQL 8.4
- Excel: pandas + openpyxl + xlrd
- PDF: ReportLab
- Execução: Docker Compose

## Clientes
A tabela de clientes agora contempla:
ID interno + ID do Excel, Nome, Tipo de estabelecimento, Data do cadastro, Razão social, CNPJ, Inscrição estadual, Nome do contato, Endereço, Bairro, Complemento, E-mail e Telefone.

O ID do Excel é preservado em `id_excel`. Ele não é usado como chave primária porque o Sistema Geral contém IDs `PROP.` repetidos para diferentes endereços/clientes.

## Sistema Geral
A planilha `backend/app/data/SISTEMA GERAL.xlsx` é importada uma única vez pelo comando descrito em [GUIA_MIGRACAO.md](./GUIA_MIGRACAO.md). Não há importação pela interface. O comando de confirmação substitui os clientes atuais e apaga os serviços vinculados; faça backup e execute primeiro a prévia.

## Rodar
Com Docker Desktop iniciado e funcionando:

```bash
docker compose up --build
```

Depois:
- Sistema: http://localhost:5173
- API: http://localhost:8000
- Docs: http://localhost:8000/docs

## Atenção ao banco
O MySQL usa o volume `mysql_data`, portanto os dados continuam existindo quando os containers são parados. Não use `docker compose down -v` se quiser preservar o banco.
