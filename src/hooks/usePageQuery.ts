"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apiClient, peekResolvedGet, seedResolvedGet } from "@/services/api/apiClient";
import { apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";

export interface PageMeta {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export type SortOrder = "ASC" | "DESC";

export interface UsePageQueryOptions {
  params?: Record<string, string | undefined>;
  filterKeys?: readonly string[];
  defaultFilters?: Record<string, string>;
  defaultLimit?: number;
  defaultSortBy?: string;
  defaultSortOrder?: SortOrder;
  syncUrl?: boolean;
  urlPrefix?: string;
  enabled?: boolean;
  searchMinLength?: number;
  debounceMs?: number;
  cacheMs?: number;
  sections?: boolean;
  paged?: boolean;
}

interface PageEnvelope<Summary, Options> {
  data?: unknown;
  pagination?: PageMeta;
  summary?: Summary;
  options?: Options;
}

const EMPTY_META: PageMeta = {
  page: 1,
  limit: 10,
  totalRecords: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

const positiveInt = (value: string | null, fallback: number): number => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export function usePageQuery<Row = Record<string, unknown>, Summary = Record<string, unknown>, Options = Record<string, unknown>>(
  endpoint: string,
  options: UsePageQueryOptions = {},
) {
  const {
    params,
    filterKeys = [],
    defaultFilters = {},
    defaultLimit = 10,
    defaultSortBy,
    defaultSortOrder,
    syncUrl = true,
    urlPrefix = "",
    enabled = true,
    searchMinLength = 2,
    debounceMs = 350,
    cacheMs = 30_000,
    sections = true,
    paged = true,
  } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const key = (name: string) => `${urlPrefix}${name}`;
  const fromUrl = (name: string) => (syncUrl ? searchParams.get(key(name)) : null);

  const [page, setPageState] = useState(() => positiveInt(fromUrl("page"), 1));
  const [limit, setLimitState] = useState(() => positiveInt(fromUrl("limit"), defaultLimit));
  const [sortBy, setSortBy] = useState<string | undefined>(() => fromUrl("sortBy") ?? defaultSortBy);
  const [sortOrder, setSortOrder] = useState<SortOrder | undefined>(
    () => (fromUrl("sortOrder") as SortOrder | null) ?? defaultSortOrder,
  );
  const [searchInput, setSearchInput] = useState(() => fromUrl("search") ?? "");
  const [search, setSearch] = useState(() => fromUrl("search") ?? "");
  const [filters, setFilters] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = { ...defaultFilters };
    for (const name of filterKeys) {
      const value = fromUrl(name);
      if (value) out[name] = value;
    }
    return out;
  });

  const [rows, setRows] = useState<Row[]>([]);
  const [data, setData] = useState<unknown>(null);
  const [meta, setMeta] = useState<PageMeta>({ ...EMPTY_META, limit });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pageOptions, setPageOptions] = useState<Options | null>(null);
  const [settled, setSettled] = useState<{ key: string; error: string; status: number | null }>({ key: "", error: "", status: null });
  const [reloadToken, setReloadToken] = useState({ n: 0, withSections: true });

  useEffect(() => {
    const term = searchInput.trim();
    if (term !== "" && term.length < searchMinLength) return;
    const timer = setTimeout(() => {
      setSearch((current) => {
        if (current !== term) setPageState(1);
        return term;
      });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [searchInput, searchMinLength, debounceMs]);

  const paramsKey = JSON.stringify(params ?? {});
  const defaultFiltersKey = JSON.stringify(defaultFilters);
  const filterKeysKey = filterKeys.join(",");
  const stableParams = useMemo(() => JSON.parse(paramsKey) as Record<string, string | undefined>, [paramsKey]);
  const stableDefaults = useMemo(() => JSON.parse(defaultFiltersKey) as Record<string, string>, [defaultFiltersKey]);
  const stableFilterKeys = useMemo(() => (filterKeysKey ? filterKeysKey.split(",") : []), [filterKeysKey]);
  const filtersKey = JSON.stringify(filters);
  const stableFilters = useMemo(() => JSON.parse(filtersKey) as Record<string, string>, [filtersKey]);
  const requestKey = JSON.stringify([endpoint, paramsKey, filtersKey, page, limit, search, sortBy, sortOrder, reloadToken.n]);
  const loading = enabled && settled.key !== requestKey;
  const error = settled.key === requestKey ? settled.error : "";
  const errorStatus = settled.key === requestKey ? settled.status : null;

  const urlRef = useRef({ router, pathname, searchParams, urlPrefix, defaultLimit, defaultSortBy, defaultSortOrder });
  useEffect(() => {
    urlRef.current = { router, pathname, searchParams, urlPrefix, defaultLimit, defaultSortBy, defaultSortOrder };
  });

  useEffect(() => {
    if (!syncUrl) return;
    const current = urlRef.current;
    const name = (field: string) => `${current.urlPrefix}${field}`;
    const next = new URLSearchParams(current.searchParams.toString());
    const put = (field: string, value: string | undefined, fallback?: string) => {
      if (value === undefined || value === "" || value === fallback) next.delete(name(field));
      else next.set(name(field), value);
    };
    put("page", String(page), "1");
    put("limit", String(limit), String(current.defaultLimit));
    put("search", search);
    put("sortBy", sortBy, current.defaultSortBy);
    put("sortOrder", sortOrder, current.defaultSortOrder);
    for (const field of stableFilterKeys) put(field, stableFilters[field], stableDefaults[field]);
    const query = next.toString();
    if (query !== current.searchParams.toString()) {
      current.router.replace(query ? `${current.pathname}?${query}` : current.pathname, { scroll: false });
    }
  }, [page, limit, search, sortBy, sortOrder, stableFilters, syncUrl, stableFilterKeys, stableDefaults]);

  useEffect(() => onDataChanged(() => setReloadToken((t) => ({ n: t.n + 1, withSections: true }))), []);

  const abortRef = useRef<AbortController | null>(null);
  const firstLoadRef = useRef(true);
  const lastTokenRef = useRef(-1);

  useEffect(() => {
    if (!enabled) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const isReload = reloadToken.n !== lastTokenRef.current && lastTokenRef.current !== -1;
    const freshSections = isReload && reloadToken.withSections;
    lastTokenRef.current = reloadToken.n;
    const includeSections = sections && (firstLoadRef.current || freshSections);

    const requestParams = {
      ...stableParams,
      ...stableFilters,
      ...(paged ? { page, limit } : {}),
      ...(search ? { search } : {}),
      ...(sortBy ? { sortBy } : {}),
      ...(sortOrder ? { sortOrder } : {}),
      ...(includeSections ? { include: "summary,options" } : {}),
    };

    const apply = (body: PageEnvelope<Summary, Options>) => {
      setData(body.data ?? null);
      setRows(Array.isArray(body.data) ? (body.data as Row[]) : []);
      setMeta(body.pagination ?? { ...EMPTY_META, limit });
      if (body.summary !== undefined) setSummary(body.summary);
      if (body.options !== undefined) setPageOptions(body.options);
      firstLoadRef.current = false;
      setSettled({ key: requestKey, error: "", status: null });
      if (body.pagination && body.pagination.totalPages > 0 && page > body.pagination.totalPages) {
        setPageState(body.pagination.totalPages);
      }
    };

    const cached = cacheMs > 0 && !isReload ? peekResolvedGet<PageEnvelope<Summary, Options>>(endpoint, cacheMs, requestParams) : undefined;
    if (cached) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) apply(cached);
      });
      return () => controller.abort();
    }

    const startedAt = Date.now();
    apiClient
      .get<PageEnvelope<Summary, Options>>(endpoint, {
        params: requestParams,
        signal: controller.signal,
        silentErrors: true,
      })
      .then(({ data: body }) => {
        if (controller.signal.aborted) return;
        if (cacheMs > 0) seedResolvedGet(endpoint, body, startedAt, requestParams);
        apply(body);
      })
      .catch((cause) => {
        if (axios.isCancel(cause) || controller.signal.aborted) return;
        setSettled({ key: requestKey, error: apiErrorMessage(cause), status: cause?.response?.status ?? null });
      });

    return () => controller.abort();
  }, [endpoint, stableParams, stableFilters, page, limit, search, sortBy, sortOrder, reloadToken, enabled, sections, paged, cacheMs, requestKey]);

  const setPage = useCallback((next: number) => setPageState(Math.max(1, next)), []);
  const setLimit = useCallback((next: number) => {
    setLimitState(next);
    setPageState(1);
  }, []);
  const setFilter = useCallback((name: string, value: string) => {
    setFilters((current) => {
      const next = { ...current };
      if (value) next[name] = value;
      else delete next[name];
      return next;
    });
    setPageState(1);
  }, []);
  const setFilterValues = useCallback((values: Record<string, string>) => {
    setFilters((current) => {
      const next = { ...current };
      for (const [name, value] of Object.entries(values)) {
        if (value) next[name] = value;
        else delete next[name];
      }
      return next;
    });
    setPageState(1);
  }, []);
  const clearFilters = useCallback(() => {
    setFilters({ ...stableDefaults });
    setSearchInput("");
    setSearch("");
    setPageState(1);
  }, [stableDefaults]);
  const clearSearch = useCallback(() => {
    setSearchInput("");
    setSearch("");
    setPageState(1);
  }, []);
  const toggleSort = useCallback(
    (column: string) => {
      if (sortBy === column) setSortOrder((order) => (order === "ASC" ? "DESC" : "ASC"));
      else {
        setSortBy(column);
        setSortOrder("ASC");
      }
      setPageState(1);
    },
    [sortBy],
  );
  const setSort = useCallback((column: string | undefined, order?: SortOrder) => {
    setSortBy(column);
    setSortOrder(order);
    setPageState(1);
  }, []);
  const reload = useCallback((withSections = true) => setReloadToken((t) => ({ n: t.n + 1, withSections })), []);

  const hasActiveFilters =
    search !== "" || stableFilterKeys.some((name) => (stableFilters[name] ?? "") !== (stableDefaults[name] ?? ""));

  return {
    rows,
    data,
    meta,
    summary,
    options: pageOptions,
    loading,
    error,
    errorStatus,
    page,
    limit,
    setPage,
    setLimit,
    searchInput,
    setSearchInput,
    search,
    clearSearch,
    filters,
    setFilter,
    setFilterValues,
    clearFilters,
    hasActiveFilters,
    sortBy,
    sortOrder,
    toggleSort,
    setSort,
    reload,
  };
}

export type PageQuery<Row = Record<string, unknown>, Summary = Record<string, unknown>, Options = Record<string, unknown>> =
  ReturnType<typeof usePageQuery<Row, Summary, Options>>;

export function usePageView<Data = Record<string, unknown>>(
  endpoint: string,
  params: Record<string, string | undefined>,
  enabled = true,
) {
  const query = usePageQuery(endpoint, { params, syncUrl: false, sections: false, paged: false, enabled });
  return {
    data: query.data as Data | null,
    loading: query.loading,
    error: query.error,
    errorStatus: query.errorStatus,
    reload: query.reload,
  };
}
