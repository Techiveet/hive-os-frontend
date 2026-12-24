"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Circle,
  Loader2,
  MessageSquare,
  Mail,
  AlertCircle,
  ClipboardCheck,
  Database,
  Volume2,
  VolumeX,
  PackageMinus,
  Receipt,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useMessageSound } from "@/hooks/use-message-sound";
import { cn } from "@/lib/utils";
import { getAccessToken } from "@/lib/runtime-context";
import { desktopNotificationState, requestDesktopNotifications, showDesktopNotification } from "@/lib/desktop-notifications";
import { getUserNotificationChannelNames, initEcho } from "@/lib/echo";
import {
  fetchNotificationCenter,
  markNotificationsRead,
  notificationDetailPath,
  type AppNotification,
} from "@/lib/notifications";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type TopbarNotification = AppNotification;

type NotificationCenterResponse = {
  data: {
    unread_count: number;
    notifications: TopbarNotification[];
  };
};

type IncomingNotificationPayload = {
  id?: string;
  type?: string;
  created_at?: string;
  read_at?: string | null;
  data?: Record<string, unknown>;
  [key: string]: unknown;
};

type ActiveNotificationUser = {
  id?: number | string | null;
};

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeIncomingNotification(
  notification: IncomingNotificationPayload,
): TopbarNotification | null {
  const root = toRecord(notification);
  const nestedData = toRecord(notification.data);
  const data = Object.keys(nestedData).length > 0 ? nestedData : root;
  const id = toText(notification.id) || toText(data.id);

  // Skip unstable payloads — random IDs inflate the unread badge.
  if (!id) {
    return null;
  }

  return {
    id,
    type: toText(notification.type) || toText(data.type) || "system",
    category: toText(data.category) || "system",
    title: toText(data.title) || "New notification",
    body: toText(data.body),
    url: toText(data.url) || toText(data.review_url) || toText(data.action_url),
    created_at:
      toText(notification.created_at) ||
      toText(data.created_at) ||
      new Date().toISOString(),
    read_at: toText(notification.read_at),
    data,
  };
}

function categoryIcon(category: string) {
  switch (category) {
    case "support_chat":
    case "chat":
      return MessageSquare;
    case "mail":
      return Mail;
    case "workflow":
      return ClipboardCheck;
    case "stock_low":
    case "stock_expiring":
      return PackageMinus;
    case "invoice_overdue":
    case "bill_due":
      return Receipt;
    case "backup":
      return Database;
    case "backup_failed":
      return AlertCircle;
    default:
      return Bell;
  }
}

function categoryTone(category: string) {
  switch (category) {
    case "support_chat":
    case "chat":
      return "bg-blue-50 border-blue-100 text-blue-600";
    case "mail":
      return "bg-amber-50 border-amber-100 text-amber-600";
    case "workflow":
      return "bg-emerald-50 border-emerald-100 text-emerald-600";
    case "demo":
      return "bg-purple-50 border-purple-100 text-purple-600";
    case "stock_low":
    case "stock_expiring":
    case "invoice_overdue":
    case "bill_due":
      return "bg-amber-50 border-amber-100 text-amber-600";
    case "backup":
      return "bg-indigo-50 border-indigo-100 text-indigo-600";
    case "backup_failed":
      return "bg-rose-50 border-rose-100 text-rose-600";
    default:
      return "bg-slate-50 border-slate-100 text-slate-600";
  }
}

export function TopbarNotificationsIcon({
  activeUser,
}: {
  activeUser: ActiveNotificationUser | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [desktop, setDesktop] = useState<ReturnType<typeof desktopNotificationState>>("unsupported");
  useEffect(() => setDesktop(desktopNotificationState()), []);
  const messageSound = useMessageSound(`staff:${activeUser?.id ?? "guest"}`);
  const observed = useRef<Set<string> | null>(null);
  const listeningSince = useRef(Date.now());
  useEffect(() => {
    observed.current = null;
    listeningSince.current = Date.now();
  }, [activeUser?.id]);

  const {
    data: notificationCenter,
    isLoading,
    isFetched,
  } = useQuery<NotificationCenterResponse>({
    queryKey: ["dashboard-notifications"],
    queryFn: () => fetchNotificationCenter(8, true),
    enabled: !!activeUser?.id,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });

  const unreadCount = notificationCenter?.data?.unread_count ?? 0;
  const notifications = (notificationCenter?.data?.notifications ?? []).filter(
    (item) => !item.read_at,
  );
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const applyReadState = useCallback((unread_count: number, removedIds: string[]) => {
    queryClient.setQueryData<NotificationCenterResponse | undefined>(
      ["dashboard-notifications"],
      (current) => {
        if (!current) return current;

        return {
          data: {
            unread_count,
            notifications: current.data.notifications.filter(
              (item) => !removedIds.includes(item.id),
            ),
          },
        };
      },
    );
    queryClient.invalidateQueries({ queryKey: ["notifications-list"] });
  }, [queryClient]);

  // Whatever way it arrived, live or with the regular check, a notification is announced once.
  const announce = useCallback(
    (item: TopbarNotification) => {
      const page = pathnameRef.current;
      const ownPage =
        (item.category === "chat" && page.startsWith("/dashboard/chat")) ||
        (item.category === "mail" && page.startsWith("/dashboard/mail")) ||
        (item.category === "workflow" && page.startsWith("/dashboard/workflow/approvals"));
      // Chat, mail and approvals show and sound their own while they are open.
      if (ownPage) return;
      messageSound.play(item.id);

      const href = item.category === "support_chat" && item.url ? item.url : notificationDetailPath(item.id);
      const show = item.category === "backup_failed" ? toast.error : item.category === "backup" ? toast.success : toast.info;
      show(item.title || "New notification", {
        id: item.id,
        description: item.body,
        action: { label: "View", onClick: () => router.push(href) },
      });
      showDesktopNotification(item, () => router.push(href));
    },
    [messageSound.play, router],
  );

  useEffect(() => {
    if (!isFetched) return;
    const items = notificationCenter?.data?.notifications ?? [];
    if (observed.current === null) {
      observed.current = new Set(items.map((item) => item.id));
      return;
    }
    for (const item of items) {
      if (observed.current.has(item.id)) continue;
      observed.current.add(item.id);
      if (!item.read_at && Date.parse(item.created_at ?? "") >= listeningSince.current - 60_000) announce(item);
    }
  }, [isFetched, notificationCenter, announce]);

  useEffect(() => {
    if (!activeUser?.id) return;

    const token = getAccessToken();
    if (!token) return;

    try {
      const echo = initEcho(token);
      if (!echo) return;
      const channelNames = getUserNotificationChannelNames(activeUser.id);
      channelNames.forEach((channelName) => echo.leave(channelName));

      const handleNotification = (payload: IncomingNotificationPayload) => {
        const incoming = normalizeIncomingNotification(payload);
        if (!incoming || incoming.read_at) {
          queryClient.invalidateQueries({
            queryKey: ["dashboard-notifications"],
          });
          return;
        }
        if (observed.current?.has(incoming.id)) return;
        observed.current?.add(incoming.id);
        announce(incoming);

        // Only patch the cache after the first server fetch so login badge stays accurate.
        queryClient.setQueryData<NotificationCenterResponse | undefined>(
          ["dashboard-notifications"],
          (current) => {
            if (!current?.data) {
              return current;
            }

            const existing = current.data.notifications ?? [];
            const alreadyExists = existing.some(
              (item) => item.id === incoming.id,
            );
            const unreadOnly = [
              incoming,
              ...existing.filter(
                (item) => item.id !== incoming.id && !item.read_at,
              ),
            ].slice(0, 8);

            return {
              data: {
                unread_count: alreadyExists
                  ? current.data.unread_count
                  : current.data.unread_count + 1,
                notifications: unreadOnly,
              },
            };
          },
        );

        queryClient.invalidateQueries({
          queryKey: ["dashboard-notifications"],
        });
      };

      channelNames.forEach((channelName) => {
        echo
          .private(channelName)
          .notification(handleNotification)
          .listen(".NotificationsSettled", (event: { ids: string[]; unread_count: number }) => {
            applyReadState(event.unread_count, event.ids);
          });
      });

      return () => {
        channelNames.forEach((channelName) => echo.leave(channelName));
      };
    } catch (error) {
      console.log("Echo notification initialization failed", error);
    }
  }, [activeUser?.id, queryClient, announce, applyReadState]);

  const markAsRead = async (notificationId: string) => {
    try {
      const result = await markNotificationsRead([notificationId]);
      applyReadState(result.unread_count, [notificationId]);
    } catch {
      toast.error("We could not mark that notification as read.");
    }
  };

  const markAllAsRead = async () => {
    try {
      const result = await markNotificationsRead();
      applyReadState(
        result.unread_count,
        notifications.map((item) => item.id),
      );
      toast.success("All notifications marked as read");
    } catch {
      toast.error("We could not mark notifications as read.");
    }
  };

  const handleNotificationClick = async (notification: TopbarNotification) => {
    setIsOpen(false);
    // Navigate first; detail page also marks read. Still remove from panel immediately.
    void markAsRead(notification.id);
    router.push(notification.category === "support_chat" && notification.url
      ? notification.url
      : notificationDetailPath(notification.id));
  };

  const badgeCount = isFetched ? unreadCount : null;

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          id="tour-topbar-notifications"
          variant="ghost"
          aria-label={`Notifications, ${unreadCount} unread`}
          className="relative h-11 w-11 rounded-xl p-0 shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {badgeCount !== null ? (
            <span
              className={`absolute -top-1 -right-1 flex min-w-[18px] h-[18px] items-center justify-center rounded-full px-1 text-[11px] font-black text-white shadow-sm transition-colors ${
                badgeCount > 0 ? "bg-destructive" : "bg-muted-foreground"
              }`}
            >
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-80 sm:w-96 p-0 rounded-2xl shadow-xl z-[100] border-border/60"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b gap-2">
          <DropdownMenuLabel className="p-0 font-bold text-sm">
            Notifications
          </DropdownMenuLabel>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {unreadCount} unread
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  void markAllAsRead();
                }}
                className="text-[11px] font-semibold text-primary hover:underline underline-offset-2 inline-flex items-center gap-1"
                title="Mark all as read"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-b px-4 py-1">
          <span className="text-xs text-muted-foreground">Sound for new notifications</span>
          <button
            type="button"
            onClick={messageSound.toggle}
            aria-label={messageSound.enabled ? "Turn notification sound off" : "Turn notification sound on"}
            title={messageSound.enabled ? "Turn notification sound off" : "Turn notification sound on"}
            className="flex h-11 w-11 items-center justify-center rounded-md bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:outline-sky-300"
          >
            {messageSound.enabled ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        {desktop === "default" ? (
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
            <span className="text-xs text-muted-foreground">Also show them when Hive is in the background</span>
            <Button type="button" size="sm" variant="outline" className="h-11" onClick={() => void requestDesktopNotifications().then(setDesktop)}>Turn on</Button>
          </div>
        ) : null}
        <div className="flex max-h-[360px] flex-col overflow-y-auto">
          {isLoading ? (
            <div className="flex justify-center items-center py-8 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-6 text-sm text-muted-foreground">
              You&apos;re all caught up.
            </div>
          ) : (
            notifications.map((notification) => {
              const Icon = categoryIcon(notification.category);
              return (
                <DropdownMenuItem
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className="relative flex cursor-pointer flex-col items-start gap-1 rounded-none border-b border-border/40 px-4 py-3 focus:bg-muted/50 bg-muted/20"
                >
                  <div className="flex w-full items-start gap-3 pr-7">
                    <div
                      className={cn(
                        "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        categoryTone(notification.category),
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                      <div className="flex w-full items-start justify-between gap-3">
                        <span className="text-[13px] leading-tight font-bold text-foreground">
                          {notification.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {notification.created_at
                            ? formatDistanceToNow(
                                new Date(notification.created_at),
                                { addSuffix: true },
                              )
                            : "just now"}
                        </span>
                      </div>

                      {notification.body ? (
                        <div className="text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
                          {notification.body}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void markAsRead(notification.id);
                    }}
                    className="absolute bottom-3 right-4 h-6 w-6 rounded-full flex items-center justify-center hover:bg-background shadow-sm border border-transparent hover:border-border transition-all"
                    title="Mark as read"
                  >
                    <Circle className="h-3.5 w-3.5 fill-primary text-primary" />
                  </button>
                </DropdownMenuItem>
              );
            })
          )}
        </div>

        <DropdownMenuSeparator className="m-0" />
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            Only unread items appear here.
          </span>
          <Link
            href="/dashboard/notifications"
            onClick={() => setIsOpen(false)}
            className="text-xs font-semibold text-primary hover:underline underline-offset-2"
          >
            View all
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
