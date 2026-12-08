export interface ParsedApiError {
  status: number | null;
  code: string | null;
  message: string;
  fieldErrors: Record<string, string>;
  details: string[];
  network: boolean;
}

interface RawError {
  response?: { status?: number; data?: { message?: string; error?: { code?: string; details?: { field?: string; message?: string }[] } } };
  request?: unknown;
  message?: string;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "The request was not valid. Check the highlighted fields and try again.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to do this.",
  404: "This record could not be found. It may have been removed.",
  409: "This conflicts with an existing record.",
  422: "This could not be saved because it breaks a rule. Check the details and try again.",
  429: "Too many requests. Please wait a moment and try again.",
};

const UUID_ONLY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseApiError(cause: unknown, fallback = "Something went wrong. Please try again."): ParsedApiError {
  const error = (cause ?? {}) as RawError;
  const status = error.response?.status ?? null;
  const data = error.response?.data;
  const fieldErrors: Record<string, string> = {};
  const details: string[] = [];
  for (const item of data?.error?.details ?? []) {
    if (!item?.message) continue;
    if (!UUID_ONLY.test(item.message) && !details.includes(item.message)) details.push(item.message);
    const leaf = String(item.field ?? "").split(/[.\[\]]+/).filter(Boolean).pop();
    if (leaf && !fieldErrors[leaf]) fieldErrors[leaf] = item.message;
  }

  if (status === null) {
    return { status, code: null, fieldErrors, details, network: true, message: "Cannot reach the server. Check your connection and try again." };
  }
  const backendMessage = status >= 500 ? "" : data?.message ?? "";
  const generic = status >= 500 ? "The server hit a problem. Please try again shortly." : STATUS_MESSAGES[status] ?? fallback;
  const message = backendMessage && backendMessage !== "Validation failed" ? backendMessage : generic;
  return { status, code: data?.error?.code ?? null, fieldErrors, details, network: false, message };
}

export const apiErrorMessage = (cause: unknown, fallback?: string): string => {
  const parsed = parseApiError(cause, fallback);
  return parsed.details.length ? parsed.details.join(" ") : parsed.message;
};

const LINK_ERROR_CODES = new Set(["INVALID_TOKEN", "TOKEN_EXPIRED", "TOKEN_USED"]);

export const isInvalidLinkError = (cause: unknown): boolean => {
  const { code } = parseApiError(cause);
  return code !== null && LINK_ERROR_CODES.has(code);
};
