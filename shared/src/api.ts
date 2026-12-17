import type {
  Book,
  BookCoverMetadata,
  BookInput,
  CatalogBook,
  DecorationStatusFilter,
  DecorationsCatalogResponse,
  Profile,
  Quote,
  Review,
  ShelfDecoration,
  ShelfLayoutPayload,
  ShelvesResponse,
  User,
} from "./index";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ApiClient {
  token: string | null = null;
  constructor(public baseUrl: string) {}

  private buildUrl(path: string): string {
    return this.baseUrl.replace(/\/$/, "") + path;
  }

  private async executeFetch(
    path: string,
    init: RequestInit,
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      return await fetch(this.buildUrl(path), {
        ...init,
        signal: controller.signal,
        headers: {
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(init.headers ?? {}),
        },
      });
    } catch {
      throw new ApiError(
        "Não foi possível conectar. Confira a internet e se a API está em execução.",
        0,
        "NETWORK_ERROR",
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private async parseError(response: Response): Promise<never> {
    const data = await response
      .json()
      .catch(() => ({ error: { message: "Resposta inesperada da API." } }));
    throw new ApiError(
      data.error?.message ?? "Não foi possível concluir a operação.",
      response.status,
      data.error?.code,
      data.error?.details,
    );
  }

  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const response = await this.executeFetch(path, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return undefined as T;
    if (!response.ok) return this.parseError(response);
    return (await response.json()) as T;
  }

  login(email: string, password: string) {
    return this.request<{ token: string; user: User }>("/auth/login", "POST", {
      email,
      password,
    });
  }

  register(name: string, email: string, password: string) {
    return this.request<{ token: string; user: User }>(
      "/auth/register",
      "POST",
      { name, email, password },
    );
  }

  logout() {
    return this.request<void>("/auth/logout", "POST");
  }

  me() {
    return this.request<Profile>("/me");
  }

  shelves() {
    return this.request<ShelvesResponse>("/me/shelves");
  }

  createShelf() {
    return this.request<{ id: number; shelf_order: number }>("/me/shelves", "POST");
  }

  deleteShelf(id: number) {
    return this.request<void>(`/me/shelves/${id}`, "DELETE");
  }

  saveShelfLayout(payload: ShelfLayoutPayload) {
    return this.request<ShelvesResponse>("/me/shelf-layout", "PUT", payload);
  }

  books() {
    return this.request<Book[]>("/books");
  }

  book(id: number) {
    return this.request<Book>(`/books/${id}`);
  }

  saveBook(data: BookInput, id?: number) {
    return this.request<Book>(
      id ? `/books/${id}` : "/books",
      id ? "PATCH" : "POST",
      data,
    );
  }

  pages(id: number, pages_read: number) {
    return this.request<Book>(`/books/${id}`, "PATCH", { pages_read });
  }

  deleteBook(id: number) {
    return this.request<void>(`/books/${id}`, "DELETE");
  }

  async uploadBookCover(
    bookId: number,
    fileData: Blob | ArrayBuffer,
    mimeType: string,
    filename?: string,
  ): Promise<{ cover: BookCoverMetadata }> {
    const response = await this.executeFetch(`/books/${bookId}/cover`, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
        ...(filename ? { "X-File-Name": filename } : {}),
      },
      body: fileData,
    });
    if (!response.ok) return this.parseError(response);
    return (await response.json()) as { cover: BookCoverMetadata };
  }

  importBookCover(bookId: number) {
    return this.request<{ cover: BookCoverMetadata }>(
      `/books/${bookId}/cover/import`,
      "POST",
    );
  }

  async fetchBookCoverBlob(bookId: number): Promise<Blob | null> {
    const response = await this.executeFetch(`/books/${bookId}/cover`, {
      method: "GET",
    });
    if (response.status === 404) return null;
    if (!response.ok) return this.parseError(response);
    return response.blob();
  }

  review(id: number, rating: number, opinion: string | null = null) {
    return this.request<Review>(`/books/${id}/reviews`, "POST", { rating, opinion });
  }

  deleteReview(id: number) {
    return this.request<void>(`/books/${id}/reviews`, "DELETE");
  }

  quote(id: number, quote_text: string, page_number: number | null) {
    return this.request<Quote>(`/books/${id}/quotes`, "POST", {
      quote_text,
      page_number,
    });
  }

  updateQuote(
    id: number,
    qid: number,
    patch: Partial<Pick<Quote, "quote_text" | "page_number">>,
  ) {
    return this.request<Quote>(`/books/${id}/quotes/${qid}`, "PATCH", patch);
  }

  deleteQuote(id: number, qid: number) {
    return this.request<void>(`/books/${id}/quotes/${qid}`, "DELETE");
  }

  quotes() {
    return this.request<Quote[]>("/quotes");
  }

  decorationCatalog(status?: DecorationStatusFilter) {
    const suffix = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    return this.request<DecorationsCatalogResponse>(`/decorations${suffix}`);
  }

  addDecoration(shelfId: number, decorationKey: string, positionStart: number) {
    return this.request<ShelfDecoration>(
      `/me/shelves/${shelfId}/decorations`,
      "POST",
      { decoration_key: decorationKey, position_start: positionStart },
    );
  }

  removeDecoration(id: number) {
    return this.request<void>(`/me/decorations/${id}`, "DELETE");
  }

  /** @deprecated Substituído por saveShelfLayout e addDecoration/removeDecoration. Mantido temporariamente até a Etapa 5 (Mobile). */
  customize(theme: string, decorations: string[]) {
    return this.request<Profile>("/me/shelf", "PATCH", { theme, decorations });
  }

  catalog(q: string) {
    return this.request<CatalogBook[]>(`/catalog?q=${encodeURIComponent(q)}`);
  }
}
