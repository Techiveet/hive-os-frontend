import type { AppNotification } from "@/lib/notifications";

/** The notifications of the computer or phone itself, shown while Hive is not the window in front. */
export function desktopNotificationState(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window && window.isSecureContext ? Notification.permission : "unsupported";
}

export async function requestDesktopNotifications(): Promise<NotificationPermission | "unsupported"> {
  return desktopNotificationState() === "unsupported" ? "unsupported" : Notification.requestPermission();
}

export function showDesktopNotification(item: AppNotification, open: () => void): void {
  if (desktopNotificationState() !== "granted" || document.visibilityState === "visible") return;
  try {
    // The tag keeps several open tabs from showing the same one twice.
    const shown = new Notification(item.title, { body: item.body ?? undefined, tag: item.id });
    shown.onclick = () => {
      window.focus();
      open();
      shown.close();
    };
  } catch {
    // Android browsers allow these only from a service worker; the bell and the message on the page still work there.
  }
}
