import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { ApiClient } from "@estante/shared/api";
export const api = new ApiClient(
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000/api",
);
const key = "estante-session";
export const session = {
  async read() {
    return Platform.OS === "web"
      ? sessionStorage.getItem(key)
      : SecureStore.getItemAsync(key);
  },
  async save(token: string) {
    if (Platform.OS === "web") sessionStorage.setItem(key, token);
    else await SecureStore.setItemAsync(key, token);
  },
  async clear() {
    if (Platform.OS === "web") sessionStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  },
};
