
import { useCallback, useEffect, useRef, useState } from "react";
import type { Book, Profile, Quote, Shelf } from "@estante/shared";
import { ApiError } from "@estante/shared/api";
import { api } from "../api";

const LOAD_ERROR = "Não foi possível carregar os dados da sua estante.";

function getErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : LOAD_ERROR;
}

export function useLibraryData(
  token: string | null,
  clearSession: () => Promise<void>,
) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);

  const reset = useCallback(() => {
    requestSequence.current += 1;
    setProfile(null);
    setBooks([]);
    setQuotes([]);
    setShelves([]);
    setLoading(false);
    setError("");
  }, []);

  const updateProfile = useCallback((nextProfile: Profile) => {
    setProfile(nextProfile);
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;

    api.token = token;
    const requestId = ++requestSequence.current;

    try {
      const [nextProfile, nextBooks, nextQuotes, nextShelves] =
        await Promise.all([
          api.me(),
          api.books(),
          api.quotes(),
          api.shelves(),
        ]);

      if (requestId !== requestSequence.current) return;

      setProfile(nextProfile);
      setBooks(nextBooks);
      setQuotes(nextQuotes);
      setShelves(nextShelves.shelves);
      setError("");
    } catch (cause) {
      if (requestId !== requestSequence.current) return;

      if (cause instanceof ApiError && cause.status === 401) {
        await clearSession();
        reset();
      }
      throw cause;
    }
  }, [token, clearSession, reset]);

  useEffect(() => {
    if (!token) {
      reset();
      return;
    }

    let active = true;
    setLoading(true);

    refresh()
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, refresh, reset]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  return {
    profile,
    books,
    quotes,
    shelves,
    loading,
    error,
    setError,
    updateProfile,
    refresh,
    reload,
  };
}
