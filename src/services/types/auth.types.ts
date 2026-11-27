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

export interface LoginPayload {
  email: string;
  password?: string;
  deviceId?: string;
}

export interface LoginResponseData {
  success?: boolean;
  accessToken?: string;
  tokenExpiry?: number;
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
}

export interface VerifyOtpResponseData {
  success?: boolean;
  accessToken: string;
  tokenExpiry?: number;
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
  accessToken: string;
  tokenExpiry?: number;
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
