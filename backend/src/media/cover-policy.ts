export const MAX_COVER_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_COVER_PIXELS = 25_000_000;
export const MAX_COVER_FILENAME_LENGTH = 255;

export const COVER_MIME_BY_FORMAT = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export type BookCoverMimeType =
  (typeof COVER_MIME_BY_FORMAT)[keyof typeof COVER_MIME_BY_FORMAT];

export const COVER_EXTENSION_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const satisfies Record<BookCoverMimeType, string>;
