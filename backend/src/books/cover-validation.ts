import { createHash } from "node:crypto";
import sharp from "sharp";
import { AppError } from "../errors";
import {
  COVER_MIME_BY_FORMAT,
  MAX_COVER_PIXELS,
  MAX_COVER_SIZE_BYTES,
} from "../media/cover-policy";
import type { BookCoverMimeType } from "../media/cover-policy";

export { MAX_COVER_PIXELS, MAX_COVER_SIZE_BYTES } from "../media/cover-policy";
export type { BookCoverMimeType } from "../media/cover-policy";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) === 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

export interface ValidatedBookCover {
  mimeType: BookCoverMimeType;
  byteSize: number;
  width: number;
  height: number;
  fileSha256: string;
}

const SHARP_METADATA_OPTIONS = {
  failOn: "warning" as const,
  // metadata() lê os cabeçalhos, não decodifica os pixels. O limite é aplicado
  // explicitamente depois de obter as dimensões e novamente na decodificação.
  limitInputPixels: false,
  sequentialRead: true,
};

const SHARP_DECODE_OPTIONS = {
  failOn: "warning" as const,
  limitInputPixels: MAX_COVER_PIXELS,
  sequentialRead: true,
};

function mimeTypeForFormat(format: string | undefined): BookCoverMimeType | null {
  switch (format) {
    case "jpeg":
      return COVER_MIME_BY_FORMAT.jpeg;
    case "png":
      return COVER_MIME_BY_FORMAT.png;
    case "webp":
      return COVER_MIME_BY_FORMAT.webp;
    default:
      return null;
  }
}

function invalidContainer(): never {
  throw new AppError(
    400,
    "A estrutura do arquivo de imagem está incompleta ou corrompida.",
    "INVALID_COVER",
  );
}

function pngCrc32(buffer: Buffer, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let index = start; index < end; index += 1) {
    crc = PNG_CRC_TABLE[(crc ^ buffer[index]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Confere limites, ordem, CRC e IEND de todos os chunks PNG. */
function validatePngContainer(buffer: Buffer): void {
  if (buffer.length < PNG_SIGNATURE.length || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    invalidContainer();
  }

  let offset = 8;
  let hasHeader = false;
  let hasImageData = false;
  let imageDataEnded = false;

  while (offset < buffer.length) {
    if (offset + 12 > buffer.length) invalidContainer();

    const chunkLength = buffer.readUInt32BE(offset);
    if (chunkLength > buffer.length - offset - 12) invalidContainer();

    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const crcOffset = dataStart + chunkLength;
    const chunkType = buffer.toString("ascii", typeStart, dataStart);
    if (!/^[A-Za-z]{4}$/.test(chunkType)) invalidContainer();

    const expectedCrc = buffer.readUInt32BE(crcOffset);
    const actualCrc = pngCrc32(buffer, typeStart, crcOffset);
    if (actualCrc !== expectedCrc) invalidContainer();

    if (!hasHeader && chunkType !== "IHDR") invalidContainer();

    if (chunkType === "IHDR") {
      if (hasHeader || chunkLength !== 13) invalidContainer();
      hasHeader = true;
    } else if (chunkType === "IDAT") {
      if (!hasHeader || imageDataEnded) invalidContainer();
      hasImageData = true;
    } else if (chunkType === "IEND") {
      if (chunkLength !== 0 || !hasImageData) invalidContainer();
      const endOffset = crcOffset + 4;
      if (endOffset !== buffer.length) invalidContainer();
      return;
    } else if (hasImageData) {
      imageDataEnded = true;
    }

    offset = crcOffset + 4;
  }

  // PNG exige um chunk IEND, mesmo quando os pixels já podem ser decodificados.
  invalidContainer();
}

/** Confere os marcadores externos obrigatórios de um JPEG. */
function validateJpegContainer(buffer: Buffer): void {
  if (
    buffer.length < 4 ||
    buffer[0] !== 0xff ||
    buffer[1] !== 0xd8 ||
    buffer[buffer.length - 2] !== 0xff ||
    buffer[buffer.length - 1] !== 0xd9
  ) {
    invalidContainer();
  }
}

/** Confere tamanho RIFF e limites de todos os chunks WebP. */
function validateWebpContainer(buffer: Buffer): void {
  if (
    buffer.length < 20 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP" ||
    buffer.readUInt32LE(4) !== buffer.length - 8
  ) {
    invalidContainer();
  }

  let offset = 12;
  let hasImageData = false;

  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) invalidContainer();

    const chunkType = buffer.toString("ascii", offset, offset + 4);
    const chunkLength = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLength;
    const paddedEnd = dataEnd + (chunkLength % 2);

    if (dataEnd > buffer.length || paddedEnd > buffer.length) invalidContainer();
    if (chunkType === "VP8 " || chunkType === "VP8L" || chunkType === "ANMF") {
      hasImageData = true;
    }
    offset = paddedEnd;
  }

  if (offset !== buffer.length || !hasImageData) invalidContainer();
}

function validateContainer(format: string, buffer: Buffer): void {
  switch (format) {
    case "jpeg":
      validateJpegContainer(buffer);
      return;
    case "png":
      validatePngContainer(buffer);
      return;
    case "webp":
      validateWebpContainer(buffer);
      return;
    default:
      return;
  }
}

/**
 * Valida uma imagem de capa sem confiar na extensão ou no MIME informado
 * pelo cliente. O buffer original e preservado para a camada de persistencia.
 */
export async function validateBookCover(
  fileData: Buffer,
  declaredMimeType?: string | null,
): Promise<ValidatedBookCover> {
  if (!Buffer.isBuffer(fileData) || fileData.length === 0) {
    throw new AppError(400, "Envie um arquivo de imagem válido.", "INVALID_COVER");
  }

  const byteSize = fileData.length;
  if (byteSize > MAX_COVER_SIZE_BYTES) {
    throw new AppError(
      413,
      "A imagem da capa deve ter no maximo 5 MiB.",
      "COVER_TOO_LARGE",
    );
  }

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;

  try {
    metadata = await sharp(fileData, {
      ...SHARP_METADATA_OPTIONS,
      animated: true,
    }).metadata();
  } catch {
    throw new AppError(
      400,
      "O arquivo enviado não é uma imagem válida ou está corrompido.",
      "INVALID_COVER",
    );
  }

  const mimeType = mimeTypeForFormat(metadata.format);

  if (!mimeType) {
    throw new AppError(
      415,
      "Formato de capa não permitido. Utilize JPEG, PNG ou WebP.",
      "UNSUPPORTED_COVER_FORMAT",
    );
  }

  const normalizedDeclaredMime = declaredMimeType
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();

  if (normalizedDeclaredMime && normalizedDeclaredMime !== mimeType) {
    throw new AppError(
      415,
      "O tipo informado não corresponde ao conteúdo real da imagem.",
      "COVER_MIME_MISMATCH",
    );
  }

  if (metadata.pages !== undefined && metadata.pages > 1) {
    throw new AppError(
      415,
      "Capas animadas não são permitidas. Envie uma imagem estática.",
      "ANIMATED_COVER_NOT_SUPPORTED",
    );
  }

  const { width, height } = metadata;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    !width ||
    !height ||
    width * height > MAX_COVER_PIXELS
  ) {
    throw new AppError(
      413,
      "A imagem excede o limite de 25 megapixels.",
      "COVER_DIMENSIONS_TOO_LARGE",
    );
  }

  validateContainer(metadata.format ?? "", fileData);

  try {
    // stats() exige acesso aos pixels; os parsers acima tambem verificam
    // a integridade estrutural do container, como CRC e chunk final do PNG.
    await sharp(fileData, SHARP_DECODE_OPTIONS).stats();
  } catch {
    throw new AppError(
      400,
      "A imagem está corrompida ou não pode ser decodificada por completo.",
      "INVALID_COVER",
    );
  }

  return {
    mimeType,
    byteSize,
    width,
    height,
    fileSha256: createHash("sha256").update(fileData).digest("hex"),
  };
}
