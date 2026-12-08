"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { apiClient, deduplicatedGet } from "@/services/api/apiClient";
import { parseApiError } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface Item {
  id: string;
  title: string;
  body: string;
  category: string;
  resourceType: string | null;
  createdAt: string;
  unread: boolean;
}

const linkFor = (item: Item): string => {
  const key = (item.resourceType ?? item.category).toLowerCase();
  if (key.includes("certificate")) return "/trainer/reports";
  if (key.includes("assess") || key.includes("assign") || key.includes("submission")) return "/trainer/reports";
  if (key.includes("attendance")) return "/trainer/attendance";
  if (key.includes("batch") || key.includes("enrol")) return "/trainer/batches";
  return "/trainer/dashboard";
};

/**
 * Bell for the signed-in trainer, backed by GET /notifications?limit=20, GET /notifications/unread-count,
 * PUT /notifications/:id/read and PUT /notifications/read-all.
 */
export function TrainerNotificationMenu() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const lastLoadedAt = useRef(0);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const openRef = useRef(false);

  /** Badge only: one lightweight request. Used on mount and for background refreshes while the panel is closed. */
  const loadCount = useCallback(async () => {
    try {
      const countData = await deduplicatedGet<{ data?: { unread?: number } }>("/notifications/unread-count");
      if (!isMounted.current) return;
      if (countData?.data?.unread !== undefined) setUnreadCount(Number(countData.data.unread));
    } catch {
      /* badge stays as it was; the list load on open reports real errors */
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, []);

  /** Full list, fetched only when the panel is opened (throttled) or the user acts on a notification. */
  const load = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && lastLoadedAt.current > 0 && now - lastLoadedAt.current < 15000) {
      return;
    }

    try {
      setLoading(true);
      const [feedData, countData] = await Promise.all([
        deduplicatedGet<{ data?: Record<string, unknown>[] }>("/notifications", { params: { limit: 20 } }),
        deduplicatedGet<{ data?: { unread?: number } }>("/notifications/unread-count").catch(() => null),
      ]);
      if (!isMounted.current) return;

      lastLoadedAt.current = Date.now();
      const rows = feedData?.data;
      const parsedItems: Item[] = Array.isArray(rows)
        ? rows.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            title: String(row.title ?? "Notification"),
            body: String(row.body ?? ""),
            category: String(row.category ?? ""),
            resourceType: row.resourceType == null ? null : String(row.resourceType),
            createdAt: String(row.createdAt ?? ""),
            unread: Boolean(row.unread ?? (row.readAt == null)),
          }))
        : [];

      setItems(parsedItems);

      if (countData?.data?.unread !== undefined) {
        setUnreadCount(Number(countData.data.unread));
      } else {
        setUnreadCount(parsedItems.filter((item) => item.unread).length);
      }

      setError("");
    } catch (cause) {
      if (!isMounted.current) return;
      setError(parseApiError(cause, "Could not load notifications.").message);
    } finally {
      if (isMounted.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadCount();
  }, [loadCount]);

  // Only a write to notifications themselves is relevant to the bell. Refresh the list only if it is on screen.
  useEffect(() => onDataChanged(() => {
    if (openRef.current) void load(true);
    else {
      lastLoadedAt.current = 0; // the cached list is now stale; the next open refetches it
      void loadCount();
    }
  }, "/notifications"), [load, loadCount]);

  const markRead = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, unread: false } : item))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    lastLoadedAt.current = Date.now();
    void apiClient.put(`/notifications/${encodeURIComponent(id)}/read`).catch(() => void load(true));
  };

  const markAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    setUnreadCount(0);
    lastLoadedAt.current = Date.now();
    void apiClient.put("/notifications/read-all").catch(() => void load(true));
  };

  return (
    <DropdownMenu onOpenChange={(open) => { openRef.current = open; if (open) void load(); }}>
      <DropdownMenuTrigger asChild>
        <button
          className="relative flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:bg-[#FDF3F0] hover:text-[#DE896A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] cursor-pointer"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold tabular-nums text-destructive-foreground ring-2 ring-card">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-2rem)] max-w-[380px] overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white p-0 shadow-sm sm:w-[380px]"
      >
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
          <div>
            <h4 className="text-sm font-semibold text-foreground">Notifications</h4>
            <p className="text-xs text-muted-foreground">
              {loading ? "Checking…" : unreadCount ? `${unreadCount} unread` : "All caught up"}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-[320px] divide-y divide-border overflow-y-auto">
          {error ? (
            <div role="alert" className="px-4 py-8 text-center">
              <p className="text-sm text-foreground">{error}</p>
              <button
                type="button"
                onClick={() => void load(true)}
                className="mt-2 text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : !loading && items.length === 0 ? (
            <div className="px-4 py-9 text-center">
              <p className="text-sm font-semibold text-foreground">No notifications</p>
              <p className="mt-1 text-xs text-muted-foreground">Updates about your batches will appear here.</p>
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.unread) markRead(item.id);
                  router.push(linkFor(item));
                }}
                className="flex w-full items-start gap-3 p-3.5 text-left transition-colors hover:bg-muted/50 focus:bg-muted/50 focus:outline-none cursor-pointer"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    item.unread ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${item.unread ? "font-semibold text-foreground" : "font-normal text-muted-foreground"}`}>
                    {item.title}
                  </span>
                  {item.body && (
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground line-clamp-2">
                      {item.body}
                    </span>
                  )}
                  <span className="mt-1 block text-[11px] text-muted-foreground/80">
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
