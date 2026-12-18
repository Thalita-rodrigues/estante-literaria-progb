export const NAVIGATION_ITEMS = [
  { id: "shelf", icon: "▥", label: "Estante" },
  { id: "books", icon: "▤", label: "Leituras" },
  { id: "quotes", icon: "❞", label: "Citações" },
  { id: "decor", icon: "✦", label: "Decorar" },
] as const;

export type LibraryScreenId = (typeof NAVIGATION_ITEMS)[number]["id"];
