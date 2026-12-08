import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";
import { noteApiActivity } from "@/lib/idleSession";
import { ApiErrorInfo, ApiStateStatus } from "../types/common.types";

const RAW_API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080/api/v1";
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "");

/**
 * This app holds no tokens.
 *
 * Both the access token and the refresh token are httpOnly cookies set by the
 * API, so nothing here can read them and nothing here needs to: the browser
 * attaches them to every request because the client is created with
 * `withCredentials: true`. There is no `Authorization` header to build.
 *
 * The module variable this replaces was readable by any script on the page —
 * one XSS in the app or in a dependency yielded a live bearer token — and it
 * did not survive a reload, so every page load spent a refresh round-trip
 * before the first screen could be drawn.
 *
 * `sessionKey` is the signed-in user's id, used *only* to partition the
 * in-flight GET map so one account can never be handed another's pending
 * read. It is not a credential and grants nothing.
 */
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

/**
 * Record who is signed in, or `null` on sign-out.
 *
 * Passing `null` does not clear the cookies — only the API can, through
 * `/auth/logout`. It drops what the client keeps.
 */
export const setApiClientSession = (userId: string | null): void => {
  sessionKey = userId;
  if (userId === null) inFlightGetRequests.clear();
};

export const getApiClientSession = (): string | null => sessionKey;

export const setOnTokenExpiredCallback = (callback: () => void): void => {
  onTokenExpiredCallback = callback;
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  // Carries the httpOnly accessToken and refreshToken cookies. This is the
  // whole of this app's authentication: without it every request is anonymous.
  withCredentials: true,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Coalesce in-flight concurrent GET requests with identical URL + params
// to eliminate duplicate network calls (e.g. from React StrictMode double-mounting or multiple widgets)
const inFlightGetRequests = new Map<string, Promise<unknown>>();

export function deduplicatedGet<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const paramsKey = config?.params ? JSON.stringify(config.params) : "";
  // Keyed by the signed-in user as well as the URL, so a request started
  // before a sign-out is never shared with whoever signs in next.
  const key = `${sessionKey ?? ""}|${url}?${paramsKey}`;

  if (inFlightGetRequests.has(key)) {
    return inFlightGetRequests.get(key) as Promise<T>;
  }

  const promise = apiClient
    .get<T>(url, config)
    .then((response) => response.data)
    .finally(() => {
      inFlightGetRequests.delete(key);
    });

  inFlightGetRequests.set(key, promise);
  return promise as Promise<T>;
}

const REFRESH_LOCK = "teqcertify-session-refresh";

/** Which dashboard this build is. Sent on sign-in and on every refresh. */
export const PORTAL = "TRAINER" as const;

/**
 * POST /auth/refresh, serialised across tabs. The refresh token rotates on every use
 * and every tab shares the same cookie. Two tabs refreshing at once would present the
 * same token twice, and the server treats the second use as theft and ends the session.
 * Taking a lock makes each refresh use the cookie the previous one just wrote.
 */
let inFlightRefresh: Promise<unknown> | null = null;

export const refreshSessionData = <T = any>(): Promise<T> => {
  // One refresh at a time in this tab: every caller (bootstrap, retries, parallel 401s) shares the pending request
  // instead of presenting the same rotating token twice. The request is never aborted or given a client timeout:
  // the server rotates the token when it handles the request, so abandoning the response loses the new cookie.
  if (inFlightRefresh) return inFlightRefresh as Promise<T>;
  const pending = refreshSessionOnce<T>().finally(() => {
    if (inFlightRefresh === pending) inFlightRefresh = null;
  });
  inFlightRefresh = pending;
  return pending;
};

const refreshSessionOnce = <T = any>(): Promise<T> => {
  const run = async (): Promise<T> => {
    // `portal` tells the server which dashboard is asking. The session cookies are
    // host-only and browsers ignore the port, so on localhost this app, the trainee
    // app and the admin app share them: without this the server would hand
    // back whichever session was created last and this tab would adopt it. With it,
    // a session belonging to another dashboard is refused (403 PORTAL_MISMATCH)
    // and — importantly — left unrotated, so that dashboard keeps working.
    const response = await axios.post(
      `${API_BASE_URL}/auth/refresh`,
      { portal: PORTAL },
      { withCredentials: true }
    );
    return ((response.data as any)?.data ?? response.data) as T;
  };
  if (typeof navigator === "undefined" || !navigator.locks) return run();
  return navigator.locks.request(REFRESH_LOCK, run) as Promise<T>;
};

/**
 * 401 handling: refresh once, then replay.
 *
 * The refresh call returns no token and this app could not read one if it did
 * — the API rotates both cookies and the browser swaps them in. So a
 * successful refresh means "retry the original request" and nothing else, and
 * the requests queued behind a refresh resolve with no value.
 *
 * The refreshed `user.role` is still read, for one reason: on localhost the
 * three dashboards share a cookie jar, so a successful refresh may hand this
 * tab a session belonging to the Trainee or Admin app. That is not this tab's
 * session, and adopting it would show trainer screens to the wrong account.
 */
/**
 * The server's background list, mirrored.
 *
 * These are the calls this app makes on its own, which the API deliberately
 * does not count as activity. Reporting them would keep the local countdown
 * alive on a session the server had already timed out.
 */
const BACKGROUND_PATH = /^\/(auth\/(me|refresh|session|sessions)|notifications\/unread-count|health)(\/|$|\?)/;
const countsAsActivity = (url?: string): boolean =>
  Boolean(url) && !BACKGROUND_PATH.test((url ?? "").split("?", 1)[0]);

// Public auth routes answer 401 for an unusable link (INVALID_TOKEN / TOKEN_EXPIRED / TOKEN_USED). There is no session to
// refresh there, and refreshing would replace that answer with the refresh failure and sign the visitor out.
const PUBLIC_AUTH_PATHS = ["/auth/reset-password", "/auth/forgot-password", "/auth/accept-invite"];
apiClient.interceptors.response.use(
  (response) => {
    // Mirrors the deadline the server has just pushed back, so the browser's
    // countdown and the API's stay in step.
    if (response.status < 300 && countsAsActivity(response.config?.url)) {
      noteApiActivity();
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
        const refreshData = await refreshSessionData<{ user?: { id?: string; role?: string } }>();
        const refreshedUser = refreshData?.user;

        // A refresh that returns no profile is not a session this tab can use.
        if (!refreshedUser) throw new Error("Refresh did not return a session.");

        const refreshedRole = String(refreshedUser.role ?? "").toUpperCase();
        if (refreshedRole && refreshedRole !== "TRAINER") {
          // The shared browser cookie now belongs to another portal's account: end this tab's session locally only.
          throw new Error("The browser session belongs to a different portal.");
        }

        setApiClientSession(refreshedUser.id ?? null);
        processQueue(null);
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr);
        // Only a rejected session signs the user out. A network error keeps them
        // signed in. 403 is the cross-dashboard cookie: this tab has no session of
        // its own, so it clears its state and shows the sign-in page — the other
        // dashboard's session is untouched on the server.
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

    return Promise.reject(error);
  }
);

/**
 * Diagnostic categorization utility that precisely distinguishes:
 * - Empty record collections vs
 * - Endpoint router unreachability vs
 * - Specific database record misses vs
 * - Physical network disconnection vs
 * - Authorization denials vs
 * - Internal server faults
 */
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

    // 1. Network connectivity failures (DNS failure, ECONNREFUSED, timeout, offline)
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

    // 2. Authentication failures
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

    // 3. Authorization / Permission blocks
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

    // 4. HTTP 404: Distinguish endpoint unavailable from specific database record not found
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

    // 5. 501 Not Implemented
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

    // 6. 5xx Server errors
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

    // Default error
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

  // Non-Axios error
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
