# Estante Literária

> Um espaço digital para organizar leituras, acompanhar o progresso dos livros, guardar citações e construir uma estante com identidade própria.

Projeto acadêmico desenvolvido para a disciplina de **Programação B**. O repositório é um monorepositório com Backend, Web, Mobile e código compartilhado, com regras de negócio e contratos centralizados no backend.


Este documento descreve o estado atual confirmado. Requisitos visuais ou funcionais ainda não implementados nas interfaces não devem ser tratados como funcionalidades concluídas apenas porque já existem no backend.

---

## 1. Visão geral e arquitetura

A Estante Literária reúne cadastro de livros, registro de páginas lidas, avaliações, citações favoritas, progressão por leitura e personalização de uma estante virtual.

O projeto está dividido em quatro workspaces:

| Workspace | Responsabilidade |
| --- | --- |
| `backend` | API HTTP, autenticação, regras de negócio, validação e persistência PostgreSQL. |
| `web` | Interface para navegadores, construída com React e Vite. |
| `mobile` | Aplicativo multiplataforma com React Native e Expo. |
| `shared` | Tipos, contratos e regras que precisam ser consistentes entre as plataformas. |

Web e Mobile consomem a API. O backend é responsável por autorizar operações, validar entradas, aplicar regras de negócio e persistir os dados. O pacote `shared` não acessa diretamente o banco de dados.

## 2. Funcionalidades implementadas no backend

### Conta e autenticação

- Cadastro, login e logout.
- Senhas derivadas com `scrypt` e salt aleatório.
- Sessões com token aleatório; somente o hash SHA-256 do token é armazenado.
- Expiração de sessão após sete dias e revogação no logout.
- Proteção das rotas privadas e isolamento dos dados por usuário autenticado.

### Livros e catálogo

- Busca de livros pela **Open Library**.
- Cadastro manual disponível mesmo quando a busca não retorna um resultado adequado.
- Criação, listagem, consulta, edição e exclusão de livros.
- Dados bibliográficos, ISBN, edição, total de páginas, páginas lidas, cor e tamanho da lombada.
- Verificação de duplicidade por ISBN, origem do catálogo e dados bibliográficos.
- Cálculo do status de leitura: **Quero ler**, **Lendo** ou **Concluído**.

**Fonte de catálogo vigente:** Open Library. A integração com Google Books não faz parte da implementação atual e não deve ser descrita como disponível.

### Progresso, avaliações e citações

- Registro da página atual lida, sem somar novamente o progresso quando a mesma página é salva.
- Total de páginas lidas e nível calculados a partir dos registros atuais dos livros.
- Uma avaliação por livro. `POST` cria ou substitui a avaliação; `DELETE` a remove.
- Citações com operações de criação, consulta, atualização e exclusão (listagem geral em `GET /api/quotes` inclui `quote_card_color`).
- Validação de propriedade: uma conta não pode consultar ou alterar livros, avaliações, citações ou capas pertencentes a outra conta.

### Prateleiras e decorações

- Consulta, criação e exclusão de prateleiras vazias.
- Persistência do layout completo de prateleiras, livros e decorações.
- Catálogo de decorações (`GET /api/decorations`, com filtro opcional `?status=unlocked|locked|placed|available`), consulta dos desbloqueios, posicionamento e retirada de itens, sem limite artificial de 4 objetos na estante.
- Desbloqueios permanentes: retirar uma decoração da prateleira não remove a recompensa conquistada.
- Uma decoração desbloqueada não pode ser duplicada na estante virtual.
- A criação de livros procura a primeira posição livre válida. Quando não existe espaço, a API informa que o usuário deve adicionar uma prateleira; não desloca itens automaticamente.

### Capas dos livros

- Upload manual de capa e substituição de uma capa manual existente.
- Recuperação dos bytes da capa persistida.
- Importação da capa associada ao registro de catálogo da Open Library.
- Formatos aceitos: JPEG, PNG e WebP.
- Limite de 5 MiB e validação do formato real do arquivo, além do MIME declarado.
- A importação do catálogo não substitui uma capa manual já existente.
- As capas são armazenadas de forma persistente pelo backend no PostgreSQL.

## 3. Regras de negócio vigentes

### Capacidade física da prateleira

A regra é aplicada individualmente a cada prateleira:

\[
L + D_1 + 2D_2 \leq 12
\]

Em que `L` representa a quantidade de livros, `D1` a quantidade de decorações que ocupam uma unidade e `D2` a quantidade de decorações que ocupam duas unidades consecutivas.

- Cada prateleira possui 12 posições.
- Cada livro ocupa uma posição.
- A maioria das decorações ocupa uma posição; a função compartilhada também reconhece decorações maiores que ocupam duas posições consecutivas.
- Sem decorações, podem ser posicionados até 12 livros em uma prateleira.
- A ocupação efetiva é definida pela combinação de livros e pelo tamanho ocupado pelas decorações.

- As posições devem ser válidas e não podem se sobrepor.
- O usuário escolhe manualmente quais livros ou decorações mover.
- Não há reposicionamento automático para liberar espaço.
- A segunda prateleira ou as seguintes só são criadas por ação explícita do usuário.
- Uma prateleira só pode ser excluída quando estiver vazia.

Esta fórmula substitui descrições antigas que expressavam a capacidade como oito ou menos posições e todas as decorações ocupando duas unidades. A contagem atual depende da combinação efetivamente posicionada e das posições ocupadas.

### Progressão e recompensas por nível (1 a 19)

- Cada nível corresponde a 250 páginas lidas.
- O nível é calculado a partir da soma das páginas atuais dos livros do usuário.
- Corrigir o progresso ou excluir um livro recalcula o nível atual.

### Requisitos de interface `[Planejado — Etapas 4 e 5]`

- **Modo de edição da estante:** botão independente ao lado de *Personalizar*; permite escolher posição individualmente, mover livros e decorações entre prateleiras, adicionar novas prateleiras manualmente e confirmar com *Salvar* ou *Cancelar* (sem reorganização automática).
- **Pré-visualização ao vivo (Decorar estante):** exibe em tempo real o impacto das decorações selecionadas antes da confirmação final.
- **Filtros e exibição de decorações:** permite filtrar o catálogo por estado (desbloqueadas, bloqueadas, disponíveis, posicionadas) e comunica que não há limite artificial de 4 objetos por estante.
- **Card de citações:** exibe uma das citações favoritas do livro ao clicar nele na estante, respeitando a cor configurada para o card.

## 4. Tecnologias

Versões registradas na modernização de dezembro de 2026. O `package-lock.json` da raiz é a referência reproduzível da instalação.

| Camada | Tecnologia | Versão / referência |
| --- | --- | --- |
| Runtime | Node.js | Linha 24; `engines` exige `>=22.13.0` |
| Gerenciador | npm Workspaces | Lockfile único na raiz |
| Backend | Express | 5.3.0 |
| Backend | TypeScript | `~6.0.3` |
| Persistência | PostgreSQL / `pg` | PostgreSQL; `pg` 8.x |
| Validação | Zod | 4.x |
| Segurança HTTP | Helmet, CORS e express-rate-limit | Conforme manifest do backend |
| Web | React / React DOM | 19.3.0 |
| Web | Vite | 8.4.2 |
| Mobile | Expo SDK | 58.1.2 |
| Mobile | React Native | 0.88.2 |
| Compartilhado | `@estante/shared` | Workspace local 1.0.0 |
| Testes isolados | PGlite | 0.3.x |

## 5. Banco de dados e migrations

O schema atual é criado por oito migrations, nesta ordem:

1. `001_core_auth.sql` — usuários e sessões.
2. `002_shelves.sql` — prateleiras.
3. `003_library.sql` — livros, avaliações e citações.
4. `004_decorations.sql` — inventário de desbloqueios e decorações posicionadas.
5. `005_book_covers.sql` — capas persistidas.
6. `006_open_library_only.sql` — restringe `source_provider` ao provedor `open_library`, preservando `NULL` para livros cadastrados manualmente.
7. `007_decoration_single_slot.sql` — padroniza a faixa válida das posições das decorações para o estado atual de ocupação por unidades.
8. `008_shelf_capacity_12.sql` — amplia as posições válidas de livros e decorações de 8 para 12.

As migrations `001` a `005` foram aplicadas no banco PostgreSQL local descartável **`banco_temporario`** e serviram de base à validação manual da API. A migration `006` foi aplicada posteriormente no mesmo banco; seu registro em `schema_migrations` e a constraint de `source_provider` foram conferidos separadamente no pgAdmin. Essa verificação não significa que todos os cenários manuais da API tenham sido repetidos após a `006`.

As migrations `007` e `008` são a atualização vigente da ocupação física e da capacidade da prateleira no código compartilhado e no banco. Antes de executar migrations em outro banco, confirme que ele é descartável e que não é um banco pessoal ou de produção.

A suíte automatizada usa PGlite isolado e valida a sequência completa das oito migrations. PGlite e `banco_temporario` são ambientes de teste diferentes: o primeiro é usado nos testes automatizados; o segundo foi usado nos testes manuais de integração e na verificação separada da migration `006`. O banco pessoal não foi utilizado.

## 6. API e Swagger/OpenAPI

Com a API em execução local:

- Base da API: `http://localhost:3000/api`
- Swagger UI: `http://localhost:3000/api/docs/`
- Documento OpenAPI em JSON: `http://localhost:3000/api/openapi.json`
- Health check: `GET http://localhost:3000/api/health`

O Swagger/OpenAPI documenta os contratos da API. As rotas privadas exigem `Authorization: Bearer TOKEN`, obtido pelo cadastro ou login. Não compartilhe tokens nem comandos cURL completos que possam conter o cabeçalho de autorização.

### Principais rotas

| Método | Rota | Finalidade |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Criar conta e primeira sessão. |
| `POST` | `/api/auth/login` | Iniciar sessão. |
| `POST` | `/api/auth/logout` | Encerrar a sessão atual. |
| `GET` | `/api/me` | Consultar perfil, progresso e desbloqueios. |
| `GET` | `/api/catalog?q=termo` | Buscar no catálogo Open Library. |
| `GET`, `POST` | `/api/books` | Listar e cadastrar livros. |
| `GET`, `PATCH`, `DELETE` | `/api/books/{id}` | Consultar, editar e excluir livro. |
| `POST`, `DELETE` | `/api/books/{id}/reviews` | Criar/substituir ou excluir avaliação. |
| `POST`, `PATCH`, `DELETE` | `/api/books/{id}/quotes` e `/api/books/{id}/quotes/{quoteId}` | Criar, atualizar e excluir citação. |
| `GET` | `/api/quotes` | Listar citações do usuário. |
| `GET` | `/api/decorations` | Consultar catálogo e estado dos desbloqueios. |
| `GET`, `POST` | `/api/me/shelves` | Consultar e criar prateleiras. |
| `DELETE` | `/api/me/shelves/{id}` | Excluir prateleira vazia. |
| `PUT` | `/api/me/shelf-layout` | Salvar a organização completa da estante. |
| `POST` | `/api/me/shelves/{shelfId}/decorations` | Posicionar decoração desbloqueada. |
| `DELETE` | `/api/me/decorations/{id}` | Retirar decoração posicionada. |
| `PUT`, `GET` | `/api/books/{id}/cover` | Enviar/substituir e recuperar capa persistida. |
| `POST` | `/api/books/{id}/cover/import` | Importar capa da Open Library. |

A rota antiga `PATCH /api/me/shelf` foi substituída pelo editor físico da estante e responde `410 Gone`; não deve ser usada para persistir o layout atual.

## 7. Instalação e execução local

### Requisitos

- Node.js 24 recomendado.
- npm compatível com a versão do Node.
- PostgreSQL local somente quando for necessário executar a API com banco.

### Instalação limpa

Execute na raiz do monorepositório:

```powershell
npm ci
```

Não instale dependências separadamente dentro de `backend`, `web`, `mobile` ou `shared`.

### Arquivos de ambiente

- Copie `backend/.env.example` para `backend/.env` e configure o acesso a um banco de desenvolvimento descartável.
- Copie `mobile/.env.example` para `mobile/.env` quando for executar o aplicativo em um dispositivo ou ambiente que precise acessar a API.
- `EXPO_PUBLIC_API_URL` contém apenas a URL pública da API; nunca coloque senha, token ou segredo nessa variável.
- Não versione nem compartilhe arquivos `.env` reais.

### Comandos de desenvolvimento

```powershell
npm.cmd run dev:api
npm.cmd run dev:web
npm.cmd run dev:mobile
```

`npm.cmd run dev` inicia API e Web em paralelo. A API depende de uma configuração PostgreSQL válida. Para abrir a documentação, inicie a API e acesse `http://localhost:3000/api/docs/`.

### Dados de demonstração

O comando oficial é `npm.cmd run db:demo`, executado na raiz. Ele usa os serviços oficiais do backend. Na primeira criação, exige `DEMO_PASSWORD` configurada localmente em `backend/.env` (8 a 128 caracteres). A conta usa o e-mail fixo `demo@estante.local`.

- Se a conta já existir, o script encerra sem alterar dados, senha ou sessões.
- Se não existir, cria seis livros, uma avaliação, uma citação explicitamente identificada como demonstrativa e posiciona uma suculenta.
- A sessão temporária criada durante o cadastro é revogada pelo próprio script.
- Se o preenchimento falhar, o script tenta remover apenas a conta criada naquela execução.

Antes de executar `db:demo`, confira cuidadosamente se `backend/.env` aponta para um banco descartável. Não execute em banco pessoal ou de produção. O script não foi executado como parte da validação manual da Etapa 3.8.

`backend/seed.sql` foi descontinuado: ele interrompe a execução intencionalmente para impedir o uso do seed SQL antigo incompatível com o schema atual. Não execute esse arquivo com `psql` nem o trate como mecanismo de demonstração.

O comando `npm.cmd run db:password` altera a senha de uma conta existente e revoga as sessões dessa conta. Use-o somente após confirmar o banco e a conta-alvo.

## 8. Scripts disponíveis

| Comando | Função |
| --- | --- |
| `npm.cmd run dev` | Inicia API e Web em paralelo. |
| `npm.cmd run dev:api` | Inicia a API. |
| `npm.cmd run dev:web` | Inicia a Web. |
| `npm.cmd run dev:mobile` | Inicia o Expo. |
| `npm.cmd run check` | Verifica os tipos dos workspaces. |
| `npm.cmd test` | Executa a suíte automatizada do backend. |
| `npm.cmd run build` | Gera o build Web. |
| `npm.cmd run db:migrate` | Aplica migrations pendentes no banco configurado. |
| `npm.cmd run db:demo` | Cria a conta e os dados de demonstração, se a conta não existir. |
| `npm.cmd run db:password` | Define nova senha para conta local existente e revoga suas sessões. |

## 9. Validação e limites conhecidos

Em 18/12/2026, uma nova verificação confirmou que `npm.cmd run check`, `npm.cmd test` e `npm.cmd run build` terminam sem erros. A suíte automatizada do backend confirmou 143 testes aprovados e nenhum falho. O build Web com Vite 8.4.2 transformou 1.622 módulos e terminou em 889 ms.

A validação manual da API/Swagger no `banco_temporario` cobriu autenticação, isolamento entre contas, operações de livros, progresso, avaliações, citações, prateleiras, decorações e fluxo de capas. O registro detalhado está em [`docs/VERIFICACAO.md`](docs/VERIFICACAO.md). Essa bateria de cenários foi executada antes das migrations `006`, `007` e `008`; portanto, não se afirma que todos os cenários manuais foram repetidos após essas alterações. Seu registro e o estado atual precisam ser distinguidos.

A exportação Mobile, `expo install --check` e Expo Doctor registradas em 10/12/2026 são evidências da modernização anterior; não devem ser confundidas com teste ponta a ponta das interfaces finais em aparelhos físicos. O build Web foi novamente verificado em 18/12/2026, conforme registrado acima.

### Auditoria de dependências

A auditoria de 10/12/2026 registrou três ocorrências moderadas relacionadas à dependência transitiva `minimatch@10.2.6` na árvore do Expo SDK 58. A tentativa automática com `npm audit fix --force` propunha rebaixar o Expo para SDK 52 e foi evitada por incompatibilidade com a modernização. Essa ressalva deve ser reavaliada quando houver atualização compatível. A auditoria não deve ser descrita como zerada.

## 10. Etapas do projeto

| Etapa | Objetivo | Estado registrado em 12/12/2026 |
| --- | --- | --- |
| 0 — Planejamento | Consolidar escopo e decisões. | Decisões funcionais e visuais consolidadas; decisões posteriores prevalecem sobre documentos antigos conflitantes. |
| 0.5 — Modernização | Atualizar e compatibilizar a stack. | Concluída e validada. |
| 1 — Identidade visual e assets | Consolidar referências, paleta, fontes e assets. | Referências e identidade aprovadas; aplicação final nas interfaces ocorre nas etapas Web/Mobile. |
| 2 — Banco de dados | Schema e migrations. | O código atual contém oito migrations. As migrations `001` a `005` foram aplicadas em `banco_temporario`, a `006` foi verificada separadamente e a sequência completa é validada automaticamente por PGlite. |
| 3 — Backend | Regras, autenticação, livros, estante, capas e documentação da API. | Implementado e submetido a testes automatizados e validação manual pela API/Swagger |
| 4 — Web | Implementar as telas finais e integrar os fluxos. | Interface implementada e build validado; integração ponta a ponta completa não registrada. |
| 5 — Mobile | Implementar os mesmos fluxos com componentes e gestos nativos. | Aplicativo implementado e verificações de exportação registradas; testes físicos não registrados. |
| 6 — Integração | Validar os cenários ponta a ponta. | Testes automatizados e validações HTTP realizadas; cenários ponta a ponta completos ainda não registrados. |
| 7 — Distribuição | Sanitizar, documentar e preparar pacote reproduzível. | Documentação operacional preparada; hospedagem pública e pacotes assinados não registrados. |

## 11. Referências e documentos

- [`LEIA-PRIMEIRO.md`](LEIA-PRIMEIRO.md) — instalação e execução local.
- [`docs/ALTERACOES.md`](docs/ALTERACOES.md) — histórico técnico.
- [`docs/VERIFICACAO.md`](docs/VERIFICACAO.md) — evidências das verificações e testes.
- [`docs/README-original.md`](docs/README-original.md) e [`atv1.md`](atv1.md) — registros históricos/acadêmicos preservados.
- [Livro de Programação B](https://livros.pedrovini.dev/progb/)
- [Documentação TypeScript](https://www.typescriptlang.org/docs/handbook/)
- [Documentação Express](https://expressjs.com/)
- [Documentação PostgreSQL](https://www.postgresql.org/docs/)
- [Documentação node-postgres](https://node-postgres.com/)
- [Documentação React](https://react.dev/learn)
- [Documentação Vite](https://vite.dev/guide/)
- [Documentação Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)
- [Documentação React Native](https://reactnative.dev/docs/getting-started)
- [Open Library Search API](https://openlibrary.org/dev/docs/api/search)

---
