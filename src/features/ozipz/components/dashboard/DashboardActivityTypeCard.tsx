import { Card } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";

export interface ActionTypeStatItem {
  type: string;
  count: number;
  participants: number;
}

interface DashboardActivityTypeCardProps {
  typeStats: ActionTypeStatItem[];
}

const VISIBLE_LIMIT = 6;

export function DashboardActivityTypeCard({ typeStats }: DashboardActivityTypeCardProps) {
  const visible = typeStats.slice(0, VISIBLE_LIMIT);
  const rest = typeStats.slice(VISIBLE_LIMIT);
  const max = visible[0]?.count || 1;

  return (
    <Card className="space-y-2.5 p-3.5">
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
        <BarChart3 className="size-3.5 shrink-0 text-primary" />
        Formy działań {new Date().getFullYear()}
      </h3>
      {typeStats.length === 0 ? (
        <p className="text-xs text-muted-foreground">Brak działań w bieżącym roku.</p>
      ) : (
        <ul className="space-y-2 text-xs">
          {visible.map((stat) => (
            <li key={stat.type} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 break-words text-foreground first-letter:uppercase">{stat.type.replace(/_/g, " ")}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <strong className="text-foreground">{stat.count}</strong>
                  {stat.participants > 0 && ` · ${stat.participants.toLocaleString("pl-PL")} os.`}
                </span>
              </div>
              <div className="h-1 rounded-full bg-muted" aria-hidden="true">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${(stat.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
          {rest.length > 0 && (
            <li className="flex justify-between gap-2 text-muted-foreground">
              <span>Pozostałe formy ({rest.length})</span>
              <strong className="tabular-nums text-foreground">{rest.reduce((sum, stat) => sum + stat.count, 0)}</strong>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}
