"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { apiClient } from "@/services/api/apiClient";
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

  const load = useCallback(async () => {
    try {
      // Parallel fetch: notifications list and dedicated unread count endpoint
      const [feedResponse, countResponse] = await Promise.all([
        apiClient.get("/notifications", { params: { limit: 20 } }),
        apiClient.get("/notifications/unread-count").catch(() => null),
      ]);

      const rows = feedResponse.data?.data;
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

      if (countResponse?.data?.data?.unread !== undefined) {
        setUnreadCount(Number(countResponse.data.data.unread));
      } else {
        setUnreadCount(parsedItems.filter((item) => item.unread).length);
      }

      setError("");
    } catch (cause) {
      setError(parseApiError(cause, "Could not load notifications.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Only a write to notifications themselves is relevant to the bell; other writes no longer reload it.
  useEffect(() => onDataChanged(() => {
    void load();
  }, "/notifications"), [load]);

  const markRead = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, unread: false } : item))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    void apiClient.put(`/notifications/${encodeURIComponent(id)}/read`).catch(() => void load());
  };

  const markAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    setUnreadCount(0);
    void apiClient.put("/notifications/read-all").catch(() => void load());
  };

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) void load(); }}>
      <DropdownMenuTrigger asChild>
        <button
          className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground shadow-xs transition-colors hover:border-border/80 hover:bg-accent hover:text-accent-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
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
        className="w-[calc(100vw-2rem)] max-w-[380px] overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-xl sm:w-[380px]"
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
                onClick={() => void load()}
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
