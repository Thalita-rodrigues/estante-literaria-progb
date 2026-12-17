import { pool } from "../src/db";
import { authRepository } from "../src/auth/auth.repository";
import { authService } from "../src/auth/auth.service";
import { booksService } from "../src/books/books.service";
import { decorationsService } from "../src/decorations/decorations.service";
import { shelfService } from "../src/shelf/shelf.service";

const DEMO_EMAIL = "demo@estante.local";
const DEMO_NAME = "Leitora Demo";

const demoBooks = [
  {
    title: "Babel",
    author: "R. F. Kuang",
    total_pages: 591,
    pages_read: 473,
    spine_size: "grande",
  },
  {
    title: "O Hobbit",
    author: "J. R. R. Tolkien",
    total_pages: 336,
    pages_read: 210,
    spine_size: "medio",
  },
  {
    title: "Orgulho e Preconceito",
    author: "Jane Austen",
    total_pages: 424,
    pages_read: 424,
    spine_size: "grande",
  },
  {
    title: "A biblioteca da meia-noite",
    author: "Matt Haig",
    total_pages: 308,
    pages_read: 80,
    spine_size: "medio",
  },
  {
    title: "O jardim secreto",
    author: "Frances Hodgson Burnett",
    total_pages: 288,
    pages_read: 0,
    spine_size: "pequeno",
  },
  {
    title: "Pequenas mulheres",
    author: "Louisa May Alcott",
    total_pages: 560,
    pages_read: 0,
    spine_size: "grande",
  },
] as const;

async function main(): Promise<void> {
  const existingUser = await authRepository(pool).findEmail(DEMO_EMAIL);

  if (existingUser) {
    console.log(
      "A conta de demonstração já existe. Nenhum dado, senha ou sessão foi alterado.",
    );
    return;
  }

  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 8 || password.length > 128) {
    throw new Error(
      "Defina DEMO_PASSWORD no backend/.env com uma senha local de 8 a 128 caracteres.",
    );
  }

  let createdUserId: number | null = null;

  try {
    const auth = authService(pool);
    const registration = await auth.register({
      name: DEMO_NAME,
      email: DEMO_EMAIL,
      password,
    });

    createdUserId = Number(registration.user.id);

    // O cadastro oficial cria a sessão; ela é revogada porque o script não
    // deve deixar um token de demonstração ativo ou imprimir credenciais.
    await auth.logout(registration.token);

    const userId = createdUserId;
    const books = booksService(pool);
    let babelId: number | null = null;

    for (const bookData of demoBooks) {
      const createdBook = await books.create(userId, bookData);
      if (bookData.title === "Babel") {
        babelId = Number(createdBook.id);
      }
    }

    if (babelId === null) {
      throw new Error("O livro de demonstração Babel não foi criado.");
    }

    await books.review(userId, babelId, {
      rating: 4.5,
      opinion: "Avaliação fictícia incluída para demonstrar o recurso.",
    });

    await books.quote(userId, babelId, {
      quote_text:
        "Exemplo de citação para demonstração; não é um trecho literal da obra.",
      page_number: 473,
    });

    const { shelves } = await shelfService(pool).list(userId);
    const firstShelf = shelves[0];

    if (!firstShelf) {
      throw new Error("A conta de demonstração não possui a primeira prateleira.");
    }

    // Os seis livros ocupam as posições 1–6; a suculenta ocupa 7–8.
    await decorationsService(pool).add(userId, Number(firstShelf.id), {
      decoration_key: "suculenta",
      position_start: 7,
    });

    console.log(
      "Conta de demonstração criada: 6 livros, 1 avaliação, 1 citação identificada como demonstrativa e 1 decoração posicionada.",
    );
  } catch (error) {
    // Se o preenchimento falhar, remove somente a conta criada nesta execução.
    // As FKs em cascata removem os dados dependentes dessa conta.
    if (createdUserId !== null) {
      try {
        await pool.query("DELETE FROM users WHERE id = $1", [createdUserId]);
        console.error(
          "O preenchimento falhou; a conta criada nesta execução foi removida.",
        );
      } catch (cleanupError) {
        console.error(
          "ATENÇÃO: o preenchimento falhou e não foi possível remover a conta criada. Verifique a conta demo antes de executar novamente.",
          cleanupError,
        );
      }
    }

    throw error;
  }
}

void main()
  .catch((error: unknown) => {
    console.error(
      "Falha ao preparar os dados de demonstração:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
