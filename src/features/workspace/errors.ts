import { apiErrorMessage } from '@/lib/apiErrors';

export function getApiErrorMessage(cause: unknown, fallback = 'Unable to complete this request.'): string {
  return apiErrorMessage(cause, fallback);
}
