import { cn } from "cn";

import { useI18n } from "../i18n/I18n.tsx";
import { Badge } from "../ui-kit/components/badge.tsx";

export function Wordmark({
  size = "lg",
  className,
}: {
  size?: "sm" | "lg";
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      className={cn(
        "flex items-baseline gap-1.5 font-extrabold tracking-tight select-none",
        size === "lg" ? "text-3xl" : "text-xl",
        className,
      )}
    >
      <span className="whitespace-nowrap text-foreground">Mini</span>
      <span className="whitespace-nowrap text-minidice-red">Dice</span>
      <Badge variant="secondary" className="ml-0.5 self-center text-[11px]">
        {t("app.demoBadge")}
      </Badge>
    </div>
  );
}
