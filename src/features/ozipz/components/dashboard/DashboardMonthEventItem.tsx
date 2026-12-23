import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, Plus } from "lucide-react";
import { formatDatePl } from "../../utils/dateUtils";
import type { EnrichedScheduleEvent } from "../../utils/scheduleExecutionUtils";
import type { OzipzScheduleEvent } from "../../types/ozipz.types";

const STATUS_BADGES = {
  wykonane: { label: "Wykonane", variant: "success-soft" },
  w_trakcie: { label: "W toku", variant: "warning-soft" },
  odroczone: { label: "Odroczone", variant: "destructive-soft" },
  odwolane: { label: "Odwołane", variant: "muted" },
  zaplanowane: { label: "Do realizacji", variant: "info-soft" },
} as const;

interface DashboardMonthEventItemProps {
  event: EnrichedScheduleEvent;
  jrwaInfo: {
    symbol: string;
    label: string;
    description?: string;
  } | null;
  onRegisterAction: (event: OzipzScheduleEvent) => void;
  onShowActions: () => void;
}

export function DashboardMonthEventItem({ event, jrwaInfo, onRegisterAction, onShowActions }: DashboardMonthEventItemProps) {
  const status = STATUS_BADGES[event.effectiveStatus];
  const isRange = Boolean(event.endDate) && event.endDate!.slice(0, 10) !== event.eventDate.slice(0, 10);

  return (
    <div className="flex flex-col justify-between gap-2 rounded-[3px] border border-border bg-card p-2.5 text-xs transition-colors hover:bg-muted/30 sm:flex-row sm:items-center">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 break-words font-bold text-foreground">{event.title}</span>
          <Badge variant={status.variant} className="px-1.5 py-0 text-[11px]">{status.label}</Badge>
        </div>
        <p className="break-words text-[11px] text-muted-foreground">
          <span className="tabular-nums text-foreground/80">
            {formatDatePl(event.eventDate)}{isRange && ` – ${formatDatePl(event.endDate)}`}
          </span>
          {event.location && <> · {event.location}</>}
        </p>
        {jrwaInfo && (
          <p className="break-words text-[11px] text-muted-foreground" title={jrwaInfo.description}>
            {jrwaInfo.symbol && <span className="font-semibold text-foreground/80">JRWA {jrwaInfo.symbol}: </span>}
            <span>{jrwaInfo.label}</span>
          </p>
        )}
      </div>

      {event.effectiveStatus === "wykonane" ? (
        <Button size="sm" variant="ghost" onClick={onShowActions} className="h-7 shrink-0 gap-1 self-start rounded-[2px] px-2 text-[11px] sm:self-center">
          Zobacz w działaniach <ArrowRight className="size-3" />
        </Button>
      ) : event.effectiveStatus !== "odwolane" ? (
        <Button size="sm" variant="outline" onClick={() => onRegisterAction(event)} className="h-7 shrink-0 gap-1 self-start rounded-[2px] px-2 text-[11px] sm:self-center">
          <Plus className="size-3" /> Zarejestruj wykonanie
        </Button>
      ) : null}
    </div>
  );
}
