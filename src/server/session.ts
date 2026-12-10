/// <reference types="react/canary" />
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { UI_PERMISSIONS } from "@/lib/uiPermissions";
import type { BackendUser } from "@/services/types/auth.types";
import { ACCESS_COOKIE, API_URL, upstreamHeaders } from "./backend";

export const getServerSession = cache(async (): Promise<BackendUser | null> => {
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!access) return null;
  const res = await fetch(`${API_URL}/auth/me`, {
    headers: upstreamHeaders(await headers(), `${ACCESS_COOKIE}=${access}`),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = await res.json().catch(() => null);
  return body?.data ? toClientSession(body.data) : null;
});

type Row = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const rows = (value: unknown): Row[] =>
  Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === "object") : [];

function toClientSession(data: Row): BackendUser | null {
  if (String(data.role ?? "").toUpperCase() !== "TRAINER" || typeof data.id !== "string") return null;
  const permissions = Array.isArray(data.permissions)
    ? data.permissions.filter((code): code is string => typeof code === "string" && UI_PERMISSIONS.has(code))
    : [];
  return {
    id: data.id,
    firstName: text(data.firstName),
    lastName: text(data.lastName),
    email: text(data.email) ?? "",
    role: "TRAINER",
    permissions,
    profilePhotoPath: text(data.profilePhotoPath),
    institutions: rows(data.institutions).map((institution) => ({
      id: String(institution.id ?? ""),
      name: String(institution.name ?? ""),
      type: String(institution.type ?? ""),
      typeName: text(institution.typeName),
      code: text(institution.code),
    })),
    organizations: rows(data.organizations).map((organization) => ({
      id: String(organization.id ?? ""),
      name: String(organization.name ?? ""),
    })),
  };
}
