// As regras visuais e os contratos são compartilhados por web, mobile e API.
export const PAGES_PER_LEVEL = 250;
export const SHELF_CAPACITY = 12;
export const DECORATION_SLOT_SIZE = 1;
export const MAX_DECORATION_START = SHELF_CAPACITY;

export interface DecorationDefinition {
  id: string;
  name: string;
  level: number;
  asset: string;
  slotSize: 1 | 2;
  /** Largura visual da arte em pixels no modo detalhado; preserva a proporção original. */
  displayWidth: number;
  /** Correção vertical em pixels: valores positivos aproximam a base visível da madeira. */
  shelfOffsetY: number;
  /** Indica uma arte que cruza a borda frontal da madeira, como o pingente do colar. */
  hangsOverFrontEdge?: boolean;
  /** Campos legados mantidos temporariamente enquanto Web/Mobile migram para os assets reais. */
  symbol?: string;
  description?: string;
}

export const DECORATIONS: readonly DecorationDefinition[] = [
  { id: "suculenta", name: "Suculenta", level: 1, asset: "unlockable-suculenta-vaso-rosa.webp", slotSize: 1, displayWidth: 68, shelfOffsetY: 6, symbol: "🌿", description: "Um pouco de verde para começar." },
  { id: "xicara-cha", name: "Xícara de chá", level: 2, asset: "unlockable-xicara-floral-pires.webp", slotSize: 1, displayWidth: 68, shelfOffsetY: 6, symbol: "☕", description: "Uma pausa entre capítulos." },
  // A ilustração da vela tem 45 px transparentes na base; 9 px alinham o pote à madeira.
  { id: "vela-ambar", name: "Vela âmbar", level: 3, asset: "unlockable-vela-pote-ambar.webp", slotSize: 1, displayWidth: 71, shelfOffsetY: 14, symbol: "🕯️", description: "Luz suave para suas histórias." },
  // Pequena correção óptica para apoiar visualmente o corpo do gato na tábua.
  { id: "gatinho", name: "Gatinho", level: 4, asset: "unlockable-gatinho-tricolor-dormindo.webp", slotSize: 2, displayWidth: 128, shelfOffsetY: 6, symbol: "🐈", description: "Sua companhia silenciosa." },
  { id: "flores-campo", name: "Flores do campo", level: 5, asset: "unlockable-vaso-azul-buque.webp", slotSize: 2, displayWidth: 105, shelfOffsetY: 6, symbol: "🌷", description: "Cor para o seu cantinho." },
  { id: "luminaria", name: "Luminária", level: 6, asset: "unlockable-luminaria-tiffany.webp", slotSize: 2, displayWidth: 88, shelfOffsetY: 6, symbol: "💡", description: "Só mais um capítulo." },
  { id: "globo-historias", name: "Globo de histórias", level: 7, asset: "unlockable-globo-terrestre.webp", slotSize: 1, displayWidth: 66, shelfOffsetY: 6, symbol: "🌎", description: "Mundos que a leitura abre." },
  { id: "lua-dourada", name: "Lua dourada", level: 9, asset: "unlockable-luminaria-lua-crescente.webp", slotSize: 1, displayWidth: 67, shelfOffsetY: 6, symbol: "🌙", description: "Para quem lê até sonhando." },
  { id: "pocao-dourada", name: "Poção dourada", level: 10, asset: "unlockable-pocao-dourada.webp", slotSize: 1, displayWidth: 46, shelfOffsetY: 6, description: "Essência luminosa para noites de leitura." },
  // Compensa 16 px transparentes na base do asset do lampião.
  { id: "lampiao-antigo", name: "Lampião antigo", level: 11, asset: "unlockable-lampiao-antigo.webp", slotSize: 1, displayWidth: 63, shelfOffsetY: 10, description: "Um brilho clássico para guiar cada página." },
  { id: "ampulheta", name: "Ampulheta", level: 12, asset: "unlockable-ampulheta.webp", slotSize: 1, displayWidth: 58, shelfOffsetY: 6, description: "O tempo desacelera quando a história prende." },
  { id: "bussola-antiga", name: "Bússola antiga", level: 13, asset: "unlockable-bussola-antiga.webp", slotSize: 1, displayWidth: 53, shelfOffsetY: 6, description: "Rumo às próximas jornadas literárias." },
  { id: "passarinho-decorativo", name: "Passarinho decorativo", level: 14, asset: "unlockable-passarinho-decorativo.webp", slotSize: 1, displayWidth: 68, shelfOffsetY: 6, description: "Um detalhe delicado em madeira entalhada." },
  { id: "pena-e-tinteiro", name: "Pena e tinteiro", level: 15, asset: "unlockable-pena-e-tinteiro.webp", slotSize: 1, displayWidth: 45, shelfOffsetY: 6, description: "Para anotar ideias, resenhas e versos." },
  { id: "cesta-de-cartas", name: "Cesta de cartas", level: 16, asset: "unlockable-cesta-de-cartas.webp", slotSize: 1, displayWidth: 80, shelfOffsetY: 6, description: "Memórias e correspondências guardadas com carinho." },
  { id: "colar-pingente-azul", name: "Colar pingente azul", level: 17, asset: "unlockable-colar-pingente-azul.webp", slotSize: 1, displayWidth: 68, shelfOffsetY: 34, hangsOverFrontEdge: true, description: "Um amuleto azul-escuro apoiado na prateleira." },
  { id: "caixa-musical-floral", name: "Caixa musical floral", level: 18, asset: "unlockable-caixa-musical-floral-verde.webp", slotSize: 1, displayWidth: 80, shelfOffsetY: 6, description: "Melodia suave entre livros e flores." },
  { id: "caixa-musical-bailarina", name: "Caixa musical bailarina", level: 19, asset: "unlockable-caixa-musical-bailarina.webp", slotSize: 1, displayWidth: 80, shelfOffsetY: 6, description: "A recompensa máxima para uma estante inesquecível." },
];

export function getDecorationSlotSize(decorationKey: string): 1 | 2 {
  return DECORATIONS.find((item) => item.id === decorationKey)?.slotSize ?? 1;
}

export interface ShelfOccupancyDecoration {
  decoration_key: string;
  position_start: number;
}

export function getShelfOccupancySlots(
  bookCount: number,
  decorations: readonly Pick<ShelfOccupancyDecoration, "decoration_key">[],
): number {
  return (
    bookCount +
    decorations.reduce((sum, d) => sum + getDecorationSlotSize(d.decoration_key), 0)
  );
}

export function buildShelfOccupiedSlots(
  bookPositions: readonly number[],
  decorations: readonly ShelfOccupancyDecoration[],
): Set<number> {
  const occupied = new Set<number>();
  for (const position of bookPositions) {
    occupied.add(position);
  }
  for (const decoration of decorations) {
    const slotSize = getDecorationSlotSize(decoration.decoration_key);
    for (let offset = 0; offset < slotSize; offset += 1) {
      occupied.add(decoration.position_start + offset);
    }
  }
  return occupied;
}

export function canPlaceBookAtPosition(
  bookPositions: readonly number[],
  decorations: readonly ShelfOccupancyDecoration[],
  position: number,
): boolean {
  if (position < 1 || position > SHELF_CAPACITY) return false;
  if (getShelfOccupancySlots(bookPositions.length, decorations) + 1 > SHELF_CAPACITY) {
    return false;
  }
  return !buildShelfOccupiedSlots(bookPositions, decorations).has(position);
}

export function canPlaceDecorationAtPosition(
  bookPositions: readonly number[],
  decorations: readonly ShelfOccupancyDecoration[],
  decorationKey: string,
  positionStart: number,
): boolean {
  const slotSize = getDecorationSlotSize(decorationKey);
  if (positionStart < 1 || positionStart + slotSize - 1 > SHELF_CAPACITY) {
    return false;
  }
  if (getShelfOccupancySlots(bookPositions.length, decorations) + slotSize > SHELF_CAPACITY) {
    return false;
  }
  const occupied = buildShelfOccupiedSlots(bookPositions, decorations);
  for (let offset = 0; offset < slotSize; offset += 1) {
    if (occupied.has(positionStart + offset)) return false;
  }
  return true;
}

export function findFirstFreeDecorationStartOnShelf(
  bookPositions: readonly number[],
  decorations: readonly ShelfOccupancyDecoration[],
  decorationKey: string,
): number | null {
  const slotSize = getDecorationSlotSize(decorationKey);
  const maxStart = SHELF_CAPACITY - slotSize + 1;
  for (let pos = 1; pos <= maxStart; pos += 1) {
    if (canPlaceDecorationAtPosition(bookPositions, decorations, decorationKey, pos)) {
      return pos;
    }
  }
  return null;
}

export const THEMES = [
  {
    id: "oak",
    name: "Carvalho",
    level: 1,
    wood: "#b78251",
    wall: "#f2e9da",
    accent: "#315448",
  },
  {
    id: "sage",
    name: "Jardim de sálvia",
    level: 3,
    wood: "#799084",
    wall: "#e9eee7",
    accent: "#315448",
  },
  {
    id: "rose",
    name: "Pétala de rosa",
    level: 5,
    wood: "#b47b85",
    wall: "#f5e9e9",
    accent: "#7c4e65",
  },
  {
    id: "night",
    name: "Noite literária",
    level: 8,
    wood: "#58536d",
    wall: "#e5e3ec",
    accent: "#4d4669",
  },
] as const;

export type SpineSize = "pequeno" | "medio" | "grande";
export type CatalogProvider = "open_library";
export type ReadingStatusLabel = "Quero ler" | "Lendo" | "Concluído";
export type DecorationStatusFilter = "all" | "unlocked" | "locked" | "placed" | "available";

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Review {
  id: number;
  rating: number;
  opinion: string | null;
}

export interface Quote {
  id: number;
  book_id: number;
  quote_text: string;
  page_number: number | null;
  title?: string;
  author?: string | null;
  quote_card_color?: string | null;
}

export interface Book {
  id: number;
  user_id: number;
  shelf_id?: number;
  shelf_position?: number;
  title: string;
  author: string | null;
  publisher: string | null;
  total_pages: number | null;
  pages_read: number;
  publication_date?: string | null;
  edition_label?: string | null;
  isbn_10?: string | null;
  isbn_13?: string | null;
  source_provider?: CatalogProvider | null;
  spine_color: string;
  spine_size: SpineSize;
  quote_card_color?: string | null;
  external_cover_url?: string | null;
  cover_url: string | null;
  source_id: string | null;
  created_at: string;
  rating?: number | null;
  review?: Review | null;
  quotes?: Quote[];
}

export type BookInput = Pick<
  Book,
  | "title"
  | "author"
  | "publisher"
  | "total_pages"
  | "pages_read"
  | "spine_color"
  | "spine_size"
  | "cover_url"
  | "source_id"
> & Partial<Pick<Book,
  | "publication_date"
  | "edition_label"
  | "isbn_10"
  | "isbn_13"
  | "source_provider"
  | "quote_card_color"
  | "external_cover_url"
>> & {
  confirm_possible_duplicate?: boolean;
};

/** Resultado padronizado da busca externa, pronto para preencher BookInput. */
export interface CatalogBook {
  title: string;
  author: string | null;
  publisher: string | null;
  publication_date: string | null;
  edition_label: string | null;
  isbn_10: string | null;
  isbn_13: string | null;
  total_pages: number | null;
  source_provider: "open_library";
  source_id: string;
  cover_url: string | null;
}

export function progress(totalPages: number) {
  const total = Math.max(0, Math.floor(totalPages));
  const level = Math.floor(total / PAGES_PER_LEVEL) + 1;
  return {
    totalPages: total,
    level,
    inLevel: total % PAGES_PER_LEVEL,
    pagesToNext: PAGES_PER_LEVEL - (total % PAGES_PER_LEVEL),
    nextLevelAt: level * PAGES_PER_LEVEL,
    percent: ((total % PAGES_PER_LEVEL) / PAGES_PER_LEVEL) * 100,
  };
}

export type Profile = User &
  ReturnType<typeof progress> & {
    totalBooks: number;
    finishedBooks: number;
    theme: string;
    decorations: string[];
    unlockedDecorations: string[];
  };

export interface DecorationCatalogItem extends DecorationDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  placed: boolean;
  placedCount: number;
  availableToPlace: boolean;
}

export interface DecorationsCatalogResponse extends ReturnType<typeof progress> {
  decorations: DecorationCatalogItem[];
  nextUnlock: (DecorationDefinition & { pagesToUnlock: number }) | null;
}

export interface ShelfDecoration {
  id: number;
  user_id: number;
  shelf_id: number;
  decoration_key: string;
  position_start: number;
  created_at: string;
}

export interface ShelfBookItem {
  id: number;
  title: string;
  author: string | null;
  total_pages: number | null;
  pages_read: number;
  spine_size: SpineSize;
  spine_color: string;
  quote_card_color: string | null;
  external_cover_url: string | null;
  cover_url: string | null;
  shelf_position: number;
  reading_status: ReadingStatusLabel;
  rating: number | null;
}

export interface ShelfDecorationItem {
  id: number;
  decoration_key: string;
  position_start: number;
}

export interface Shelf {
  id: number;
  shelf_order: number;
  books: ShelfBookItem[];
  decorations: ShelfDecorationItem[];
}

export interface ShelvesResponse {
  shelves: Shelf[];
}

export interface ShelfLayoutPayload {
  shelves: Array<{
    id: number;
    books: Array<{ id: number; position: number }>;
    decorations: Array<{ id: number; position_start: number }>;
  }>;
}

export interface BookCoverMetadata {
  book_id: number;
  user_id: number;
  original_filename: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp";
  byte_size: number;
  file_sha256: string;
  created_at: string;
  updated_at: string;
  width: number;
  height: number;
}

export function readingStatus(book: Pick<Book, "pages_read" | "total_pages">): ReadingStatusLabel {
  if (book.total_pages && book.pages_read >= book.total_pages)
    return "Concluído";
  return book.pages_read > 0 ? "Lendo" : "Quero ler";
}

export const emptyBook: BookInput = {
  title: "",
  author: "",
  publisher: "",
  total_pages: null,
  pages_read: 0,
  spine_color: "#8d5557",
  spine_size: "medio",
  cover_url: null,
  source_id: null,
  publication_date: null,
  edition_label: null,
  isbn_10: null,
  isbn_13: null,
  source_provider: null,
};

export function formatNumber(n: number) {
  return n.toLocaleString("pt-BR");
}

export { DESIGN_TOKENS } from "./design-tokens";

