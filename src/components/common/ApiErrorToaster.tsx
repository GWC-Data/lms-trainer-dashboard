"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { API_ERROR_EVENT } from "@/services/api/apiClient";

export function ApiErrorToaster() {
  useEffect(() => {
    const onError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (message) toast.error(message, { id: "api-error" });
    };
    window.addEventListener(API_ERROR_EVENT, onError);
    return () => window.removeEventListener(API_ERROR_EVENT, onError);
  }, []);
  return null;
}
