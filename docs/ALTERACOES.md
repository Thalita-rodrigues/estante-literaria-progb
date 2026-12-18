# Histórico de alterações — Estante Literária

> **Atualização:** 18/12/2026
> **Escopo:** consolidação da Etapa 3.8 (Swagger/OpenAPI), correções do fluxo de demonstração, migrations `006` a `008`, padronização dos schemas Zod e atualização da documentação operacional.

Este arquivo registra mudanças técnicas. O estado funcional atual e as regras vigentes estão descritos no [`README.md`](../README.md). O procedimento para instalação e execução está em [`LEIA-PRIMEIRO.md`](../LEIA-PRIMEIRO.md).

## 1. Nota de precedência documental

Documentos e pareceres anteriores são preservados como histórico. Quando uma regra antiga conflitar com decisões posteriores aprovadas, prevalece a regra posterior registrada no README e na implementação atual.

Correções importantes em relação à documentação anterior:

- A busca de catálogo implementada utiliza **Open Library**. Google Books não faz parte da implementação atual.
- A capacidade vigente da prateleira é de 12 posições. Cada livro ocupa uma posição; decorações podem ocupar uma ou duas posições consecutivas. Sem decorações, cabem até 12 livros em uma prateleira. A descrição antiga de oito posições e a regra `L + 2D <= 8` foram substituídas pelo modelo atual.
- O layout físico persistido substituiu a seleção antiga de tema/objetos no perfil. `PATCH /api/me/shelf` responde `410 Gone` e não é o fluxo atual.
- O modelo e as migrations já foram aplicados em um banco descartável chamado `banco_temporario`; não é correto continuar descrevendo a Etapa 2 como não iniciada.
- Swagger/OpenAPI e o fluxo de capas persistidas já fazem parte do backend atual.

## 2. Histórico herdado e modernização — Etapa 0.5

Os registros desta seção são históricos e permanecem preservados:

- O README original e `atv1.md` permanecem em seus arquivos próprios; não substituem a documentação operacional atual.
- O projeto foi organizado como monorepositório npm com `backend`, `web`, `mobile` e `shared`, usando um `package-lock.json` na raiz.
- O backend foi organizado por domínio e responsabilidades, incluindo rotas, controllers, services e repositories.
- A stack foi modernizada para Node 24, Expo SDK 58, React Native 0.88.2, React 19.3.0, Vite 8.4.2, Express 5.3.0 e TypeScript 6.0.3.
- A instalação limpa e as verificações de modernização foram registradas em 10/12/2026.

A auditoria npm de 10/12/2026 apontou três vulnerabilidades moderadas associadas à dependência transitiva `minimatch@10.2.6` na árvore do Expo SDK 58. `npm audit fix --force` foi evitado porque a sugestão rebaixava o Expo para SDK 52. A ressalva permanece aberta até uma atualização compatível.

## 3. Etapa 2 — Modelo relacional e migrations

O schema atual está dividido em oito migrations:

| Migration | Responsabilidade |
| --- | --- |
| `001_core_auth.sql` | Usuários e sessões. |
| `002_shelves.sql` | Prateleiras e ordem por usuário. |
| `003_library.sql` | Livros, dados bibliográficos, progresso, avaliações e citações. |
| `004_decorations.sql` | Inventário permanente de decorações desbloqueadas e posicionamentos. |
| `005_book_covers.sql` | Armazenamento persistente de capas. |
| `006_open_library_only.sql` | Restringe `source_provider` ao provedor `open_library`, mantendo `NULL` para livros cadastrados manualmente. |
| `007_decoration_single_slot.sql` | Ajusta a faixa válida das posições das decorações para o modelo atual. |
| `008_shelf_capacity_12.sql` | Amplia a ocupação válida da prateleira para 12 posições. |

As migrations `001` a `005` foram aplicadas no PostgreSQL local descartável `banco_temporario` e serviram de base aos testes manuais da API. A migration `006` foi aplicada posteriormente no mesmo banco; seu registro em `schema_migrations` e a constraint de `source_provider` foram conferidos separadamente no pgAdmin. Isso não significa que todos os cenários manuais de endpoints tenham sido repetidos após a `006`, `007` ou `008`. O banco pessoal não foi utilizado. A suíte automatizada utiliza PGlite de forma isolada e valida a sequência completa das oito migrations.

## 4. Etapa 3 — Backend

O backend atual inclui:

- Cadastro, login, logout, hash de senha com `scrypt`, hash de token de sessão e expiração de sete dias.
- Autorização por propriedade dos dados do usuário autenticado.
- CRUD de livros e controle de progresso/status.
- Busca de catálogo pela Open Library e cadastro manual.
- Avaliação por livro com criação/substituição e exclusão.
- Citações com criação, consulta, atualização e exclusão.
- Inventário de decorações, desbloqueios, posicionamento e retirada.
- Criação e exclusão de prateleiras vazias e persistência do layout físico completo.
- Upload manual, substituição, recuperação e importação de capas.
- Validação das posições e da ocupação física de até 12 posições por prateleira.

### 4.1 Capas e Open Library

O upload manual aceita JPEG, PNG e WebP, com limite de 5 MiB e validação dos bytes reais da imagem. A capa é persistida no PostgreSQL. A importação de capa consulta a URL oficial associada ao livro na Open Library, valida o conteúdo recebido e não substitui uma capa manual existente.

Foi corrigido o tratamento dos redirecionamentos do fluxo de capas da Open Library. Depois da correção, a importação de uma capa de catálogo foi concluída com sucesso nos testes manuais; uma segunda tentativa quando já havia capa persistida retornou `409 COVER_ALREADY_EXISTS`, preservando a imagem existente.

### 4.2 Etapa 3.8 — Swagger/OpenAPI

- Documento OpenAPI gerado a partir dos schemas Zod.
- Swagger UI disponível em `/api/docs/`.
- Documento JSON disponível em `/api/openapi.json`.
- Schemas registrados com a inicialização de `zod-to-openapi` antes da avaliação dos módulos de schemas.
- Corrigida a configuração de Content Security Policy para manter os estilos necessários ao Swagger sem enfraquecer a política padrão do restante da API.
- Testes automatizados do documento OpenAPI foram ajustados e passaram após as correções.

### 4.3 Restrição do catálogo e consistência dos schemas

- A migration `006_open_library_only.sql` restringe o provedor externo persistido a `open_library`; `source_provider = NULL` continua permitido para livros cadastrados manualmente.
- Os validadores compartilhados de cor e URL de capa foram centralizados em `book-fields.schemas.ts` e reutilizados pelos schemas de livros e pelos contratos de resposta da API, evitando regras divergentes.
- Os contratos de resposta validam cores no formato esperado e URLs de capa compatíveis com a Open Library.
- Foram adicionados testes para entradas válidas e inválidas de cor e URL de capa, parâmetros positivos de rota e intervalos de requisição do cliente Open Library com e sem informação de contato.

## 5. Validação manual da API

A API foi exercitada pelo Swagger e por requisições HTTP contra `banco_temporario`. Os fluxos confirmados estão relacionados em [`VERIFICACAO.md`](VERIFICACAO.md), incluindo autenticação, isolamento entre contas, livros, progresso, avaliações, citações, prateleiras, decorações e capas.

A validação de duas contas confirmou que uma conta não consegue consultar livros ou capas pertencentes à outra. A validação manual de prateleiras confirmou que layouts e posições persistem no banco; uma prateleira ocupada não pode ser excluída.

## 6. Correção do fluxo de demonstração

Em 12/12/2026, `backend/scripts/demo.ts` foi atualizado para usar os serviços oficiais de autenticação, livros, avaliações, citações, prateleiras e decorações, em vez de inserir diretamente registros incompatíveis com o schema atual.

O fluxo atualizado:

- utiliza `demo@estante.local`;
- exige `DEMO_PASSWORD` local (8 a 128 caracteres) somente na primeira criação;
- não altera uma conta demo preexistente;
- cria seis livros, uma avaliação, uma citação identificada como demonstrativa e posiciona uma suculenta;
- revoga a sessão temporária criada pelo cadastro;
- tenta remover apenas a conta criada naquela execução se o preenchimento falhar.

`backend/seed.sql` foi explicitamente descontinuado e interrompe a execução com uma mensagem orientativa. O fluxo oficial passou a ser `npm run db:demo`. A senha padrão foi removida de `backend/.env.example`; o campo `DEMO_PASSWORD` está vazio.

Após a correção do fluxo de demonstração, `npm.cmd run check` e `npm.cmd test` foram executados e aprovados. Em 18/12/2026, uma nova verificação confirmou `npm.cmd run check`, 143 testes do backend aprovados e `npm.cmd run build`. O build Web com Vite 8.4.2 transformou 1.622 módulos e terminou em 889 ms. A execução manual do comando `npm.cmd run db:demo` em banco de teste ainda não foi registrada.

## 7. Preservação do histórico

`docs/README-original.md` e `atv1.md` devem permanecer preservados como registros históricos/acadêmicos. Este histórico técnico não autoriza executar comandos em banco pessoal. O [`README.md`](../README.md) e o [`LEIA-PRIMEIRO.md`](../LEIA-PRIMEIRO.md) são as referências operacionais atualizadas.
