import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { credentialsSchema, registrationSchema } from "../auth/auth.schemas";
import {
  bookCreateRequestSchema,
  bookUpdateRequestSchema,
  quoteCreateRequestSchema,
  quoteUpdateRequestSchema,
  reviewRequestSchema,
} from "../books/books.schemas";
import { addDecorationSchema, decorationFilterQuerySchema } from "../decorations/decorations.schemas";
import { catalogSearchTermSchema } from "../catalog/catalog.schemas";
import { shelfLayoutSchema } from "../shelf/shelf.schemas";
import { positiveIdRouteParamSchema } from "../http/route-params.schemas";
import {
  ApiErrorSchema,
  AuthResponseSchema,
  BookCoverSavedResponseSchema,
  BookDetailResponseSchema,
  BookListItemSchema,
  BookResponseSchema,
  CatalogBookResponseSchema,
  DecorationsCatalogResponseSchema,
  HealthResponseSchema,
  ProfileResponseSchema,
  QuoteListItemSchema,
  QuoteResponseSchema,
  ReviewResponseSchema,
  ShelfCreatedResponseSchema,
  ShelfDecorationCreatedResponseSchema,
  ShelfLayoutSavedResponseSchema,
  ShelvesResponseSchema,
} from "./api.schemas";

const registry = new OpenAPIRegistry();

const ApiError = registry.register("ApiError", ApiErrorSchema);
const AuthResponse = registry.register("AuthResponse", AuthResponseSchema);
const Book = registry.register("Book", BookResponseSchema);
const BookListItem = registry.register("BookListItem", BookListItemSchema);
const BookDetail = registry.register("BookDetail", BookDetailResponseSchema);
const Review = registry.register("Review", ReviewResponseSchema);
const Quote = registry.register("Quote", QuoteResponseSchema);
const QuoteListItem = registry.register("QuoteListItem", QuoteListItemSchema);
const CatalogBook = registry.register("CatalogBook", CatalogBookResponseSchema);
const Profile = registry.register("Profile", ProfileResponseSchema);
const DecorationsCatalog = registry.register("DecorationsCatalog", DecorationsCatalogResponseSchema);
const Shelves = registry.register("Shelves", ShelvesResponseSchema);
const ShelfCreated = registry.register("ShelfCreated", ShelfCreatedResponseSchema);
const ShelfLayoutSaved = registry.register("ShelfLayoutSaved", ShelfLayoutSavedResponseSchema);
const ShelfDecorationCreated = registry.register("ShelfDecorationCreated", ShelfDecorationCreatedResponseSchema);
const BookCoverSaved = registry.register("BookCoverSaved", BookCoverSavedResponseSchema);
const HealthResponse = registry.register("HealthResponse", HealthResponseSchema);

const bearerAuth = registry.registerComponent("securitySchemes", "BearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "64-character opaque session token",
  description: "Use o token hexadecimal de 64 caracteres retornado pelo cadastro ou login. Não é um JWT.",
});

const bookIdParams = z.object({ id: positiveIdRouteParamSchema });
const shelfIdParams = z.object({ id: positiveIdRouteParamSchema });
const decorationIdParams = z.object({ id: positiveIdRouteParamSchema });
const shelfDecorationParams = z.object({ shelfId: positiveIdRouteParamSchema });
const bookQuoteParams = z.object({
  id: positiveIdRouteParamSchema,
  quoteId: positiveIdRouteParamSchema,
});

const jsonResponse = (description: string, schema: z.ZodType) => ({
  description,
  content: { "application/json": { schema } },
});

const errorResponse = (description: string) => jsonResponse(description, ApiError);
const noContent = { description: "Operação concluída sem corpo de resposta." };
registry.registerPath({
  method: "get",
  path: "/health",
  tags: ["Sistema"],
  summary: "Verificar a disponibilidade da API",
  description: "Verifica a conexão com o banco de dados configurado. Não exige autenticação.",
  security: [],
  responses: {
    200: jsonResponse("API disponível e banco acessível.", HealthResponse),
    500: errorResponse("Falha ao consultar o banco de dados."),
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Autenticação"],
  summary: "Criar uma conta",
  description: "Cria o usuário, a primeira prateleira e a sessão na mesma transação. O token é retornado uma única vez.",
  security: [],
  request: {
    body: {
      description: "Dados de cadastro. A senha deve ter entre 8 e 128 caracteres.",
      content: { "application/json": { schema: registrationSchema } },
    },
  },
  responses: {
    201: jsonResponse("Conta criada e sessão iniciada.", AuthResponse),
    400: errorResponse("Dados de cadastro inválidos."),
    409: errorResponse("Já existe uma conta com este e-mail."),
    429: errorResponse("Limite de tentativas de autenticação atingido."),
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Autenticação"],
  summary: "Iniciar sessão",
  description: "Valida as credenciais e cria uma nova sessão.",
  security: [],
  request: {
    body: {
      description: "Credenciais da conta.",
      content: { "application/json": { schema: credentialsSchema } },
    },
  },
  responses: {
    200: jsonResponse("Sessão iniciada.", AuthResponse),
    400: errorResponse("Credenciais em formato inválido."),
    401: errorResponse("E-mail ou senha incorretos."),
    429: errorResponse("Limite de tentativas de autenticação atingido."),
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Autenticação"],
  summary: "Encerrar a sessão atual",
  responses: {
    204: noContent,
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    429: errorResponse("Limite de tentativas de autenticação atingido."),
  },
});

registry.registerPath({
  method: "get",
  path: "/me",
  tags: ["Conta"],
  summary: "Consultar o perfil e o progresso",
  responses: {
    200: jsonResponse("Perfil, progresso de leitura e recompensas desbloqueadas.", Profile),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "patch",
  path: "/me/shelf",
  tags: ["Compatibilidade"],
  summary: "Editor antigo de tema (desativado)",
  description: "Endpoint mantido temporariamente para responder 410 Gone a clientes antigos. A personalização por tema foi substituída pelo layout físico de prateleiras.",
  deprecated: true,
  request: {
    body: {
      description: "Corpo legado, não utilizado.",
      content: { "application/json": { schema: z.record(z.string(), z.unknown()) } },
    },
  },
  responses: {
    410: errorResponse("O editor antigo não está mais disponível."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "get",
  path: "/catalog",
  tags: ["Catálogo"],
  summary: "Buscar livros na Open Library",
  description: "Consulta a Open Library, normaliza no máximo 12 resultados e permite cadastro manual quando o catálogo estiver indisponível.",
  request: {
    query: z.object({
      q: catalogSearchTermSchema.meta({ description: "Termo de busca (2 a 120 caracteres).", example: "Orgulho e preconceito" }),
    }),
  },
  responses: {
    200: {
      description: "Resultados normalizados da Open Library.",
      content: { "application/json": { schema: z.array(CatalogBook) } },
    },
    400: errorResponse("Termo de busca inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    503: errorResponse("Catálogo temporariamente indisponível; o cadastro manual continua disponível."),
    429: errorResponse("Limite de consultas ao catálogo atingido."),
  },
});

registry.registerPath({
  method: "get",
  path: "/books",
  tags: ["Livros"],
  summary: "Listar os livros da conta",
  description: "Retorna somente livros pertencentes ao usuário autenticado.",
  responses: {
    200: {
      description: "Livros em ordem decrescente de criação.",
      content: { "application/json": { schema: z.array(BookListItem) } },
    },
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "get",
  path: "/books/{id}",
  tags: ["Livros"],
  summary: "Consultar um livro",
  request: { params: bookIdParams },
  responses: {
    200: jsonResponse("Dados bibliográficos, avaliação e citações do livro.", BookDetail),
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
  },
});

registry.registerPath({
  method: "post",
  path: "/books",
  tags: ["Livros"],
  summary: "Cadastrar um livro",
  description: "O título é obrigatório. O servidor determina usuário, prateleira e posição física. O campo confirm_possible_duplicate confirma um cadastro semelhante após análise do retorno 409.",
  request: {
    body: {
      description: "Dados bibliográficos. Campos não enviados recebem os padrões do backend.",
      content: { "application/json": { schema: bookCreateRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Livro cadastrado.", Book),
    400: errorResponse("Dados do livro inválidos."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    409: errorResponse("ISBN/provedor duplicado, possível duplicata bibliográfica ou ausência de espaço físico."),
  },
});

registry.registerPath({
  method: "patch",
  path: "/books/{id}",
  tags: ["Livros"],
  summary: "Atualizar dados ou progresso de leitura",
  request: {
    params: bookIdParams,
    body: {
      description: "Envie somente os campos que deseja atualizar. Páginas lidas não podem ultrapassar o total.",
      content: { "application/json": { schema: bookUpdateRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Livro atualizado.", Book),
    400: errorResponse("Dados ou identificador inválidos."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
    409: errorResponse("Conflito de ISBN, origem do catálogo, duplicidade bibliográfica ou posição."),
  },
});

registry.registerPath({
  method: "delete",
  path: "/books/{id}",
  tags: ["Livros"],
  summary: "Excluir um livro",
  description: "As avaliações, citações e a capa persistida são removidas pelas relações em cascata do banco.",
  request: { params: bookIdParams },
  responses: {
    204: noContent,
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
  },
});

registry.registerPath({
  method: "post",
  path: "/books/{id}/reviews",
  tags: ["Avaliações e citações"],
  summary: "Criar ou substituir a avaliação de um livro",
  description: "A nota deve estar entre 0,5 e 5, em incrementos de 0,5. Uma conta mantém no máximo uma avaliação por livro.",
  request: {
    params: bookIdParams,
    body: {
      description: "Nota e opinião opcional.",
      content: { "application/json": { schema: reviewRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Avaliação criada ou substituída.", Review),
    400: errorResponse("Avaliação inválida."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
  },
});

registry.registerPath({
  method: "delete",
  path: "/books/{id}/reviews",
  tags: ["Avaliações e citações"],
  summary: "Excluir a avaliação de um livro",
  request: { params: bookIdParams },
  responses: {
    204: noContent,
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro ou avaliação não encontrado."),
  },
});

registry.registerPath({
  method: "post",
  path: "/books/{id}/quotes",
  tags: ["Avaliações e citações"],
  summary: "Adicionar uma citação",
  request: {
    params: bookIdParams,
    body: {
      description: "Texto obrigatório e página opcional.",
      content: { "application/json": { schema: quoteCreateRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Citação criada.", Quote),
    400: errorResponse("Citação inválida ou página além do total do livro."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
  },
});

registry.registerPath({
  method: "patch",
  path: "/books/{id}/quotes/{quoteId}",
  tags: ["Avaliações e citações"],
  summary: "Editar uma citação",
  request: {
    params: bookQuoteParams,
    body: {
      description: "Informe pelo menos um dos campos. page_number aceita null para remover a página.",
      content: { "application/json": { schema: quoteUpdateRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Citação atualizada.", Quote),
    400: errorResponse("Dados da citação inválidos."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro ou citação não encontrado."),
  },
});

registry.registerPath({
  method: "delete",
  path: "/books/{id}/quotes/{quoteId}",
  tags: ["Avaliações e citações"],
  summary: "Excluir uma citação",
  request: { params: bookQuoteParams },
  responses: {
    204: noContent,
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro ou citação não encontrado."),
  },
});

registry.registerPath({
  method: "get",
  path: "/quotes",
  tags: ["Avaliações e citações"],
  summary: "Listar todas as citações da conta",
  responses: {
    200: {
      description: "Citações em ordem decrescente de criação, acompanhadas do título e autor do livro.",
      content: { "application/json": { schema: z.array(QuoteListItem) } },
    },
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "get",
  path: "/decorations",
  tags: ["Decorações"],
  summary: "Consultar catálogo, desbloqueios e progresso",
  request: {
    query: decorationFilterQuerySchema,
  },
  responses: {
    200: jsonResponse("Catálogo compartilhado e estado de desbloqueio/posicionamento da conta.", DecorationsCatalog),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "post",
  path: "/me/shelves/{shelfId}/decorations",
  tags: ["Decorações"],
  summary: "Posicionar uma decoração desbloqueada",
  description: "Cada decoração ocupa 1 ou 2 espaços na prateleira, conforme o catálogo. A capacidade física total é de 12 espaços.",
  request: {
    params: shelfDecorationParams,
    body: {
      description: "Identificador do item do catálogo e primeira posição ocupada.",
      content: { "application/json": { schema: addDecorationSchema } },
    },
  },
  responses: {
    201: jsonResponse("Decoração posicionada.", ShelfDecorationCreated),
    400: errorResponse("Identificador, chave ou posição inválida."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    403: errorResponse("Decoração ainda bloqueada pelo progresso."),
    404: errorResponse("Prateleira ou decoração não encontrada."),
    409: errorResponse("Decoração já posicionada, capacidade excedida ou sobreposição física."),
  },
});

registry.registerPath({
  method: "delete",
  path: "/me/decorations/{id}",
  tags: ["Decorações"],
  summary: "Retirar uma decoração da estante",
  description: "Retirar uma peça da prateleira não remove o desbloqueio conquistado no nível atual.",
  request: { params: decorationIdParams },
  responses: {
    204: noContent,
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Decoração posicionada não encontrada."),
  },
});

registry.registerPath({
  method: "get",
  path: "/me/shelves",
  tags: ["Estante física"],
  summary: "Consultar o layout das prateleiras",
  responses: {
    200: jsonResponse("Prateleiras e respectivos livros/decorações posicionados.", Shelves),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "post",
  path: "/me/shelves",
  tags: ["Estante física"],
  summary: "Adicionar uma prateleira",
  description: "A criação é uma ação explícita e retorna a próxima ordem da estante.",
  responses: {
    201: jsonResponse("Prateleira criada.", ShelfCreated),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
  },
});

registry.registerPath({
  method: "delete",
  path: "/me/shelves/{id}",
  tags: ["Estante física"],
  summary: "Excluir uma prateleira vazia",
  description: "Prateleiras com livros ou decorações não podem ser excluídas.",
  request: { params: shelfIdParams },
  responses: {
    204: noContent,
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Prateleira não encontrada."),
    409: errorResponse("A prateleira ainda contém itens."),
  },
});

registry.registerPath({
  method: "put",
  path: "/me/shelf-layout",
  tags: ["Estante física"],
  summary: "Salvar a organização completa da estante",
  description: "O corpo deve conter todas as prateleiras, livros e decorações posicionados. O backend rejeita listas incompletas, IDs repetidos, sobreposições e capacidade física acima de doze espaços. Nenhum item é movido automaticamente.",
  request: {
    body: {
      description: "Layout completo, com posições explícitas dos livros e das decorações.",
      content: { "application/json": { schema: shelfLayoutSchema } },
    },
  },
  responses: {
    200: jsonResponse("Layout persistido e retornado.", ShelfLayoutSaved),
    400: errorResponse("Layout incompleto, IDs repetidos ou posições inválidas/sobrepostas."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    409: errorResponse("Conflito de concorrência ou alteração simultânea do layout."),
  },
});

registry.registerPath({
  method: "put",
  path: "/books/{id}/cover",
  tags: ["Capas de livros"],
  summary: "Enviar ou substituir manualmente a capa de um livro",
  description: "Envie os bytes da imagem sem multipart/form-data. Formatos aceitos: JPEG, PNG e WebP. Limite de 5 MiB e 25 megapixels. A imagem é validada pelo conteúdo real antes de ser persistida.",
  request: {
    params: bookIdParams,
    headers: z.object({
      "x-file-name": z.string().max(255).optional().meta({ description: "Nome original opcional do arquivo. O backend sanitiza o nome." }),
    }),
    body: {
      description: "Corpo binário da imagem (não enviar JSON nem multipart).",
      content: {
        "image/jpeg": { schema: z.string().meta({ format: "binary" }) },
        "image/png": { schema: z.string().meta({ format: "binary" }) },
        "image/webp": { schema: z.string().meta({ format: "binary" }) },
      },
    },
  },
  responses: {
    200: jsonResponse("Metadados da capa salva.", BookCoverSaved),
    400: errorResponse("Arquivo vazio, corrompido ou inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro não encontrado na conta autenticada."),
    413: errorResponse("Arquivo excede 5 MiB ou os limites de imagem configurados."),
    415: errorResponse("MIME declarado não corresponde a um formato aceito."),
    429: errorResponse("Limite de uploads de capa atingido."),
  },
});

registry.registerPath({
  method: "post",
  path: "/books/{id}/cover/import",
  tags: ["Capas de livros"],
  summary: "Importar a capa do catálogo Open Library",
  description: "O backend baixa a capa a partir da URL oficial associada ao livro, valida os bytes e persiste no PostgreSQL. Uma capa manual existente nunca é substituída pela importação.",
  request: { params: bookIdParams },
  responses: {
    200: jsonResponse("Metadados da capa importada.", BookCoverSaved),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro ou capa de catálogo não encontrada."),
    409: errorResponse("Já existe capa manual ou os dados do catálogo mudaram durante a importação."),
    502: errorResponse("A resposta do provedor não contém uma imagem válida ou excede os limites aceitos."),
    503: errorResponse("A integração de importação está indisponível."),
    429: errorResponse("Limite de importações de capa atingido."),
  },
});

registry.registerPath({
  method: "get",
  path: "/books/{id}/cover",
  tags: ["Capas de livros"],
  summary: "Recuperar a capa persistida de um livro",
  description: "Retorna os bytes da imagem com Content-Type real, Content-Disposition inline e Cache-Control private, no-store.",
  request: { params: bookIdParams },
  responses: {
    200: {
      description: "Bytes da imagem persistida.",
      headers: {
        "Content-Disposition": { schema: { type: "string", example: "inline" } },
        "X-Content-Type-Options": { schema: { type: "string", example: "nosniff" } },
        "Cache-Control": { schema: { type: "string", example: "private, no-store" } },
      },
      content: {
        "image/jpeg": { schema: z.string().meta({ format: "binary" }) },
        "image/png": { schema: z.string().meta({ format: "binary" }) },
        "image/webp": { schema: z.string().meta({ format: "binary" }) },
      },
    },
    400: errorResponse("Identificador inválido."),
    401: errorResponse("Sessão ausente, expirada ou inválida."),
    404: errorResponse("Livro ou capa não encontrada."),
  },
});

const generator = new OpenApiGeneratorV3(registry.definitions);

export const openApiDocument = generator.generateDocument({
  openapi: "3.0.3",
  info: {
    title: "Estante Literária API",
    version: "1.0.0",
    description: [
      "API HTTP da Estante Literária.",
      "",
      "As operações de conta, livros, estante, decorações e capas exigem uma sessão válida, enviada como Bearer token hexadecimal de 64 caracteres.",
      "O banco de dados armazena a capa manual/importada em BYTEA. Os endpoints de capa aceitam JPEG, PNG e WebP com limite de 5 MiB.",
      "A busca bibliográfica e a importação de capas utilizam exclusivamente a Open Library.",
    ].join("\n"),
    contact: { name: "Equipe Estante Literária" },
    license: { name: "Projeto acadêmico" },
  },
  servers: [{ url: "/api", description: "Servidor da API atual" }],
  tags: [
    { name: "Sistema", description: "Disponibilidade e estado operacional." },
    { name: "Autenticação", description: "Cadastro, login e encerramento de sessão." },
    { name: "Conta", description: "Perfil e progresso do usuário autenticado." },
    { name: "Livros", description: "Cadastro, consulta, atualização e exclusão de livros." },
    { name: "Capas de livros", description: "Upload binário, importação da Open Library e recuperação de capas persistidas." },
    { name: "Catálogo", description: "Busca bibliográfica na Open Library." },
    { name: "Avaliações e citações", description: "Avaliações e trechos associados aos livros." },
    { name: "Estante física", description: "Prateleiras, posições e layout completo." },
    { name: "Decorações", description: "Catálogo, desbloqueios e posicionamento de decorações." },
    { name: "Compatibilidade", description: "Endpoints legados mantidos para responder descontinuação explícita." },
  ],
  security: [{ [bearerAuth.name]: [] }],
});

