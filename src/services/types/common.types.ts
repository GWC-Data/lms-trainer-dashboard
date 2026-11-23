/**
 * Explicit API State enumeration for reliable, deterministic UI rendering.
 * Differentiates network failures, route unavailability, authorization blocks,
 * resource misses, and genuine empty collections.
 */
export type ApiStateStatus =
  | "IDLE"
  | "LOADING"
  | "SUCCESS"
  | "EMPTY"
  | "UNAVAILABLE"
  | "RESOURCE_NOT_FOUND"
  | "NETWORK_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "SERVER_ERROR";

export interface ApiState<T = unknown> {
  status: ApiStateStatus;
  data: T | null;
  error: ApiErrorInfo | null;
}

export interface ApiErrorInfo {
  statusCode?: number;
  message: string;
  endpoint?: string;
  timestamp: string;
  details?: Record<string, unknown> | string;
}

export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination?: PaginationMetadata;
  message?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}
