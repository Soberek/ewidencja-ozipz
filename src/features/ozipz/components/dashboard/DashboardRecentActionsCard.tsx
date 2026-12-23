import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileCheck, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDatePl } from "../../utils/dateUtils";
import type { HealthPromotionTab, OzipzAction } from "../../types/ozipz.types";

interface DashboardRecentActionsCardProps {
  actionsCount: number;
  recentActions: OzipzAction[];
  onNavigateTab: (tab: HealthPromotionTab) => void;
  onOpenAction: (action: OzipzAction) => void;
  onOpenAddAction: () => void;
}

export function DashboardRecentActionsCard({
  actionsCount,
  recentActions,
  onNavigateTab,
  onOpenAction,
  onOpenAddAction,
}: DashboardRecentActionsCardProps) {
  return (
    <Card className="p-3.5 bg-card border border-border rounded-[3px] shadow-none space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
          <FileCheck className="size-3.5 text-primary" />
          Ostatnie działania
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onNavigateTab("dzialania")}
          className="h-6 text-[11px] text-primary hover:text-primary/80 hover:bg-primary/10 font-bold gap-0.5 px-1.5 rounded-[2px]"
        >
          Wszystkie działania ({actionsCount}) <ChevronRight className="size-3" />
        </Button>
      </div>

      {recentActions.length === 0 ? (
        <EmptyState
          title="Brak zarejestrowanych działań"
          description="Dodaj pierwsze działanie, aby zobaczyć je tutaj."
          actionLabel="Nowe działanie"
          onAction={onOpenAddAction}
        />
      ) : (
        <ul className="divide-y divide-border/70">
          {recentActions.map((act) => {
            const topic = act.programName || act.topic;
            const details = [act.facilityName, act.municipality, topic !== act.title && topic].filter(Boolean).join(" · ");
            return (
              <li key={act.id}>
                <button
                  type="button"
                  aria-label={`Otwórz działanie: ${act.title}`}
                  onClick={() => onOpenAction(act)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[3px] px-1.5 py-2 text-left text-xs transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-foreground" title={act.title}>{act.title}</span>
                    <span className="block truncate text-[11px] text-muted-foreground" title={details}>{details}</span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-foreground">{formatDatePl(act.date)}</span>
                    {act.participantsCount > 0 && (
                      <span className="block text-[11px] text-muted-foreground">{act.participantsCount.toLocaleString("pl-PL")} os.</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
