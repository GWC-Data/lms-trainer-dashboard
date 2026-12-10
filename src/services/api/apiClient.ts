import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";
import { emitDataChanged } from "@/lib/dataEvents";
import { noteApiActivity } from "@/lib/idleSession";
import { ApiErrorInfo, ApiStateStatus } from "../types/common.types";

export const API_BASE_URL = "/api/v1";

declare module "axios" {
  interface AxiosRequestConfig {
    silentErrors?: boolean;
  }
}

export const API_ERROR_EVENT = "teqcertify:api-error";

const announceFailure = (error: AxiosError): void => {
  if (typeof window === "undefined" || error.code === "ERR_CANCELED" || error.config?.silentErrors) return;
  const status = error.response?.status;
  const message = !error.response
    ? "Could not reach the server. Check your connection and try again."
    : status !== undefined && status >= 500
      ? "Something went wrong on our side. Please try again in a moment."
      : null;
  if (message) window.dispatchEvent(new CustomEvent(API_ERROR_EVENT, { detail: { message } }));
};

const XHR_HEADER = { "X-Requested-With": "XMLHttpRequest" } as const;

let sessionKey: string | null = null;
let onTokenExpiredCallback: (() => void) | null = null;
let isRefreshing = false;
let failedQueue: Array<{
  resolve: () => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown) => {
  failedQueue.forEach((promise) => {
    if (error) promise.reject(error);
    else promise.resolve();
  });
  failedQueue = [];
};

export const setApiClientSession = (userId: string | null): void => {
  sessionKey = userId;
  if (userId === null) clearGetCache();
};

export const setOnTokenExpiredCallback = (callback: () => void): void => {
  onTokenExpiredCallback = callback;
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
    ...XHR_HEADER,
  },
});

const inFlightGetRequests = new Map<string, Promise<unknown>>();
const resolvedGets = new Map<string, { at: number; data: unknown }>();
let lastWriteAt = 0;

const canonicalKey = (url: string, params?: unknown): string => {
  const entries = Object.entries((params ?? {}) as Record<string, unknown>)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]): [string, string] => [key, String(value)])
    .sort(([a], [b]) => a.localeCompare(b));
  return `${sessionKey ?? ""}|${url}?${new URLSearchParams(entries).toString()}`;
};

export const clearGetCache = (): void => {
  lastWriteAt = Date.now();
  resolvedGets.clear();
  inFlightGetRequests.clear();
};

export function peekResolvedGet<T = unknown>(url: string, maxAgeMs: number, params?: unknown): T | undefined {
  const entry = resolvedGets.get(canonicalKey(url, params));
  return entry && Date.now() - entry.at < maxAgeMs ? (entry.data as T) : undefined;
}

export function seedResolvedGet(url: string, data: unknown, startedAt: number, params?: unknown): void {
  if (startedAt < lastWriteAt) return;
  if (resolvedGets.size > 200) resolvedGets.clear();
  resolvedGets.set(canonicalKey(url, params), { at: Date.now(), data });
}

export function deduplicatedGet<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const key = canonicalKey(url, config?.params);

  if (inFlightGetRequests.has(key)) {
    return inFlightGetRequests.get(key) as Promise<T>;
  }

  const promise = apiClient
    .get<T>(url, config)
    .then((response) => response.data)
    .finally(() => {
      if (inFlightGetRequests.get(key) === promise) inFlightGetRequests.delete(key);
    });

  inFlightGetRequests.set(key, promise);
  return promise as Promise<T>;
}

const REFRESH_LOCK = "teqcertify-session-refresh";

let inFlightRefresh: Promise<void> | null = null;

const refreshSession = (): Promise<void> => {
  if (inFlightRefresh) return inFlightRefresh;
  const pending = refreshSessionOnce().finally(() => {
    if (inFlightRefresh === pending) inFlightRefresh = null;
  });
  inFlightRefresh = pending;
  return pending;
};

const refreshSessionOnce = (): Promise<void> => {
  const run = async (): Promise<void> => {
    await axios.post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, headers: XHR_HEADER });
  };
  if (typeof navigator === "undefined" || !navigator.locks) return run();
  return navigator.locks.request(REFRESH_LOCK, run).then(() => undefined);
};

const BACKGROUND_PATH = /^\/(auth\/(me|refresh|session|sessions)|notifications\/unread-count|health)(\/|$|\?)/;
const countsAsActivity = (url?: string): boolean =>
  Boolean(url) && !BACKGROUND_PATH.test((url ?? "").split("?", 1)[0]);

const WRITE_METHODS = new Set(["post", "put", "patch", "delete"]);
const NOT_A_DATA_WRITE = /^\/(auth|notifications)(\/|$|\?)|\/preview(\/|$|\?)/;

const isDataWrite = (config?: InternalAxiosRequestConfig): boolean => {
  const url = (config?.url ?? "").split("?", 1)[0];
  return WRITE_METHODS.has((config?.method ?? "get").toLowerCase()) && !NOT_A_DATA_WRITE.test(url);
};

const PUBLIC_AUTH_PATHS = ["/auth/reset-password", "/auth/forgot-password", "/auth/accept-invite"];
apiClient.interceptors.response.use(
  (response) => {
    if (response.status < 300 && countsAsActivity(response.config?.url)) {
      noteApiActivity();
    }
    if (response.status < 300 && isDataWrite(response.config)) {
      clearGetCache();
      emitDataChanged(response.config?.url ?? "");
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/logout") &&
      !PUBLIC_AUTH_PATHS.some((path) => originalRequest.url?.includes(path))
    ) {
      if (isRefreshing) {
        return new Promise<void>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => apiClient(originalRequest))
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        await refreshSession();
        processQueue(null);
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr);
        if (
          axios.isAxiosError(refreshErr) &&
          (refreshErr.response?.status === 401 || refreshErr.response?.status === 403)
        ) {
          setApiClientSession(null);
          if (onTokenExpiredCallback) {
            onTokenExpiredCallback();
          }
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    announceFailure(error);
    return Promise.reject(error);
  }
);

export function categorizeApiError(
  error: unknown,
  endpoint?: string
): { status: ApiStateStatus; errorInfo: ApiErrorInfo } {
  const timestamp = new Date().toISOString();

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ message?: string; error?: string; [key: string]: unknown }>;
    const statusCode = axiosErr.response?.status;
    const responseData = axiosErr.response?.data;
    const rawMessage =
      responseData?.message ||
      responseData?.error ||
      axiosErr.message ||
      "Unknown API Error";

    if (axiosErr.code === "ERR_NETWORK" || (!axiosErr.response && axiosErr.request)) {
      return {
        status: "NETWORK_ERROR",
        errorInfo: {
          statusCode: 0,
          message: "Unable to reach the LMS backend. Please check network connectivity or backend server status.",
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
          details: axiosErr.message,
        },
      };
    }

    if (statusCode === 401) {
      return {
        status: "UNAUTHENTICATED",
        errorInfo: {
          statusCode: 401,
          message: rawMessage || "Session expired or credentials invalid.",
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
        },
      };
    }

    if (statusCode === 403) {
      return {
        status: "FORBIDDEN",
        errorInfo: {
          statusCode: 403,
          message: rawMessage || "Access forbidden. You do not have the required role or permissions for this resource.",
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
        },
      };
    }

    if (statusCode === 404) {
      const responseText = typeof responseData === "string" ? responseData : "";
      const isRouteMissing =
        responseText.includes("Cannot GET") ||
        responseText.includes("Cannot POST") ||
        responseText.includes("Route not found") ||
        rawMessage.toLowerCase().includes("not implemented") ||
        rawMessage.toLowerCase().includes("endpoint not found");

      if (isRouteMissing) {
        return {
          status: "UNAVAILABLE",
          errorInfo: {
            statusCode: 404,
            message: `The backend route '${endpoint || axiosErr.config?.url}' is not implemented on the server yet.`,
            endpoint: endpoint || axiosErr.config?.url,
            timestamp,
          },
        };
      }

      return {
        status: "RESOURCE_NOT_FOUND",
        errorInfo: {
          statusCode: 404,
          message: rawMessage || "The requested record was not found.",
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
        },
      };
    }

    if (statusCode === 501) {
      return {
        status: "UNAVAILABLE",
        errorInfo: {
          statusCode: 501,
          message: `The backend endpoint '${endpoint || axiosErr.config?.url}' is marked as Not Implemented.`,
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
        },
      };
    }

    if (statusCode && statusCode >= 500) {
      return {
        status: "SERVER_ERROR",
        errorInfo: {
          statusCode,
          message: rawMessage || "The backend service encountered an internal error. Please try again later.",
          endpoint: endpoint || axiosErr.config?.url,
          timestamp,
        },
      };
    }

    return {
      status: "SERVER_ERROR",
      errorInfo: {
        statusCode,
        message: rawMessage,
        endpoint: endpoint || axiosErr.config?.url,
        timestamp,
      },
    };
  }

  const fallbackMessage = error instanceof Error ? error.message : "An unexpected client-side error occurred";
  return {
    status: "SERVER_ERROR",
    errorInfo: {
      message: fallbackMessage,
      endpoint,
      timestamp,
    },
  };
}
