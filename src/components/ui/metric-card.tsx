import React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type MetricCardVariant =
  | "default"
  | "blue"
  | "emerald"
  | "purple"
  | "amber"
  | "rose"
  | "indigo"
  | "primary";

export interface MetricCardProps {
  title: string;
  value: React.ReactNode;
  subtext?: string;
  icon: React.ReactNode;
  variant?: MetricCardVariant;
  onClick?: () => void;
  className?: string;
  badge?: React.ReactNode;
  active?: boolean;
  compact?: boolean;
  /** Dodatkowa treść pod podpisem (np. pasek postępu). */
  footer?: React.ReactNode;
  /** Opis akcji karty klikalnej (tooltip). */
  hint?: string;
}

/** Kolor niesie tylko ikona; karta i liczby są neutralne, żeby zestaw kafelków czytało się jak jedną całość. */
const ICON_STYLES: Record<MetricCardVariant, string> = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  blue: "bg-info/10 text-info",
  emerald: "bg-success/10 text-success",
  purple: "bg-purple-500/10 text-purple-700 dark:text-purple-300",
  amber: "bg-warning/10 text-warning",
  rose: "bg-destructive/10 text-destructive",
  indigo: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
};

export function MetricCard({
  title,
  value,
  subtext,
  icon,
  variant = "default",
  onClick,
  className,
  badge,
  active,
  compact = false,
  footer,
  hint,
}: MetricCardProps) {
  const isClickable = Boolean(onClick);
  const titleNode = (
    <p className="truncate text-xs font-semibold text-muted-foreground">{title}</p>
  );

  return (
    <Card
      onClick={onClick}
      role={isClickable ? "button" : undefined}
      aria-pressed={isClickable && active !== undefined ? active : undefined}
      title={hint}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick?.();
        }
      } : undefined}
      className={cn(
        "group w-full text-left transition-all",
        compact ? "p-2" : "p-3",
        isClickable && "cursor-pointer select-none hover:shadow-xs hover:border-foreground/30 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active && "ring-1 ring-primary ring-offset-1",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {badge ? (
            <div className="flex items-center gap-1.5">
              {titleNode}
              {badge}
            </div>
          ) : (
            titleNode
          )}
          <p
            className={cn(
              "font-bold tabular-nums tracking-tight text-foreground truncate",
              compact ? "mt-0.5 text-lg leading-tight" : "mt-1 text-2xl leading-tight"
            )}
          >
            {value}
          </p>
        </div>
        <div
          className={cn(
            "shrink-0 rounded-md flex items-center justify-center transition-transform",
            compact ? "p-1.5" : "p-2",
            ICON_STYLES[variant],
            isClickable && "group-hover:scale-105"
          )}
        >
          {icon}
        </div>
      </div>
      {subtext && (
        <p className="mt-1 truncate text-[11px] text-muted-foreground">
          {subtext}
        </p>
      )}
      {footer}
    </Card>
  );
}

const STATS_GRID_COLUMNS = {
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5",
} as const;

export interface StatsGridProps {
  children: React.ReactNode;
  columns?: keyof typeof STATS_GRID_COLUMNS;
  className?: string;
}

/** Siatka kart KPI (`MetricCard`) — jednolite odstępy i punkty łamania we wszystkich sekcjach. */
export function StatsGrid({ children, columns = 4, className }: StatsGridProps) {
  return (
    <div className={cn("grid gap-3 select-none", STATS_GRID_COLUMNS[columns], className)}>
      {children}
    </div>
  );
}
