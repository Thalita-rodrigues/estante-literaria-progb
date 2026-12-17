import { ApiClient } from "@estante/shared/api";
export const api = new ApiClient(import.meta.env.VITE_API_URL || "/api");
