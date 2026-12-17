import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { AppError } from "../src/errors";
import {
  MAX_COVER_SIZE_BYTES,
  validateBookCover,
} from "../src/books/cover-validation";

const IMAGE_WIDTH = 8;
const IMAGE_HEIGHT = 6;

async function createImage(format: "jpeg" | "png" | "webp"): Promise<Buffer> {
  return sharp({
    create: {
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
      channels: 4,
      background: { r: 82, g: 121, b: 156, alpha: 1 },
    },
  })
    .toFormat(format)
    .toBuffer();
}

function hasErrorCode(code: string) {
  return (error: unknown): boolean =>
    error instanceof AppError && error.code === code;
}

function corruptPngIdatCrc(png: Buffer): Buffer {
  const corrupted = Buffer.from(png);
  let offset = 8;

  while (offset + 12 <= corrupted.length) {
    const chunkLength = corrupted.readUInt32BE(offset);
    const type = corrupted.toString("ascii", offset + 4, offset + 8);
    const crcOffset = offset + 8 + chunkLength;

    if (crcOffset + 4 > corrupted.length) break;
    if (type === "IDAT") {
      corrupted[crcOffset] = corrupted[crcOffset]! ^ 0xff;
      return corrupted;
    }
    offset = crcOffset + 4;
  }

  throw new Error("A imagem PNG de teste nao contem chunk IDAT.");
}

test("aceita JPEG, PNG e WebP validos e identifica o conteudo real", async () => {
  const cases = [
    { format: "jpeg", mimeType: "image/jpeg" },
    { format: "png", mimeType: "image/png" },
    { format: "webp", mimeType: "image/webp" },
  ] as const;

  for (const item of cases) {
    const fileData = await createImage(item.format);
    const result = await validateBookCover(fileData, item.mimeType);

    assert.equal(result.mimeType, item.mimeType);
    assert.equal(result.byteSize, fileData.length);
    assert.equal(result.width, IMAGE_WIDTH);
    assert.equal(result.height, IMAGE_HEIGHT);
    assert.equal(
      result.fileSha256,
      createHash("sha256").update(fileData).digest("hex"),
    );
  }
});

test("aceita MIME com parametro e normaliza maiusculas/minusculas", async () => {
  const fileData = await createImage("jpeg");
  const result = await validateBookCover(fileData, "IMAGE/JPEG; charset=binary");

  assert.equal(result.mimeType, "image/jpeg");
});

test("rejeita MIME declarado diferente do formato real", async () => {
  const fileData = await createImage("png");

  await assert.rejects(
    validateBookCover(fileData, "image/jpeg"),
    hasErrorCode("COVER_MIME_MISMATCH"),
  );
});

test("rejeita arquivo vazio e conteudo que nao e uma imagem", async () => {
  await assert.rejects(
    validateBookCover(Buffer.alloc(0)),
    hasErrorCode("INVALID_COVER"),
  );

  await assert.rejects(
    validateBookCover(Buffer.from("isto nao e uma imagem")),
    hasErrorCode("INVALID_COVER"),
  );
});

test("rejeita formatos fora da lista permitida", async () => {
  const gif = Buffer.from(
    "R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",
    "base64",
  );

  await assert.rejects(
    validateBookCover(gif, "image/gif"),
    hasErrorCode("UNSUPPORTED_COVER_FORMAT"),
  );
});

test("rejeita arquivos acima de 5 MiB antes de tentar decodificar", async () => {
  const oversized = Buffer.alloc(MAX_COVER_SIZE_BYTES + 1);

  await assert.rejects(
    validateBookCover(oversized, "image/png"),
    hasErrorCode("COVER_TOO_LARGE"),
  );
});


test("rejeita dimensões acima de 25 megapixels com erro específico", async () => {
  const oversizedImage = await sharp({
    create: {
      width: 5_001,
      height: 5_001,
      channels: 3,
      background: "#000000",
    },
  })
    .png()
    .toBuffer();

  await assert.rejects(
    validateBookCover(oversizedImage, "image/png"),
    hasErrorCode("COVER_DIMENSIONS_TOO_LARGE"),
  );
});

test("rejeita PNG sem o chunk final IEND", async () => {
  const validPng = await createImage("png");
  const truncatedPng = validPng.subarray(0, validPng.length - 12);

  await assert.rejects(
    validateBookCover(truncatedPng, "image/png"),
    hasErrorCode("INVALID_COVER"),
  );
});

test("rejeita PNG com CRC de chunk IDAT adulterado", async () => {
  const validPng = await createImage("png");
  const corruptedPng = corruptPngIdatCrc(validPng);

  await assert.rejects(
    validateBookCover(corruptedPng, "image/png"),
    hasErrorCode("INVALID_COVER"),
  );
});
