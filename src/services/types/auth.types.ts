export type UserRole =
  | "TRAINER"
  | "TRAINEE"
  | "SUPER_ADMIN"
  | "TN_GOVT_ADMIN"
  | "INSTITUTION_ADMIN"
  | "ADMIN";

export interface BackendUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  name?: string;
  role: UserRole;
  permissions?: string[];
  institutions?: {id:string;name:string;type:string;typeName?:string | null;code?:string}[];
  organizations?: {id:string;name:string}[];
  institutionId?: string | null;
  institutionName?: string | null;
  status?: string;
  phone?: string;
  avatar?: string;
  createdAt?: string;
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

export interface LoginResponseData {
  success?: boolean;
  /**
   * When the access token expires, as epoch seconds / a duration in seconds.
   *
   * There is no `accessToken` field: the API sets both tokens as httpOnly
   * cookies and returns neither. These two are all a client needs, because
   * their only purpose is scheduling the next silent refresh.
   */
  tokenExpiry?: number;
  expiresIn?: number;
  user?: BackendUser;
  requiresOtp?: boolean;
  verificationId?: string;
  method?: "EMAIL_OTP" | "SMS_OTP";
  expiresAt?: string;
  message?: string;
}

export interface VerifyOtpPayload {
  verificationId: string;
  otp: string;
  deviceId?: string;
  portal?: PortalName;
  signOutOthers?: boolean;
}

export interface VerifyOtpResponseData {
  success?: boolean;
  tokenExpiry?: number;
  expiresIn?: number;
  user: BackendUser;
  message?: string;
}

export interface ResendOtpPayload {
  verificationId: string;
  deviceId?: string;
}

export interface SessionRestoreResponseData {
  success?: boolean;
  message?: string;
  tokenExpiry?: number;
  expiresIn?: number;
  user: BackendUser;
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
