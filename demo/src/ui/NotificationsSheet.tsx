import { useEffect, useState } from "react";

import { useI18n } from "../i18n/I18n.tsx";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../ui-kit/components/sheet.tsx";

export interface ResolvedNotification {
  id: string;
  title: string;
  body: string;
  art?: string;
  at: number;
  read: boolean;
}

export function NotificationsSheet({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ResolvedNotification[];
}) {
  const { t, locale } = useI18n();
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!open) return;
    const tick = () => setNow(Date.now());
    const start = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, [open]);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  const formatTime = (at: number) => {
    const secs = Math.max(0, Math.round(((now || at) - at) / 1000));
    if (secs < 60) return rtf.format(-secs, "second");
    const mins = Math.round(secs / 60);
    if (mins < 60) return rtf.format(-mins, "minute");
    return rtf.format(-Math.round(mins / 60), "hour");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full max-w-md p-0">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="text-lg font-bold">
            📨 {t("notifications.title")}
          </SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-5">
          {items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {t("notifications.empty")}
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border bg-card p-3.5"
              >
                {item.art ? (
                  <img
                    src={item.art}
                    alt=""
                    className="size-12 shrink-0 rounded-xl bg-muted object-contain object-bottom"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground/70">
                    {formatTime(item.at)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
