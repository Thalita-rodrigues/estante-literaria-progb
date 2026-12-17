import "dotenv/config";

export interface AppConfig {
  port: number;
  host: string;
  origins: string[];
  openLibraryContact: string | null;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT deve ser um inteiro de 1 a 65535.");
  return {
    port,
    host: process.env.HOST ?? "127.0.0.1",
    origins: (
      process.env.WEB_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173"
    )
      .split(",")
      .map((value) => value.trim()),
    openLibraryContact: process.env.OPEN_LIBRARY_CONTACT?.trim() || null,
  };
}
