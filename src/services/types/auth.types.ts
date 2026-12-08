export type UserRole =
  | "TRAINER"
  | "TRAINEE"
  | "SUPER_ADMIN"
  | "TN_GOVT_ADMIN"
  | "INSTITUTION_ADMIN"
  | "ADMIN";

/**
 * The signed-in Trainer, as POST /auth/login and POST /auth/refresh return it.
 *
 * These are all the fields the API sends: it returns only what this dashboard
 * reads. Display names are built from `firstName` / `lastName`.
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

/** Which dashboard a sign-in is for. The server refuses a role that does not belong on it. */
export type PortalName = "ADMIN" | "TRAINER" | "TRAINEE";

export interface LoginPayload {
  email: string;
  password?: string;
  deviceId?: string;
  /** Set by authApi; callers never pass it. */
  portal?: PortalName;
  /** Retry after DEVICE_LIMIT_REACHED: end the account's other sessions and sign in here. */
  signOutOthers?: boolean;
}

/**
 * The `data` of POST /auth/login and POST /auth/refresh (inside the
 * `{ success, message, data }` envelope).
 *
 * Both always describe a completed session. The API sets the access and
 * refresh tokens as httpOnly cookies and returns neither, nor any expiry: the
 * client refreshes when a request answers 401, so it has nothing to schedule.
 */
export interface SessionResponseData {
  user: BackendUser;
  /** Sent, as `true`, only when the account must change its password. */
  mustChangePassword?: boolean;
}

export type LoginResponseData = SessionResponseData;

export type SessionRestoreResponseData = SessionResponseData;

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
