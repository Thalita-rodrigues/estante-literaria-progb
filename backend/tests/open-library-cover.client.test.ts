import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../src/errors";
import { createOpenLibraryCoverClient } from "../src/catalog/open-library-cover.client";

const COVER_URL = "https://covers.openlibrary.org/b/id/12345-M.jpg";
const ARCHIVE_DOWNLOAD_URL =
  "https://archive.org/download/m_covers_0014/m_covers_0014_84.zip/0000012345-M.jpg";
const ARCHIVE_MIRROR_URL =
  "https://ia801601.us.archive.org/view_archive.php?archive=%2F25%2Fitems%2Fm_covers_0014%2Fm_covers_0014_84.zip&file=0000012345-M.jpg";

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location },
  });
}

function unavailable(error: unknown): boolean {
  return (
    error instanceof AppError &&
    error.status === 502 &&
    error.code === "CATALOG_COVER_UNAVAILABLE"
  );
}

test("segue somente os dois redirecionamentos autorizados e recupera a imagem", async () => {
  const image = Buffer.from("jpeg-image-content");
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const responses = [
    redirect(ARCHIVE_DOWNLOAD_URL),
    redirect(ARCHIVE_MIRROR_URL),
    new Response(new Uint8Array(image), {
      status: 200,
      headers: { "content-type": "image/jpeg" },
    }),
  ];

  const client = createOpenLibraryCoverClient({
    contact: "covers@example.test",
    minimumIntervalMs: 0,
    fetcher: async (input, init) => {
      calls.push({ url: String(input), init });
      const response = responses.shift();
      if (!response) throw new Error("O cliente fez mais requisições que o esperado.");
      return response;
    },
  });

  const downloaded = await client.download(COVER_URL);

  assert.ok(downloaded);
  assert.equal(downloaded.coverId, "12345");
  assert.deepEqual(downloaded.fileData, image);
  assert.equal(downloaded.declaredMimeType, "image/jpeg");
  assert.equal(calls.length, 3);
  assert.equal(
    calls[0].url,
    "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false",
  );
  assert.equal(calls[1].url, ARCHIVE_DOWNLOAD_URL);
  assert.equal(calls[2].url, ARCHIVE_MIRROR_URL);
  assert.ok(calls.every((call) => call.init?.redirect === "manual"));
  assert.equal(
    new Headers(calls[0].init?.headers).get("User-Agent"),
    "EstanteLiteraria/1.0 (covers@example.test)",
  );
  assert.equal(
    new Headers(calls[1].init?.headers).get("User-Agent"),
    "EstanteLiteraria/1.0",
  );
  assert.equal(
    new Headers(calls[2].init?.headers).get("User-Agent"),
    "EstanteLiteraria/1.0",
  );
});

test("rejeita redirecionamento para host não autorizado", async () => {
  let fetchCalls = 0;
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    fetcher: async () => {
      fetchCalls += 1;
      return redirect("https://example.com/cover.jpg");
    },
  });

  await assert.rejects(client.download(COVER_URL), unavailable);
  assert.equal(fetchCalls, 1);
});

test("rejeita destino archive.org que aponta para outro identificador de capa", async () => {
  let fetchCalls = 0;
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    fetcher: async () => {
      fetchCalls += 1;
      return redirect(
        "https://archive.org/download/m_covers_0014/m_covers_0014_84.zip/0000099999-M.jpg",
      );
    },
  });

  await assert.rejects(client.download(COVER_URL), unavailable);
  assert.equal(fetchCalls, 1);
});

test("rejeita espelho Archive.org com arquivo diferente do redirecionamento anterior", async () => {
  let fetchCalls = 0;
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    fetcher: async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) return redirect(ARCHIVE_DOWNLOAD_URL);
      return redirect(
        "https://ia801601.us.archive.org/view_archive.php?archive=%2F25%2Fitems%2Fm_covers_0014%2Fm_covers_0014_84.zip&file=0000099999-M.jpg",
      );
    },
  });

  await assert.rejects(client.download(COVER_URL), unavailable);
  assert.equal(fetchCalls, 2);
});

test("rejeita redirecionamento que rebaixa HTTPS para HTTP", async () => {
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    fetcher: async () => redirect(
      "http://archive.org/download/m_covers_0014/m_covers_0014_84.zip/0000012345-M.jpg",
    ),
  });

  await assert.rejects(client.download(COVER_URL), unavailable);
});

test("não permite uma terceira resposta de redirecionamento", async () => {
  let fetchCalls = 0;
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    fetcher: async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) return redirect(ARCHIVE_DOWNLOAD_URL);
      if (fetchCalls === 2) return redirect(ARCHIVE_MIRROR_URL);
      return redirect(ARCHIVE_MIRROR_URL);
    },
  });

  await assert.rejects(client.download(COVER_URL), unavailable);
  assert.equal(fetchCalls, 3);
});

test("timeout também interrompe a leitura do corpo e retorna 504", async () => {
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    requestTimeoutMs: 10,
    fetcher: async (_input, init) => {
      const signal = init?.signal;
      if (!(signal instanceof AbortSignal)) {
        throw new Error("O cliente não forneceu um AbortSignal.");
      }

      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          // AbortSignal.timeout usa um timer não referenciado; este timer mantém
          // o runner ativo enquanto o fetch simulado aguarda o cancelamento.
          const keepAlive = setTimeout(() => {
            controller.error(new Error("O timeout de teste não foi disparado."));
          }, 1_000);
          signal.addEventListener(
            "abort",
            () => {
              clearTimeout(keepAlive);
              controller.error(signal.reason);
            },
            { once: true },
          );
        },
      });

      return new Response(body, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    },
  });

  await assert.rejects(
    client.download(COVER_URL),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 504 &&
      error.code === "CATALOG_COVER_TIMEOUT",
  );
});

test("timeout durante a conexão com a Open Library retorna 504", async () => {
  const client = createOpenLibraryCoverClient({
    minimumIntervalMs: 0,
    requestTimeoutMs: 10,
    fetcher: async (_input, init) => {
      const signal = init?.signal;
      if (!(signal instanceof AbortSignal)) {
        throw new Error("O cliente não forneceu um AbortSignal.");
      }

      return new Promise<Response>((_resolve, reject) => {
        // Mantém o event loop ativo enquanto o fetch simulado aguarda o abort.
        const keepAlive = setTimeout(
          () => reject(new Error("O timeout de teste não foi disparado.")),
          1_000,
        );
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(keepAlive);
            reject(signal.reason);
          },
          { once: true },
        );
      });
    },
  });

  await assert.rejects(
    client.download(COVER_URL),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 504 &&
      error.code === "CATALOG_COVER_TIMEOUT",
  );
});
