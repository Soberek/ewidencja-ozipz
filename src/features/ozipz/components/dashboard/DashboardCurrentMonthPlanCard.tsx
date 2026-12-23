import { useState, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { DashboardMonthEventItem } from "./DashboardMonthEventItem";
import { getJrwaDetails } from "../../utils/programJrwaUtils";
import type { HealthPromotionTab, OzipzScheduleEvent, OzipzAction } from "../../types/ozipz.types";
import { useModalStore } from "../../store/useModalStore";
import { useOzipzDbStore } from "../../store/useOzipzDbStore";
import type { EnrichedScheduleEvent } from "../../utils/scheduleExecutionUtils";

const MONTH_NAMES_PL = [
  "Styczeń",
  "Luty",
  "Marzec",
  "Kwiecień",
  "Maj",
  "Czerwiec",
  "Lipiec",
  "Sierpień",
  "Wrzesień",
  "Październik",
  "Listopad",
  "Grudzień",
];

interface DashboardCurrentMonthPlanCardProps {
  events: EnrichedScheduleEvent[];
  onNavigateTab: (tab: HealthPromotionTab) => void;
  onOpenAction: (action: OzipzAction) => void;
}

export function DashboardCurrentMonthPlanCard({
  events,
  onNavigateTab,
  onOpenAction,
}: DashboardCurrentMonthPlanCardProps) {
  const programs = useOzipzDbStore((s) => s.programs);
  const dictionaryItems = useOzipzDbStore((s) => s.dictionaryItems);
  const jrwaSymbols = useMemo(() => dictionaryItems.filter(
    (item) => item.dictType === "jrwaSymbol" && item.code !== "070" && item.code !== "9010" && !item.id.startsWith("dict-jrw-")
  ), [dictionaryItems]);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const openModal = useModalStore((s) => s.openModal);

  // Helper do pobierania pełnej nazwy i opisu JRWA ze słownika bazy
  const getEventJrwaInfo = (ev: OzipzScheduleEvent) => {
    // 1. Sprawdź czy zadanie ma programId
    if (ev.programId) {
      const prog = programs.find((p) => p.id === ev.programId);
      if (prog) {
        const cleanSym = (prog.jrwaSymbol || ev.jrwa || "").replace(/[^0-9.]/g, "");
        const dictItem = cleanSym ? jrwaSymbols.find((d) => d.code === cleanSym) : null;
        return {
          symbol: cleanSym || prog.jrwaSymbol || "",
          label: prog.name,
          description: prog.description || dictItem?.description || prog.name,
        };
      }
    }

    // 2. Wyciągnij ze słownika JRWA przez getJrwaDetails
    const rawText = `${ev.jrwa || ""} ${ev.category || ""} ${ev.title || ""}`;
    const details = getJrwaDetails(rawText, programs);
    if (details) return details;

    if (ev.category && ev.category.trim() && !ev.category.toLowerCase().includes("ogólne")) {
      return {
        symbol: "",
        label: ev.category.trim(),
        description: ev.category.trim(),
      };
    }

    return null;
  };

  // Filtrowanie zadań dla wybranego miesiąca i roku
  const monthEvents = useMemo(() => {
    const monthStr = String(selectedMonth).padStart(2, "0");
    const prefix = `${selectedYear}-${monthStr}`;

    return events
      .filter((ev) => ev.eventDate.startsWith(prefix))
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  }, [events, selectedMonth, selectedYear]);

  // Statystyki realizacji dla wybranego miesiąca
  const stats = useMemo(() => {
    const total = monthEvents.length;
    let completed = 0;
    let inProgress = 0;
    let planned = 0;
    let postponed = 0;

    for (const ev of monthEvents) {
      if (ev.effectiveStatus === "wykonane") completed++;
      else if (ev.effectiveStatus === "w_trakcie") inProgress++;
      else if (ev.effectiveStatus === "odroczone" || ev.effectiveStatus === "odwolane") postponed++;
      else planned++;
    }

    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, planned, postponed, percentage };
  }, [monthEvents]);

  const now = new Date();
  const isCurrentMonth = selectedMonth === now.getMonth() + 1 && selectedYear === now.getFullYear();
  const showCurrentMonth = () => {
    setSelectedMonth(now.getMonth() + 1);
    setSelectedYear(now.getFullYear());
  };

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleRegisterActionForEvent = (event: OzipzScheduleEvent) => {
    openModal("action", {
      item: {
        title: event.title,
        date: event.eventDate,
        facilityId: event.facilityId || "",
        facilityName: event.location || "",
        programId: event.programId || "",
        topic: event.topic || "",
        scheduleEventId: event.id,
        notes: event.notes ? `Zadanie z planu pracy: ${event.notes}` : `Realizacja zadania: ${event.title}`,
      },
    });
  };

  return (
    <Card className="p-3.5 bg-card border border-border rounded-[3px] shadow-none space-y-2.5">
      {/* Header with Month Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Calendar className="size-3.5 shrink-0 text-primary" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            Plan pracy
          </h3>
        </div>

        <div className="flex items-center flex-wrap gap-1">
          {!isCurrentMonth && (
            <Button variant="ghost" size="sm" onClick={showCurrentMonth} className="h-6 px-2 text-[11px] font-semibold rounded-[2px]">
              Bieżący miesiąc
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handlePrevMonth}
            className="h-6 w-6 p-0 rounded-[2px]"
            title="Poprzedni miesiąc"
            aria-label="Poprzedni miesiąc"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <span aria-live="polite" className="min-w-[116px] text-center text-xs font-bold text-foreground">
            {MONTH_NAMES_PL[selectedMonth - 1]} {selectedYear}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleNextMonth}
            className="h-6 w-6 p-0 rounded-[2px]"
            title="Następny miesiąc"
            aria-label="Następny miesiąc"
          >
            <ChevronRight className="size-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigateTab("harmonogram")}
            className="h-6 text-[11px] text-primary hover:bg-primary/10 font-bold gap-0.5 px-1.5 rounded-[2px]"
          >
            Pełny plan <ChevronRight className="size-3" />
          </Button>
        </div>
      </div>

      {/* Wykonanie planu */}
      {stats.total > 0 && <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
          <span className="text-muted-foreground">
            Wykonanie: <strong className="text-foreground">{stats.completed} z {stats.total} zadań</strong>
          </span>
          <span className="font-mono font-bold tabular-nums text-foreground">{stats.percentage}%</span>
        </div>

        <div
          role="progressbar"
          aria-label="Wykonanie planu miesiąca"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={stats.percentage}
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-success transition-all duration-500" style={{ width: `${stats.percentage}%` }} />
        </div>

        {/* Status badges summary */}
        <div className="flex items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground flex-wrap">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-success inline-block" />
            Zrealizowane: <strong className="text-foreground">{stats.completed}</strong>
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-info inline-block" />
            Do realizacji: <strong className="text-foreground">{stats.planned}</strong>
          </span>
          {stats.inProgress > 0 && (
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-warning inline-block" />
              W toku: <strong className="text-foreground">{stats.inProgress}</strong>
            </span>
          )}
          {stats.postponed > 0 && (
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-destructive inline-block" />
              Odroczone lub odwołane: <strong className="text-foreground">{stats.postponed}</strong>
            </span>
          )}
        </div>
      </div>}

      {/* Task List for Selected Month */}
      <div className="space-y-1.5">
        {monthEvents.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-[3px]">
            Brak zadań w planie na ten miesiąc.
          </div>
        ) : (
          monthEvents.map((ev) => {
            const jrwaInfo = getEventJrwaInfo(ev);

            return (
              <DashboardMonthEventItem
                key={ev.id}
                event={ev}
                jrwaInfo={jrwaInfo}
                onRegisterAction={handleRegisterActionForEvent}
                onShowActions={() =>
                  ev.matchedActions.length === 1 ? onOpenAction(ev.matchedActions[0]) : onNavigateTab("dzialania")
                }
              />
            );
          })
        )}
      </div>
    </Card>
  );
}
