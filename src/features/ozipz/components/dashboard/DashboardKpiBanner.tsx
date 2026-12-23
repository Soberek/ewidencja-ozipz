import { Card } from "@/components/ui/card";
import { Calendar, FileCheck, GraduationCap, Users, type LucideIcon } from "lucide-react";
import type { HealthPromotionTab, OzipzAction, OzipzProgram, OzipzSchoolParticipation } from "../../types/ozipz.types";
import type { EnrichedScheduleEvent } from "../../utils/scheduleExecutionUtils";

interface DashboardKpiBannerProps {
  actions: OzipzAction[];
  programs: OzipzProgram[];
  participations: OzipzSchoolParticipation[];
  scheduleEvents: EnrichedScheduleEvent[];
  recipients: { total: number; materialsCount: number };
  onNavigateTab: (tab: HealthPromotionTab) => void;
}

interface Kpi {
  title: string;
  value: number;
  caption: string;
  details: [label: string, value: string][];
  icon: LucideIcon;
  tab: HealthPromotionTab;
  actionLabel: string;
}

// „always”: polski format domyślnie nie rozdziela liczb czterocyfrowych (9773 obok 12 345).
const formatCount = (value: number) => value.toLocaleString("pl-PL", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);

export function DashboardKpiBanner({ actions, programs, participations, scheduleEvents, recipients, onNavigateTab }: DashboardKpiBannerProps) {
  const currentYear = new Date().getFullYear();
  const facilitiesCount = new Set(actions.map((a) => (a.facilityName || a.facilityId || "").trim()).filter(Boolean)).size;
  const activePrograms = programs.filter((p) => p.status === "aktywny" || p.status === "active" || !p.status).length;
  const openEvents = scheduleEvents.filter((ev) => ev.effectiveStatus === "zaplanowane" || ev.effectiveStatus === "w_trakcie").length;
  const doneEvents = scheduleEvents.filter((ev) => ev.effectiveStatus === "wykonane").length;

  const kpis: Kpi[] = [
    {
      title: "Działania",
      value: actions.length,
      caption: `Zrealizowane w ${currentYear} r.`,
      details: [["Placówki", formatCount(facilitiesCount)]],
      icon: FileCheck,
      tab: "dzialania",
      actionLabel: "Przejdź do rejestru działań",
    },
    {
      title: "Odbiorcy",
      value: recipients.total,
      caption: `Uczestnicy działań w ${currentYear} r.`,
      details: [["Wydane materiały", `${formatCount(recipients.materialsCount)} szt.`]],
      icon: Users,
      tab: "sprawozdania",
      actionLabel: "Przejdź do sprawozdań",
    },
    {
      title: "Otwarte zadania",
      value: openEvents,
      caption: `Do wykonania z planu na ${currentYear} r.`,
      details: [["Wykonane", `${formatCount(doneEvents)} z ${formatCount(scheduleEvents.length)}`]],
      icon: Calendar,
      tab: "harmonogram",
      actionLabel: "Przejdź do harmonogramu",
    },
    {
      title: "Udział w programach",
      value: participations.length,
      caption: "Zgłoszenia placówek",
      details: [
        ["Programy", formatCount(activePrograms)],
        ["Sprawozdania", formatCount(participations.filter((p) => p.hasFinalReport).length)],
      ],
      icon: GraduationCap,
      tab: "szkoly-w-programie",
      actionLabel: "Przejdź do udziału szkół w programach",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map(({ title, value, caption, details, icon: Icon, tab, actionLabel }) => (
        <Card key={tab} className="relative min-w-0 p-3.5 transition-colors hover:border-foreground/30 hover:bg-muted/30">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted-foreground">{title}</p>
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">{formatCount(value)}</p>
          <p className="text-[11px] text-muted-foreground">{caption}</p>
          <div className="mt-2 flex flex-wrap justify-between gap-x-3 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
            {details.map(([label, detail]) => (
              <span key={label}>
                {label}: <strong className="tabular-nums text-foreground">{detail}</strong>
              </span>
            ))}
          </div>
          <button
            type="button"
            aria-label={actionLabel}
            onClick={() => onNavigateTab(tab)}
            className="absolute inset-0 cursor-pointer rounded-[3px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
        </Card>
      ))}
    </div>
  );
}
