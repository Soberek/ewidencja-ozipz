import { format } from "date-fns";
import { pl } from "date-fns/locale/pl";
import { GraduationCap, Package, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DashboardQuickActionsProps {
  onOpenAddAction: () => void;
  onOpenAddParticipation: () => void;
  onOpenAddDistribution: () => void;
}

/** Nagłówek pulpitu: dzisiejsza data i dodawanie najczęstszych wpisów. */
export function DashboardQuickActions({ onOpenAddAction, onOpenAddParticipation, onOpenAddDistribution }: DashboardQuickActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-foreground first-letter:uppercase">
        {format(new Date(), "EEEE, d MMMM yyyy", { locale: pl })}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" onClick={onOpenAddAction} className="h-8 text-xs">
          <Plus className="size-3.5" /> Nowe działanie
        </Button>
        <Button size="sm" variant="outline" onClick={onOpenAddParticipation} className="h-8 text-xs">
          <GraduationCap className="size-3.5 text-muted-foreground" /> Zgłoszenie szkoły
        </Button>
        <Button size="sm" variant="outline" onClick={onOpenAddDistribution} className="h-8 text-xs">
          <Package className="size-3.5 text-muted-foreground" /> Rozdzielnik
        </Button>
      </div>
    </div>
  );
}
