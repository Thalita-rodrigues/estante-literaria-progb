/** Imagem obtida de uma fonte de catálogo, ainda não validada nem persistida. */
export interface CatalogCoverAsset {
  coverId: string;
  fileData: Buffer;
  declaredMimeType: string | null;
}

/** Porta da aplicação para provedores externos de capas de catálogo. */
export interface CatalogCoverProvider {
  download(coverUrl: string): Promise<CatalogCoverAsset | null>;
}
