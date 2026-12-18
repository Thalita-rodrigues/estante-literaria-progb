import { useCallback, useEffect, useState } from "react";
import { api, session } from "../api";
import type { AuthCredentials } from "../types/auth";

const SESSION_READ_ERROR =
  "Não foi possível recuperar a sessão. Entre novamente.";

export function useSession() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [sessionError, setSessionError] = useState("");

  useEffect(() => {
    let active = true;

    session
      .read()
      .then((storedToken) => {
        if (!active) return;
        api.token = storedToken;
        setToken(storedToken);
      })
      .catch(() => {
        if (active) setSessionError(SESSION_READ_ERROR);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const authenticate = useCallback(async (credentials: AuthCredentials) => {
    const result = credentials.mode === "register"
      ? await api.register(
          credentials.name,
          credentials.email,
          credentials.password,
        )
      : await api.login(credentials.email, credentials.password);

    await session.save(result.token);
    api.token = result.token;
    setToken(result.token);
    setSessionError("");
  }, []);

  const clearSession = useCallback(async () => {
    await session.clear();
    api.token = null;
    setToken(null);
    setSessionError("");
  }, []);

  return {
    token,
    ready,
    sessionError,
    authenticate,
    clearSession,
  };
}
