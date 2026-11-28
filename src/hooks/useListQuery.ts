"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { deduplicatedGet } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";

type Row = Record<string, unknown>;

export interface ListState {
  rows: Row[];
  page: number;
  totalPages: number;
  totalRecords: number;
  loading: boolean;
  error: string;
  reload: () => void;
}

/**
 * Loads one page of a backend list (GET {path}?page&limit&...params).
 * Cancels stale responses, reloads when any write succeeds (dataEvents) and
 * returns the backend pagination metadata unchanged. enabled=false skips the request.
 */
export function useListQuery(path: string, params: Record<string, string | number | undefined>, page: number, limit: number, enabled = true): ListState {
  const [state, setState] = useState<Omit<ListState, "reload">>({ rows: [], page: 1, totalPages: 1, totalRecords: 0, loading: enabled, error: "" });
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(params);
  const latest = useRef(0);

  useEffect(() => onDataChanged(() => setTick((value) => value + 1), path), [path]);

  useEffect(() => {
    if (!enabled) { setState((prev) => ({ ...prev, rows: [], loading: false, error: "" })); return; }
    const id = ++latest.current;
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    const clean = Object.fromEntries(Object.entries(JSON.parse(key) as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== ""));
    deduplicatedGet<{ data?: Row[]; pagination?: { page?: number; totalPages?: number; totalRecords?: number } }>(path, {
      params: { ...clean, page, limit },
    })
      .then((payload) => {
        if (cancelled || id !== latest.current) return;
        const data = payload?.data;
        if (!Array.isArray(data)) throw new Error("unexpected list");
        const meta = payload?.pagination ?? {};
        setState({ rows: data, page: Number(meta.page ?? page), totalPages: Math.max(1, Number(meta.totalPages ?? 1)), totalRecords: Number(meta.totalRecords ?? data.length), loading: false, error: "" });
      })
      .catch((cause) => {
        if (cancelled || id !== latest.current) return;
        setState((prev) => ({ ...prev, rows: [], loading: false, error: parseApiError(cause, "Unable to load records.").message }));
      });
    return () => {
      cancelled = true;
    };
  }, [path, key, page, limit, enabled, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, reload };
}
