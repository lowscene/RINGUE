# RINGUE — Importação de clientes

## Como usar
Esta versão não importa o Excel pela interface. Para a migração única da planilha incluída no backend:
1. Faça backup do banco e inicie o MySQL: `docker compose up -d db`.
2. Construa a imagem atualizada do backend: `docker compose build backend`.
3. Rode a prévia, que não substitui os clientes: `docker compose run --rm backend python -m app.migrate_excel`.
4. Revise a quantidade importada e as linhas sinalizadas. Só se aceitar substituir os clientes atuais e apagar os serviços vinculados, confirme com `docker compose run --rm backend python -m app.migrate_excel --confirmar-substituicao`.

Consulte também [GUIA_MIGRACAO.md](./GUIA_MIGRACAO.md). Não execute a confirmação novamente depois da migração.

## Campos
A lista mostra só informações essenciais; os demais campos da planilha aparecem em **Informações históricas da planilha** na ficha do cliente. Dados históricos não são convertidos em serviços agendados ou recebimentos, porque o significado dos códigos antigos não foi validado.

## Cuidados
- Importação específica para a aba `Plan1` com cabeçalho na linha 6 da planilha SISTEMA GERAL.
- Reimportações ignoram registros com a mesma proposta, nome, endereço e cidade; registros sem proposta usam nome, endereço e cidade. A checagem não substitui uma revisão humana de homônimos e cadastros repetidos.
- A rotina anterior de limpeza automática de dados foi retirada.
- Não exponha a API nem o banco à internet sem autenticação e proteção de rede. A versão atual é para ambiente local/privado.
- O Excel contém dados pessoais: guarde-o em local seguro.
