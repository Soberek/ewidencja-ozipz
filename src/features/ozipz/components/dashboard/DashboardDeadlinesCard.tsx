import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlarmClock, CalendarClock, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useModalStore } from "../../store/useModalStore";
import { DEADLINE_HORIZON_DAYS, describeDaysLeft, type DeadlineItem } from "../../utils/deadlineUtils";
import { formatDatePl } from "../../utils/dateUtils";

const KIND_ICONS = { letter: Mail, schedule: CalendarClock, closeMonth: Lock } as const;
const SEVERITY_VARIANTS = { overdue: "destructive-soft", today: "warning-soft", soon: "info-soft" } as const;
const VISIBLE_LIMIT = 5;

interface DashboardDeadlinesCardProps {
  deadlines: DeadlineItem[];
}

/** Zaległe i nadchodzące terminy (pisma, harmonogram, blokada miesiąca) z przejściem do właściwego rekordu. */
export function DashboardDeadlinesCard({ deadlines }: DashboardDeadlinesCardProps) {
  const navigate = useNavigate();
  const openModal = useModalStore((state) => state.openModal);
  const [showAll, setShowAll] = useState(false);
  const overdueCount = deadlines.filter((item) => item.severity === "overdue").length;

  const open = (item: DeadlineItem) => {
    navigate(item.path);
    if (item.letter) openModal("letter", { item: item.letter });
    else if (item.scheduleEvent) openModal("schedule", { item: item.scheduleEvent });
  };

  return (
    <Card className="p-3.5 bg-card border border-border rounded-[3px] shadow-none space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
          <AlarmClock className="size-3.5 text-primary" />
          Terminy
        </h3>
        {overdueCount > 0 && <Badge variant="destructive-soft">{overdueCount} po terminie</Badge>}
      </div>

      {deadlines.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Brak zaległości i terminów w najbliższych {DEADLINE_HORIZON_DAYS} dniach. Termin odpowiedzi na pismo ustawisz w formularzu pisma.
        </p>
      ) : (
        <ul className="divide-y divide-border/70">
          {(showAll ? deadlines : deadlines.slice(0, VISIBLE_LIMIT)).map((item) => {
            const Icon = KIND_ICONS[item.kind];
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => open(item)}
                  title={item.detail}
                  className="flex w-full cursor-pointer items-start gap-2 rounded-[3px] px-1.5 py-2 text-left text-xs transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block break-words font-bold text-foreground">{item.title}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{item.detail}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Badge variant={SEVERITY_VARIANTS[item.severity]} className="px-1.5 py-0 text-[11px]">{describeDaysLeft(item.daysLeft)}</Badge>
                      <span className="text-[11px] tabular-nums text-muted-foreground">{formatDatePl(item.dueDate)}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {deadlines.length > VISIBLE_LIMIT && (
        <Button variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)} className="h-7 w-full text-[11px] text-primary">
          {showAll ? "Pokaż mniej" : `Pokaż wszystkie (${deadlines.length})`}
        </Button>
      )}
    </Card>
  );
}
