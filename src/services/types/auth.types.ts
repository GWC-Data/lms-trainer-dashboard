export type UserRole =
  | "TRAINER"
  | "TRAINEE"
  | "SUPER_ADMIN"
  | "TN_GOVT_ADMIN"
  | "INSTITUTION_ADMIN"
  | "ADMIN";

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

export interface LoginPayload {
  email: string;
  password?: string;
  deviceId?: string;
  signOutOthers?: boolean;
  next?: string;
}

export interface LoginResult {
  redirectTo: string;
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
