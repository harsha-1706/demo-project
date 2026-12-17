"use client";

import { useCallback, useEffect, useState } from "react";
import { isApiClientError } from "@/lib/api-client";

export interface ApiResourceError {
  code: string;
  message: string;
}

export interface ApiResourceResult<T> {
  data: T | null;
  error: ApiResourceError | null;
  isLoading: boolean;
  isRefreshing: boolean;
  reload: () => void;
}

/**
 * Loads an async REST resource on dependency key change without synchronous setState in useEffect.
 */
export function useApiResource<T>(
  requestKey: string,
  fetcher: (signal: AbortSignal) => Promise<T>
): ApiResourceResult<T> {
  const [reloadCount, setReloadCount] = useState(0);
  const activeKey = `${requestKey}::${reloadCount}`;

  const [state, setState] = useState<{
    data: T | null;
    error: ApiResourceError | null;
    settledKey: string;
  }>({
    data: null,
    error: null,
    settledKey: "",
  });

  useEffect(() => {
    const controller = new AbortController();

    void fetcher(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setState({
            data,
            error: null,
            settledKey: activeKey,
          });
        }
      },
      (err: unknown) => {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        const mappedError: ApiResourceError = isApiClientError(err)
          ? { code: err.code, message: err.message }
          : {
              code: "UNEXPECTED_ERROR",
              message:
                "An unexpected error occurred while communicating with the backend API.",
            };
        setState((prev) => ({
          data: prev.data,
          error: mappedError,
          settledKey: activeKey,
        }));
      }
    );

    return () => controller.abort();
    // `fetcher` intentionally captures latest filter values matching `requestKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  const reload = useCallback(() => {
    setReloadCount((n) => n + 1);
  }, []);

  const isPending = state.settledKey !== activeKey;
  const isLoading = isPending && state.data === null;
  const isRefreshing = isPending && state.data !== null;

  return {
    data: state.data,
    error: isPending ? null : state.error,
    isLoading,
    isRefreshing,
    reload,
  };
}
