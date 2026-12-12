/**
 * Czyste obliczenia zakładek Sprawozdania (podsumowanie okresu, rozbicie miesięczne,
 * statystyki programowe, miernik, akcja „Bezpieczne wakacje”).
 *
 * Wydzielone z useReportsData, żeby te same liczby dawały: ekran aplikacji, eksporty
 * oraz narzędzia bez interfejsu (scripts/voicedock – asystent głosowy VoiceDock).
 */
import type { OzipzAction } from "../types/ozipz.types";
import { isProgramAction } from "./ozipzCalculations";
import { aggregateActionsToProgramsData } from "./annex/annexAggregation";
import { buildVacationSummary, isVacationAction } from "./vacationReporting";
import {
  monthLabels,
  recipientCount,
  materialCount,
  type MetricPlanState,
} from "../components/reports/components/reportConstants";
import { safeParseDate } from "./dateUtils";
import { isActionCountedInReports } from "./calculators/actionMetrics";

export type InterventionKindMap = ReadonlyMap<string, "PROGRAMOWE" | "NIEPROGRAMOWE">;
export type InterventionNamesMap = ReadonlyMap<string, string>;

export function getActionYearMonth(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr) return null;
  const parsed = safeParseDate(dateStr);
  if (!parsed) return null;
  return { year: parsed.getFullYear(), month: parsed.getMonth() + 1 };
}

/** Działania z danego roku (wszystkie, także nieliczone). */
export function selectYearActions(allActions: readonly OzipzAction[], year: number): OzipzAction[] {
  return allActions.filter((a) => {
    const ym = getActionYearMonth(a.date);
    return ym !== null && ym.year === year;
  });
}

/** Działania liczone w sprawozdaniu za wybrane miesiące roku. */
export function selectReportActions(yearActions: readonly OzipzAction[], months: readonly number[]): OzipzAction[] {
  return yearActions.filter((a) => {
    const ym = getActionYearMonth(a.date);
    return isActionCountedInReports(a) && ym !== null && months.includes(ym.month);
  });
}

export interface PeriodSummary {
  tasks: number;
  actions: number;
  recipients: number;
  materials: number;
}

export function summarizeActions(actions: readonly OzipzAction[]): PeriodSummary {
  return {
    tasks: actions.length,
    actions: actions.reduce((sum, a) => sum + (Number(a.numberOfActions) || 1), 0),
    recipients: actions.reduce((sum, a) => sum + recipientCount(a), 0),
    materials: actions.reduce((sum, a) => sum + materialCount(a), 0),
  };
}

export interface MonthlyRow extends PeriodSummary {
  month: number;
  label: string;
}

export function buildMonthlyRows(actions: readonly OzipzAction[], months: readonly number[]): MonthlyRow[] {
  const map = new Map<number, PeriodSummary>();
  for (let m = 1; m <= 12; m++) map.set(m, { tasks: 0, actions: 0, recipients: 0, materials: 0 });
  for (const a of actions) {
    const ym = getActionYearMonth(a.date);
    if (!ym) continue;
    const current = map.get(ym.month);
    if (current) {
      current.tasks += 1;
      current.actions += Number(a.numberOfActions) || 1;
      current.recipients += recipientCount(a);
      current.materials += materialCount(a);
    }
  }
  return months.map((m) => ({
    month: m,
    label: monthLabels[m - 1],
    ...(map.get(m) || { tasks: 0, actions: 0, recipients: 0, materials: 0 }),
  }));
}

export interface StatisticsRow {
  month: number;
  label: string;
  programActions: number;
  otherActions: number;
  totalActions: number;
  programRecipients: number;
  otherRecipients: number;
  totalRecipients: number;
}

export function buildStatisticsRows(
  actions: readonly OzipzAction[],
  months: readonly number[],
  kindMap?: InterventionKindMap
): StatisticsRow[] {
  const map = new Map<number, { programActions: number; otherActions: number; programRecipients: number; otherRecipients: number }>();
  for (let m = 1; m <= 12; m++) {
    map.set(m, { programActions: 0, otherActions: 0, programRecipients: 0, otherRecipients: 0 });
  }
  for (const a of actions) {
    const ym = getActionYearMonth(a.date);
    if (!ym) continue;
    const current = map.get(ym.month);
    if (current) {
      const actCount = Number(a.numberOfActions) || 1;
      const rec = recipientCount(a);
      if (isProgramAction(a, kindMap)) {
        current.programActions += actCount;
        current.programRecipients += rec;
      } else {
        current.otherActions += actCount;
        current.otherRecipients += rec;
      }
    }
  }
  return months.map((m) => {
    const d = map.get(m) || { programActions: 0, otherActions: 0, programRecipients: 0, otherRecipients: 0 };
    return {
      month: m,
      label: monthLabels[m - 1],
      programActions: d.programActions,
      otherActions: d.otherActions,
      totalActions: d.programActions + d.otherActions,
      programRecipients: d.programRecipients,
      otherRecipients: d.otherRecipients,
      totalRecipients: d.programRecipients + d.otherRecipients,
    };
  });
}

export interface MetricSummary {
  totalActions: number;
  totalPeople: number;
  programoweActions: number;
  programowePeople: number;
  otherActions: number;
  otherPeople: number;
  totalActionsPercent: number | null;
  totalPeoplePercent: number | null;
  programActionsPercent: number | null;
  programPeoplePercent: number | null;
}

/** Miernik – te same reguły co w pliku załącznika (jedna funkcja agregująca). */
export function buildMetricSummary(
  actions: readonly OzipzAction[],
  metricPlan: MetricPlanState,
  kindMap?: InterventionKindMap,
  namesMap?: InterventionNamesMap
): MetricSummary {
  const { aggregated, allActions: totalActions, allPeople: totalPeople } =
    aggregateActionsToProgramsData(actions as OzipzAction[], undefined, kindMap, namesMap);
  let programoweActions = 0;
  let programowePeople = 0;
  for (const programs of Object.values(aggregated.PROGRAMOWE ?? {})) {
    for (const { actionNumber, people } of Object.values(programs)) {
      programoweActions += actionNumber;
      programowePeople += people;
    }
  }
  const calcPct = (actual: number, planVal: number | null) => {
    if (planVal === null || planVal <= 0 || !Number.isFinite(planVal)) return null;
    return (actual / planVal) * 100;
  };
  return {
    totalActions,
    totalPeople,
    programoweActions,
    programowePeople,
    otherActions: Math.max(0, totalActions - programoweActions),
    otherPeople: Math.max(0, totalPeople - programowePeople),
    totalActionsPercent: calcPct(totalActions, metricPlan.razemDzialania),
    totalPeoplePercent: calcPct(totalPeople, metricPlan.razemUczestnicy),
    programActionsPercent: calcPct(programoweActions, metricPlan.programyDzialania),
    programPeoplePercent: calcPct(programowePeople, metricPlan.programyUczestnicy),
  };
}

export function selectVacationActions(actions: readonly OzipzAction[]): OzipzAction[] {
  return actions.filter(isVacationAction);
}

/** Akcja „Bezpieczne wakacje”: liczby jak w zakładce (odbiorcy wprost z participantsCount). */
export function summarizeVacationActions(actions: readonly OzipzAction[]): PeriodSummary {
  let count = 0;
  let recipients = 0;
  let materials = 0;
  for (const a of actions) {
    count += Number(a.numberOfActions) || 1;
    recipients += Number(a.participantsCount) || 0;
    materials += Number(a.materialsDistributedCount) || 0;
  }
  return { tasks: actions.length, actions: count, recipients, materials };
}

export { buildVacationSummary };
