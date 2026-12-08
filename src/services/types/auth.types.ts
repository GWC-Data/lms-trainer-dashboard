export type UserRole =
  | "TRAINER"
  | "TRAINEE"
  | "SUPER_ADMIN"
  | "TN_GOVT_ADMIN"
  | "INSTITUTION_ADMIN"
  | "ADMIN";

/**
 * The signed-in Trainer, as the client store holds it.
 *
 * Loaded on this dashboard's server (src/server/session.ts, from GET /auth/me)
 * and handed to the store as its initial state, with `permissions` narrowed to
 * the codes the UI checks (src/lib/uiPermissions.ts). Display names are built
 * from `firstName` / `lastName`.
 */
export interface BackendUser {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  role: UserRole;
  permissions?: string[];
  profilePhotoPath?: string | null;
  institutions?: { id: string; name: string; type: string; typeName?: string | null; code?: string | null }[];
  organizations?: { id: string; name: string }[];
}

/**
 * What the login form sends to POST /api/v1/auth/login. This dashboard's
 * server adds `portal: "TRAINER"` itself.
 */
export interface LoginPayload {
  email: string;
  password?: string;
  deviceId?: string;
  /** Retry after DEVICE_LIMIT_REACHED: end the account's other sessions and sign in here. */
  signOutOthers?: boolean;
  /** The page the visitor was sent to sign in from (`?next=`); the server honours only a trainer path. */
  next?: string;
}

/**
 * The `data` of a successful POST /api/v1/auth/login (inside the
 * `{ success, message, data }` envelope).
 *
 * No user and no token: the session cookies are already set, and the page
 * opened next loads the user on the server.
 */
export interface LoginResult {
  /** Where to go now, as a full page load. */
  redirectTo: string;
  /** Sent, as `true`, only when the account must change its password. */
  mustChangePassword?: boolean;
}

export interface ForgotPasswordPayload {
  email: string;
  appType?: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export interface SetPasswordPayload {
  token: string;
  newPassword: string;
  password?: string;
  email?: string;
}

export interface VerifyTokenResponse {
  success: boolean;
  message: string;
  email?: string;
  role?: string;
  statusCode?: number;
}
