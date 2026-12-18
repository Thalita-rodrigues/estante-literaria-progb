# Relatório de verificação — Estante Literária

> **Atualização:** 18/12/2026
> **Escopo:** modernização, oito migrations, backend, Swagger/OpenAPI, testes automatizados, integração manual no `banco_temporario` e correção do fluxo de demonstração.

Este relatório separa testes automatizados, testes manuais e registros históricos. A aprovação de um tipo de teste não comprova automaticamente os demais.

## 1. Ambiente e stack

| Componente | Versão / ambiente registrado |
|---|---|
| Node.js | 24.21.0 |
| npm | 11.19.0 |
| Expo | 58.1.2 |
| React Native | 0.88.2 |
| React / React DOM | 19.3.0 |
| Vite | 8.4.2 |
| Express | 5.3.0 |
| TypeScript | 6.0.3 (`~6.0.3`) |
| PostgreSQL manual | Banco local descartável `banco_temporario` |
| Banco automatizado | PGlite isolado |

## 2. Verificações automatizadas

### Validação final após as correções de schemas e catálogo — 12/12/2026

| Comando | Resultado informado | Observação |
|---|---|---|
| `npm.cmd run check` | **Aprovado** | Verificação de tipos dos workspaces. |
| `npm.cmd test` | **Aprovado** | Suíte automatizada do backend, incluindo os testes adicionados e corrigidos durante a revisão. |
| `npm.cmd run build` | **Aprovado** | Build Web concluído com Vite 8.4.2. |

Em 18/12/2026, o build Web transformou 1.622 módulos e terminou em 889 ms. Na mesma verificação, os workspaces passaram na checagem de tipos e o backend executou 143 testes aprovados, sem falhas.

A suíte automatizada inclui verificações relacionadas a:

- Contratos de resposta da API e schemas Zod.
- Validação de cores e URLs de capas.
- Validação de parâmetros de rota.
- Rotas e documentação OpenAPI.
- Serviço de capas e validação de imagens.
- Cliente e requisições da Open Library.
- Intervalos de requisição do catálogo, incluindo os cenários com e sem informação de contato.
- Execução das migrations em ambiente PGlite, incluindo as migrations `006`, `007` e `008`.

Os resultados foram confirmados no terminal em 18/12/2026.

### Registros da modernização — 10/12/2026

| Verificação | Resultado registrado | Observação |
|---|---|---|
| `npm.cmd ci` | Aprovado | Instalação limpa pelo lockfile da raiz. |
| `npm.cmd run check` | Aprovado | Backend, Web e Mobile. |
| `npm.cmd test` | Aprovado | Suíte do backend com PGlite. |
| `npm.cmd run build` | Aprovado | Build Web com Vite. |
| `npm.cmd run export -w mobile` | Aprovado | Bundles Expo para Web, iOS e Android. Não representa APK/IPA assinado ou teste em aparelho físico. |
| `npx.cmd expo install --check` | Aprovado | Compatibilidade do conjunto de dependências Expo. |
| `npx.cmd expo-doctor` | Aprovado | 20/20 verificações. |

Os registros de 10/12 são evidências da modernização. Não significam que a exportação Mobile, o Expo Doctor ou os testes físicos tenham sido repetidos em 12/12 após as correções posteriores.

## 3. Migrations e banco PostgreSQL

O schema atual está dividido em oito migrations:

1. `001_core_auth.sql`
2. `002_shelves.sql`
3. `003_library.sql`
4. `004_decorations.sql`
5. `005_book_covers.sql`
6. `006_open_library_only.sql`
7. `007_decoration_single_slot.sql`
8. `008_shelf_capacity_12.sql`

As migrations `001` a `005` foram executadas com sucesso, em ordem, no banco PostgreSQL local descartável **`banco_temporario`**. Esse banco foi utilizado na validação manual inicial da API.

Posteriormente, a migration `006_open_library_only.sql` foi aplicada no mesmo banco descartável.

A validação posterior da migration `006` confirmou:

- Seu registro na tabela `schema_migrations`.
- A existência da constraint atualizada para `source_provider`.
- A restrição do provedor externo a `open_library`.
- A permanência de `NULL` como valor permitido para livros cadastrados manualmente.
- A ausência de registros com provedor externo diferente de `open_library` na consulta de conferência realizada no banco.

**Observação importante sobre a cronologia:** os cenários manuais de endpoints registrados na seção seguinte foram realizados inicialmente com as migrations `001` a `005`. A migration `006` foi aplicada e validada separadamente depois. Portanto, não se afirma que todos os cenários manuais da API tenham sido repetidos após sua aplicação.

Os testes automatizados de banco utilizam PGlite de forma isolada e verificam a sequência completa das oito migrations. PGlite e `banco_temporario` são ambientes distintos.

O banco pessoal não foi utilizado nesses testes.

## 4. Testes manuais pela API/Swagger

Swagger UI: `http://localhost:3000/api/docs/`
OpenAPI JSON: `http://localhost:3000/api/openapi.json`

Os seguintes fluxos foram verificados manualmente no `banco_temporario`, durante a validação inicial da API:

### Disponibilidade e autenticação

- `GET /api/health` retornou `200`.
- Rotas protegidas sem token retornaram `401`.
- Cadastro, login e logout foram realizados.
- Foi possível autenticar contas distintas no Swagger.

### Livros, progresso, avaliações e citações

- Cadastro de livro e persistência conferida por listagem e detalhe.
- Atualização do total de páginas e páginas lidas; status de leitura atualizado corretamente.
- Criação e leitura de avaliação; novo `POST` substituiu a avaliação existente em vez de duplicá-la; exclusão retornou `204`.
- Criação, atualização e exclusão de citação; a consulta posterior confirmou a remoção.

### Prateleiras e decorações

- Consulta e criação de prateleira.
- Persistência de layout com movimentação manual de livro entre prateleiras.
- Exclusão de prateleira ocupada rejeitada com `409`; exclusão de prateleira vazia concluída com `204`.
- Catálogo de decorações e desbloqueio inicial consultados.
- Posicionamento de uma decoração desbloqueada e remoção do posicionamento realizados.
- A remoção do posicionamento preservou o desbloqueio no inventário.
- A ocupação manual foi avaliada segundo a regra posterior registrada no estado atual: prateleira de 12 posições, livro ocupando uma posição e decoração ocupando uma ou duas posições consecutivas; não ocorre movimentação automática.

### Capas de livros

- Upload manual de uma imagem PNG concluído.
- Recuperação da capa persistida retornou `200` e o MIME de imagem esperado.
- Substituição da capa manual concluída; metadados de atualização foram alterados.
- Importação de uma capa da Open Library concluída após a correção do fluxo de redirecionamentos.
- Recuperação da capa importada retornou `200` com `image/jpeg`.
- Nova importação quando já havia uma capa persistida foi rejeitada com `409 COVER_ALREADY_EXISTS`, sem substituir a imagem existente.

### Isolamento entre contas

- Uma segunda conta não conseguiu consultar o livro da primeira; a API retornou `404`.
- A segunda conta não conseguiu recuperar a capa do livro da primeira; a API retornou `404`.
- A listagem e o perfil da segunda conta apresentaram somente os próprios dados.

## 5. Contratos relevantes da API

O documento OpenAPI descreve os seguintes grupos de operações:

- Autenticação e perfil: `/auth/register`, `/auth/login`, `/auth/logout`, `/me`.
- Catálogo: `/catalog` — Open Library.
- Livros: `/books`, `/books/{id}`.
- Avaliação: `POST` e `DELETE /books/{id}/reviews`.
- Citações: `POST`, `PATCH` e `DELETE /books/{id}/quotes` e `/books/{id}/quotes/{quoteId}`; listagem em `/quotes`.
- Decorações: `/decorations`, `/me/shelves/{shelfId}/decorations`, `/me/decorations/{id}`.
- Prateleiras: `/me/shelves`, `/me/shelves/{id}` e `PUT /api/me/shelf-layout`.
- Capas: `PUT` e `GET /books/{id}/cover`; importação por `POST /books/{id}/cover/import`.

A rota completa para persistir a organização da estante é:

`PUT /api/me/shelf-layout`

As rotas privadas exigem `Authorization: Bearer TOKEN`. O `PATCH /api/me/shelf` antigo foi substituído e responde `410 Gone`.

## 6. Fluxo de demonstração e seed

Em 12/12/2026 foram aplicadas as alterações em `backend/scripts/demo.ts`, `backend/seed.sql` e `backend/.env.example`:

- `demo.ts` utiliza serviços oficiais para criar conta e dados compatíveis com o schema.
- `seed.sql` foi descontinuado intencionalmente.
- `DEMO_PASSWORD` ficou sem senha padrão no arquivo `.env.example`.
- A conta demo preexistente não é modificada pelo script.
- A sessão temporária criada durante o cadastro é revogada pelo próprio script.
- Em caso de falha, o script tenta remover apenas a conta criada naquela execução.

O fluxo oficial de demonstração é `npm.cmd run db:demo`.

Após as correções, `npm.cmd run check`, `npm.cmd test` e `npm.cmd run build` foram aprovados, conforme informado pela usuária.

**A execução manual de `npm.cmd run db:demo` ainda não foi registrada.** Portanto, a aprovação dos testes automatizados não deve ser interpretada como validação da execução completa dos dados de demonstração em PostgreSQL.

## 7. Auditoria de dependências

Em 10/12/2026, `npm.cmd audit` reportou três vulnerabilidades moderadas associadas a `minimatch@10.2.6`, dependência transitiva de `@expo/fingerprint@0.22.0` na árvore do Expo SDK 58.

- `npm audit fix --force` foi evitado porque propunha rebaixar o Expo para SDK 52.
- Não foi aplicado `overrides` para forçar uma versão principal incompatível.
- A ressalva permanece aberta e precisa ser reavaliada quando houver atualização compatível.

**A auditoria npm não está zerada.** A informação acima é um registro datado de 10/12/2026; não representa uma nova execução do audit em 12/12.

## 8. Itens ainda não validados ou pertencentes a etapas posteriores

- Integração final das telas Web com todos os fluxos e as referências visuais aprovadas.
- Integração final do Mobile, incluindo gestos nativos de edição da estante.
- Cenários ponta a ponta completos entre Web, API, PostgreSQL e Mobile.
- Teste de instalação em aparelhos físicos Android/iOS, geração de APK/AAB/IPA assinado e publicação.
- Execução manual do `npm.cmd run db:demo` em um banco descartável dedicado.
- Nova auditoria de dependências depois de uma atualização compatível do Expo/fingerprint.
- Hospedagem pública/produção.

Esses itens não devem ser considerados concluídos apenas porque `check`, testes automatizados, build ou Swagger passaram.

## 9. Comandos de repetição

Execute na raiz do monorepositório:

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run export -w mobile
npx.cmd expo install --check
npx.cmd expo-doctor
npm.cmd audit
```

Os comandos de verificação acima não substituem a validação manual da API com PostgreSQL.

Antes de qualquer comando que possa acessar ou alterar dados PostgreSQL, confira o ambiente e o banco de destino.

Não execute `npm audit fix --force` sem revisar previamente a compatibilidade com o Expo SDK vigente. Não execute migrations, seed ou alteração de senha sem confirmar o banco de destino.
