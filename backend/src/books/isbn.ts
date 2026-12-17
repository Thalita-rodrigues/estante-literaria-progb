import { AppError } from "../errors";

export function isbn13CheckDigit(firstTwelve: string): string {
  const sum = [...firstTwelve].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return String((10 - (sum % 10)) % 10);
}

export function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) return false;
  const sum = [...value].reduce(
    (total, character, index) =>
      total + (character === "X" ? 10 : Number(character)) * (10 - index),
    0,
  );
  return sum % 11 === 0;
}

export function isValidIsbn13(value: string): boolean {
  return (
    /^\d{13}$/.test(value) &&
    (value.startsWith("978") || value.startsWith("979")) &&
    isbn13CheckDigit(value.slice(0, 12)) === value[12]
  );
}

export function isbn10ToIsbn13(value: string): string {
  const base = `978${value.slice(0, 9)}`;
  return `${base}${isbn13CheckDigit(base)}`;
}

export function canonicalizeIsbn(
  isbn10: string | null,
  isbn13: string | null,
): string | null {
  let from10: string | null = null;
  let from13: string | null = null;

  if (isbn10 !== null) {
    if (!/^\d{9}[\dX]$/.test(isbn10)) {
      throw new AppError(
        400,
        "O ISBN-10 deve ter nove dígitos e um dígito verificador válido.",
        "INVALID_ISBN",
      );
    }
    if (!isValidIsbn10(isbn10)) {
      throw new AppError(
        400,
        "O dígito verificador do ISBN-10 é inválido.",
        "INVALID_ISBN",
      );
    }
    from10 = isbn10ToIsbn13(isbn10);
  }

  if (isbn13 !== null) {
    if (!/^\d{13}$/.test(isbn13) || !(isbn13.startsWith("978") || isbn13.startsWith("979"))) {
      throw new AppError(
        400,
        "O ISBN-13 deve ter 13 dígitos e começar com 978 ou 979.",
        "INVALID_ISBN",
      );
    }
    if (!isValidIsbn13(isbn13)) {
      throw new AppError(
        400,
        "O dígito verificador do ISBN-13 é inválido.",
        "INVALID_ISBN",
      );
    }
    from13 = isbn13;
  }

  if (from10 && from13 && from10 !== from13) {
    throw new AppError(
      400,
      "O ISBN-10 e o ISBN-13 informados não identificam a mesma edição.",
      "INVALID_ISBN",
    );
  }

  return from13 ?? from10;
}
