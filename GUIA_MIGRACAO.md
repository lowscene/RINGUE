# RINGUE — transição definitiva do Excel

Esta versão **não tem botão de importar Excel**. A planilha `SISTEMA GERAL.xlsx` já está incluída no backend para uma migração única. Os dados **não são carregados automaticamente** ao iniciar, para evitar exclusões acidentais.

## Atenção

A substituição apaga os clientes atuais **e os serviços associados a eles**. Faça backup do banco antes. Se há serviços que precisam ser preservados, não execute a substituição sem um plano de migração adicional.

## Passos no terminal, dentro da pasta extraída

1. Inicie o Docker Desktop.
2. Inicie o banco: `docker compose up -d db`
3. Faça um backup (Windows PowerShell):
   `docker compose exec -T db mysqldump -u root -proot_nocaute_change_me --single-transaction nocaute > backup_ringue.sql`
   Guarde o arquivo `backup_ringue.sql` em local seguro. Em PowerShell antigo, redirecionar a saída pode alterar a codificação; prefira PowerShell 7 ou terminal Bash para dumps SQL.
4. Faça uma prévia **sem alterar nada**:
   `docker compose run --rm backend python -m app.migrate_excel`
5. Se concordar em perder os clientes e serviços atuais, execute **uma única vez**:
   `docker compose run --rm backend python -m app.migrate_excel --confirmar-substituicao`
6. Inicie a interface: `docker compose up -d --build`.
7. Acesse `http://localhost:5173` e verifique Clientes e Dashboard.

Não execute novamente a etapa 5: ela substituiria cadastros feitos após a migração.
Não execute `docker compose down -v`: esse comando remove o volume do banco.

## Organização

- Cadastro enxuto: campos principais de cliente.
- Informações históricas da planilha: seção expansível no detalhe do cliente.
- 50 clientes por página, com busca.
- A planilha original é conservada no pacote para auditoria e migração.

**Limites:** os campos históricos de serviços e pagamentos foram preservados como dados históricos do cliente, não convertidos em agendamentos/recebimentos ativos. Teste a migração primeiro em uma cópia do banco. A versão não foi testada contra um MySQL real neste ambiente.

## Navegação de clientes (atualização)

A página Clientes agora usa ordem alfabética, filtros A–Z e pesquisa por nome, contrato, telefone, CNPJ e outros campos já indexados na consulta. A lista carrega 50 registros por vez automaticamente ao rolar, sem controles de páginas. A API mantém paginação internamente. A contagem por inicial é calculada no banco. Para aplicar mudanças de código, execute `docker compose up -d --build`. Isso **não** executa a migração da planilha; ela continua sendo uma ação separada e destrutiva.
