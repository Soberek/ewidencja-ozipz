import { useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import type {
  OzipzAction,
  OzipzProgram,
  OzipzSchoolParticipation,
  OzipzScheduleEvent,
  HealthPromotionTab,
} from "../types/ozipz.types";
import { useOzipzDbStore } from "../store/useOzipzDbStore";
import { useModalStore } from "../store/useModalStore";
import { calculateTotalRecipients } from "../utils/ozipzCalculations";
import { DashboardKpiBanner } from "./dashboard/DashboardKpiBanner";
import { DashboardQuickActions } from "./dashboard/DashboardQuickActions";
import { DashboardRecentActionsCard } from "./dashboard/DashboardRecentActionsCard";
import { DashboardActivityTypeCard } from "./dashboard/DashboardActivityTypeCard";
import { DashboardCurrentMonthPlanCard } from "./dashboard/DashboardCurrentMonthPlanCard";
import { DashboardDeadlinesCard } from "./dashboard/DashboardDeadlinesCard";
import { collectDeadlines } from "../utils/deadlineUtils";
import { isActionCountedInReports } from "../utils/calculators/actionMetrics";
import { enrichScheduleEvents, getEventYear } from "../utils/scheduleExecutionUtils";
import { compareDatesDesc, safeParseDate } from "../utils/dateUtils";
import { EMPTY_LIST } from "@/lib/utils";

export interface DashboardSectionProps {
  actions?: OzipzAction[];
  programs?: OzipzProgram[];
  participations?: OzipzSchoolParticipation[];
  scheduleEvents?: OzipzScheduleEvent[];
  onNavigateTab?: (tab: HealthPromotionTab) => void;
  onOpenAddAction?: () => void;
  onOpenAddParticipation?: () => void;
  onOpenAddDistribution?: () => void;
}

export function currentYearExecutedActions(actions: OzipzAction[], year: number): OzipzAction[] {
  return actions.filter((action) => {
    const date = safeParseDate(action.date);
    return date?.getFullYear() === year && isActionCountedInReports(action);
  });
}

export function DashboardSection(props: DashboardSectionProps) {
  const store = useOzipzDbStore();
  const openModal = useModalStore((s) => s.openModal);
  const navigate = useNavigate();

  const actions = props.actions ?? store.actions ?? EMPTY_LIST;
  const programs = props.programs ?? store.programs ?? EMPTY_LIST;
  const participations = props.participations ?? store.participations ?? EMPTY_LIST;
  const scheduleEvents = props.scheduleEvents ?? store.scheduleEvents ?? EMPTY_LIST;
  const { onNavigateTab: navigateTabProp } = props;

  const handleNavigateTab = useCallback(
    (tab: HealthPromotionTab) => {
      if (navigateTabProp) {
        navigateTabProp(tab);
        return;
      }
      const routeMap: Record<string, string> = {
        pulpit: "/",
        dzialania: "/dzialania",
        harmonogram: "/harmonogram",
        programy: "/programy",
        "szkoly-w-programie": "/szkoly-w-programie",
        materialy: "/materialy",
        rozdzielniki: "/rozdzielniki",
        narzedzia: "/narzedzia",
        sprawozdania: "/sprawozdania",
        lokalizacje: "/lokalizacje",
        kontakty: "/kontakty",
        znaki: "/znaki",
        slowniki: "/slowniki",
        "slownik-dzialania": "/slowniki?kategoria=activityType",
        "opisy-zadan": "/opisy-zadan",
        pisma: "/pisma",
        skany: "/skany",
        publikacje: "/publikacje",
        osoby: "/osoby",
        rejestry: "/rejestry",
        ustawienia: "/ustawienia",
      };
      navigate(routeMap[tab] || `/${tab}`);
    },
    [navigateTabProp, navigate]
  );

  const onOpenAddAction = props.onOpenAddAction ?? (() => openModal("action"));
  const onOpenAddParticipation = props.onOpenAddParticipation ?? (() => openModal("participation"));
  const onOpenAddDistribution = props.onOpenAddDistribution ?? (() => openModal("distribution"));
  const onNavigateTab = handleNavigateTab;
  const openAction = (action: OzipzAction) => navigate(`/dzialania/${action.id}/edytuj`);
  // Wszystkie liczby na pulpicie dotyczą tego samego, bieżącego roku; wcześniejsze lata są w sprawozdaniach.
  const currentYear = new Date().getFullYear();
  const currentYearActions = useMemo(() => currentYearExecutedActions(actions, currentYear), [actions, currentYear]);
  // To samo wyliczenie wykonania co w Harmonogramie i terminach, żeby liczby się zgadzały.
  const enrichedEvents = useMemo(() => enrichScheduleEvents(scheduleEvents, actions, programs), [scheduleEvents, actions, programs]);
  const currentYearEvents = useMemo(() => enrichedEvents.filter((event) => getEventYear(event) === currentYear), [enrichedEvents, currentYear]);
  const recipients = useMemo(() => calculateTotalRecipients(currentYearActions), [currentYearActions]);
  const letters = store.letters;
  const closedMonths = store.closedMonths;
  const deadlines = useMemo(
    () => collectDeadlines({ letters: letters ?? [], scheduleEvents, actions, programs, closedMonths: closedMonths ?? [] }),
    [letters, scheduleEvents, actions, programs, closedMonths]
  );

  const recentActions = useMemo(() => {
    return [...actions]
      .sort((a, b) => compareDatesDesc(a.date, b.date))
      .slice(0, 8);
  }, [actions]);

  const typeStats = useMemo(() => {
    const map: Record<string, { count: number; participants: number }> = {};
    for (const a of currentYearActions) {
      const t = a.actionType || "Inne";
      if (!map[t]) map[t] = { count: 0, participants: 0 };
      map[t].count += Number(a.numberOfActions) || 1;
      map[t].participants += Number(a.participantsCount) || 0;
    }
    return Object.entries(map)
      .map(([type, stats]) => ({
        type,
        count: stats.count,
        participants: stats.participants,
      }))
      .sort((a, b) => b.count - a.count);
  }, [currentYearActions]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-3 select-none">
        <DashboardQuickActions
          onOpenAddAction={onOpenAddAction}
          onOpenAddParticipation={onOpenAddParticipation}
          onOpenAddDistribution={onOpenAddDistribution}
        />

        <DashboardKpiBanner
          actions={currentYearActions}
          programs={programs}
          participations={participations}
          scheduleEvents={currentYearEvents}
          recipients={recipients}
          onNavigateTab={onNavigateTab}
        />

        {/* Szeroki ekran: dwie niezależne kolumny. Węższy: jedna, z terminami na początku. */}
        <div className="flex flex-col gap-3 xl:grid xl:grid-cols-3 xl:items-start">
          <div className="contents xl:col-span-2 xl:flex xl:min-w-0 xl:flex-col xl:gap-3">
            <div className="order-2 min-w-0 xl:order-none">
              <DashboardCurrentMonthPlanCard
                events={enrichedEvents}
                onNavigateTab={onNavigateTab}
                onOpenAction={openAction}
              />
            </div>
            <div className="order-3 min-w-0 xl:order-none">
              <DashboardRecentActionsCard
                actionsCount={actions.length}
                recentActions={recentActions}
                onNavigateTab={onNavigateTab}
                onOpenAction={openAction}
                onOpenAddAction={onOpenAddAction}
              />
            </div>
          </div>
          <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-3">
            <div className="order-1 min-w-0 xl:order-none">
              <DashboardDeadlinesCard deadlines={deadlines} />
            </div>
            <div className="order-4 min-w-0 xl:order-none">
              <DashboardActivityTypeCard typeStats={typeStats} />
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
