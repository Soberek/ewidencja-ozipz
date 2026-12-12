/**
 * Sprawozdania na zawołanie – liczone WYŁĄCZNIE funkcjami aplikacji (te same co zakładki Sprawozdania).
 */
import type { IOzipzDatabaseService } from "../../src/db/types";
import type { OzipzAction } from "../../src/features/ozipz/types/ozipz.types";
import {
  selectYearActions,
  selectReportActions,
  summarizeActions,
  buildMonthlyRows,
  buildStatisticsRows,
  buildMetricSummary,
  selectVacationActions,
  summarizeVacationActions,
  buildVacationSummary,
} from "../../src/features/ozipz/utils/reportPeriod";
import { buildReportAnnexRows } from "../../src/features/ozipz/utils/annex/annexAggregation";
import {
  buildJrwaInterventionKindMap,
  buildJrwaInterventionNamesMap,
} from "../../src/features/ozipz/utils/calculators/jrwaClassification";
import { emptyMetricPlan, monthFullLabels, type MetricPlanState } from "../../src/features/ozipz/components/reports/components/reportConstants";
import { calculateMonthlyComplianceMatrix } from "../../src/features/ozipz/utils/monthlyTargetsCompliance";
import { monthlyTargetsArrayToYearlyMap } from "../../src/features/ozipz/utils/monthlyTargetsUtils";
import { calculateGisReports, buildJrwaGisCategoryMap, GIS_REPORT_CATEGORIES } from "../../src/features/ozipz/utils/gis";
import {
  listActionBreakdownOptions,
  matchesActionBreakdown,
  buildActionBreakdown,
  formatActionBreakdownText,
  actionBreakdownPeriodLabel,
} from "../../src/features/ozipz/utils/actionBreakdown";
import { buildCampaignFormReport, formatCampaignFormText } from "../../src/features/ozipz/utils/campaignFormReport";
import { CliError } from "./database";

/** Tyle lat wstecz szukamy planu miernika (jak useReportsData). */
const METRIC_PLAN_LOOKBACK_YEARS = 5;

export interface Period {
  year: number;
  months: number[];
}

export function periodLabel({ year, months }: Period): string {
  if (months.length === 12) return `rok ${year}`;
  if (months.length === 1) return `${monthFullLabels[months[0] - 1]} ${year}`;
  return `${monthFullLabels[months[0] - 1]}–${monthFullLabels[months[months.length - 1] - 1]} ${year}`;
}

interface Context {
  actions: OzipzAction[];
  yearActions: OzipzAction[];
  reportActions: OzipzAction[];
  kindMap: ReturnType<typeof buildJrwaInterventionKindMap>;
  namesMap: ReturnType<typeof buildJrwaInterventionNamesMap>;
  dictionaryItems: Awaited<ReturnType<IOzipzDatabaseService["getDictionaryItems"]>>;
}

async function load(service: IOzipzDatabaseService, period: Period): Promise<Context> {
  const [actions, dictionaryItems] = await Promise.all([service.getActions(), service.getDictionaryItems()]);
  const yearActions = selectYearActions(actions, period.year);
  return {
    actions,
    yearActions,
    reportActions: selectReportActions(yearActions, period.months),
    kindMap: buildJrwaInterventionKindMap(dictionaryItems),
    namesMap: buildJrwaInterventionNamesMap(dictionaryItems),
    dictionaryItems,
  };
}

const n = (v: number) => v.toLocaleString("pl-PL");
const pct = (v: number | null) => (v === null ? "brak planu" : `${v.toFixed(1).replace(".", ",")}%`);

export async function reportSummary(service: IOzipzDatabaseService, period: Period) {
  const ctx = await load(service, period);
  const summary = summarizeActions(ctx.reportActions);
  const monthly = buildMonthlyRows(ctx.reportActions, period.months);
  const stats = buildStatisticsRows(ctx.reportActions, period.months, ctx.kindMap);
  const byType = new Map<string, { dz: number; odb: number }>();
  for (const a of ctx.reportActions) {
    const t = byType.get(a.actionType) ?? { dz: 0, odb: 0 };
    t.dz += Number(a.numberOfActions) || 1;
    t.odb += Number(a.participantsCount) || 0;
    byType.set(a.actionType, t);
  }
  const lines = [
    `PODSUMOWANIE – ${periodLabel(period)}`,
    `Wpisy: ${n(summary.tasks)} · działania (DZ): ${n(summary.actions)} · odbiorcy (ODB): ${n(summary.recipients)} · materiały: ${n(summary.materials)}`,
    "",
    "Miesiąc | wpisy | DZ | ODB | DZ programowe | DZ nieprogramowe",
    ...monthly.map((m, i) => `${m.label} | ${m.tasks} | ${m.actions} | ${m.recipients} | ${stats[i].programActions} | ${stats[i].otherActions}`),
    "",
    "Formy działań (DZ / ODB):",
    ...[...byType.entries()].sort((a, b) => b[1].dz - a[1].dz).map(([t, v]) => `- ${t}: ${v.dz} / ${v.odb}`),
  ];
  return { text: lines.join("\n"), data: { period, summary, monthly, statistics: stats } };
}

async function loadMetricPlan(service: IOzipzDatabaseService, year: number) {
  for (let y = year; y >= year - METRIC_PLAN_LOOKBACK_YEARS; y--) {
    const plan = await service.getMetricPlan(y);
    if (plan) return { plan, fromYear: y };
  }
  return { plan: emptyMetricPlan as MetricPlanState, fromYear: null as number | null };
}

export async function reportMetric(service: IOzipzDatabaseService, period: Period) {
  const ctx = await load(service, period);
  const { plan, fromYear } = await loadMetricPlan(service, period.year);
  const m = buildMetricSummary(ctx.reportActions, plan, ctx.kindMap, ctx.namesMap);
  const annex = buildReportAnnexRows(ctx.reportActions, ctx.kindMap, ctx.namesMap);
  const planNote = fromYear === null ? "brak zapisanego planu" : fromYear === period.year ? "plan z tego roku" : `plan przejęty z ${fromYear}`;
  const lines = [
    `MIERNIK – ${periodLabel(period)} (${planNote})`,
    `Razem: ${n(m.totalActions)} działań (${pct(m.totalActionsPercent)} planu), ${n(m.totalPeople)} uczestników (${pct(m.totalPeoplePercent)})`,
    `Programowe: ${n(m.programoweActions)} działań (${pct(m.programActionsPercent)}), ${n(m.programowePeople)} uczestników (${pct(m.programPeoplePercent)})`,
    `Nieprogramowe: ${n(m.otherActions)} działań, ${n(m.otherPeople)} uczestników`,
    "",
    "Załącznik (interwencje):",
    ...annex.map((r) => `- ${JSON.stringify(r)}`),
  ];
  return { text: lines.join("\n"), data: { period, plan, planFromYear: fromYear, metric: m, annex } };
}

type Cmp = { reported: Record<string, number>; recorded: Record<string, number>; diff: Record<string, number> };
const CMP_FIELDS: Array<[string, string]> = [
  ["programActions", "DZ programowe"],
  ["programRecipients", "ODB programowe"],
  ["otherActions", "DZ nieprogramowe"],
  ["otherRecipients", "ODB nieprogramowe"],
];
const signed = (v: number) => (v > 0 ? `+${n(v)}` : n(v));
function cmpLines(c: Cmp): string[] {
  return CMP_FIELDS.map(([k, label]) => `  ${label}: sprawozdane ${n(c.reported[k])} · w rejestrze ${n(c.recorded[k])} · różnica ${signed(c.diff[k])}`);
}
const STATUS_PL: Record<string, string> = {
  zgodne: "zgodne", rozbieznosc: "ROZBIEŻNOŚĆ", brak_sprawozdania: "brak wpisanego sprawozdania",
};

export async function reportPlan(service: IOzipzDatabaseService, period: Period) {
  const ctx = await load(service, period);
  const targets = monthlyTargetsArrayToYearlyMap(await service.getMonthlyTargets(period.year));
  // Jak zakładka „Realizacja planu”: cały rok (narastająco), pokazujemy wybrane miesiące.
  const { rows, summary } = calculateMonthlyComplianceMatrix({
    actions: ctx.yearActions,
    targets,
    year: period.year,
    customKindMap: ctx.kindMap,
  });
  const chosen = rows.filter((r) => period.months.includes(r.month));
  const lines = [`REALIZACJA PLANU (sprawozdania miesięczne vs rejestr) – ${periodLabel(period)}`];
  for (const r of chosen) {
    const status = (r.monthly as unknown as { status?: string }).status ?? (r.hasReport ? "" : "brak_sprawozdania");
    lines.push("", `${r.monthLabel}: ${STATUS_PL[status] ?? status}`, ...cmpLines(r.monthly as unknown as Cmp));
  }
  lines.push(
    "",
    `Narastająco do ostatniego sprawozdania (${summary.lastReportedMonth ? monthFullLabels[summary.lastReportedMonth - 1] : "brak"}): ` +
      `${summary.matchingMonthsCount} z ${summary.reportedMonthsCount} miesięcy zgodnych`,
    ...cmpLines(summary.cumulative as unknown as Cmp),
  );
  return { text: lines.join("\n"), data: { period, rows: chosen, summary } };
}

const GIS_FIELDS: Array<[keyof import("../../src/features/ozipz/utils/gis").GisReportData, string]> = [
  ["liczbaDzialan", "Działania (pomocniczo)"],
  ["liczbaOdbiorcow", "10. Liczba odbiorców"],
  ["liczbaPodmiotow", "11. Liczba podmiotów"],
  ["liczbaWizytacji", "12. Wizytacje"],
  ["liczbaSzkolen", "13. Szkolenia"],
  ["liczbaOdbiorcowSzkolen", "    odbiorcy szkoleń"],
  ["liczbaKonkursow", "14. Konkursy"],
  ["liczbaUczestnikowKonkursow", "    uczestnicy konkursów"],
  ["liczbaPrelekcji", "15. Prelekcje"],
  ["liczbaOdbiorcowPrelekcji", "    odbiorcy prelekcji"],
  ["liczbaEventow", "16. Eventy"],
  ["liczbaPostowSocialMedia", "17. Posty w mediach społecznościowych"],
  ["liczbaObserwatorowSocialMedia", "18. Obserwujący"],
  ["liczbaPublikacjiStrona", "19. Publikacje na stronie"],
  ["liczbaMiejscDystrybucjiMateria", "20. Miejsca dystrybucji materiałów"],
];
const REASON_PL: Record<string, string> = {
  "brak-symbolu": "brak symbolu JRWA", "brak-kategorii": "symbol bez kategorii GIS", "poza-sprawozdaniem": "poza sprawozdaniem",
};

export async function reportGis(service: IOzipzDatabaseService, period: Period) {
  const ctx = await load(service, period);
  const facilities = await service.getFacilities();
  const result = calculateGisReports(ctx.reportActions, {
    gisCategoryMap: buildJrwaGisCategoryMap(ctx.dictionaryItems),
    kindMap: ctx.kindMap,
    facilities,
  });
  const st = result.stats;
  const lines = [
    `SPRAWOZDANIE GIS (art. 6) – ${periodLabel(period)}`,
    `Ujęte: ${st.categorizedActions} z ${st.totalActions} wpisów (${st.categorizedPercentage.toFixed(1).replace(".", ",")}%), ` +
      `${n(st.categorizedRecipients)} z ${n(st.totalRecipients)} odbiorców. Pkt 7–9 formularza uzupełnia się ręcznie.`,
  ];
  for (const cat of GIS_REPORT_CATEGORIES) {
    for (const kind of ["programowe", "nieprogramowe"] as const) {
      const d = result.reports[cat.id][kind];
      if (!d || (d.liczbaDzialan === 0 && d.liczbaOdbiorcow === 0)) continue;
      lines.push("", `■ ${cat.label} – ${kind}`);
      if (d.interwencje.length) lines.push(`  Interwencje: ${d.interwencje.join("; ")}`);
      if (d.grupyOdbiorcow.length) lines.push(`  Grupy odbiorców: ${d.grupyOdbiorcow.join(", ")}`);
      for (const [k, label] of GIS_FIELDS) if (Number(d[k])) lines.push(`  ${label}: ${n(Number(d[k]))}`);
      if (d.zidentyfikowanePodmioty.length) lines.push(`  Podmioty: ${d.zidentyfikowanePodmioty.join("; ")}`);
    }
  }
  if (st.unclassified.length) {
    lines.push("", "Nieujęte w sprawozdaniu (do sprawdzenia):");
    for (const u of st.unclassified) lines.push(`- ${u.action.date} ${u.action.title} – ${REASON_PL[u.reason] ?? u.reason}`);
  }
  return { text: lines.join("\n"), data: { period, ...result } };
}

function normalize(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, " ").trim();
}

/** Sprawozdanie z akcji/kampanii albo zadania z planu pracy (jak zakładka „Rozpiska” + formularz kampanii). */
export async function reportCampaign(service: IOzipzDatabaseService, period: Period, query?: string) {
  const ctx = await load(service, period);
  const options = listActionBreakdownOptions(ctx.yearActions, period.months);
  if (!query) {
    const lines = [
      `AKCJE I ZADANIA Z WPISAMI – ${periodLabel(period)}`,
      ...options
        .filter((o) => o.periodEntries > 0)
        .sort((a, b) => b.periodEntries - a.periodEntries)
        .map((o) => `- [${o.kind === "program" ? "zadanie z planu" : "akcja"}] ${o.label} (${o.periodEntries} wpisów)`),
    ];
    return { text: lines.join("\n"), data: { period, options } };
  }
  const q = normalize(query);
  const hits = options.filter((o) => normalize(o.label).includes(q) || q.split(" ").every((w) => normalize(o.label).includes(w)));
  if (hits.length === 0) throw new CliError(`Nie znalazłem akcji „${query}”. Użyj: raport akcja (bez nazwy), żeby zobaczyć listę.`);
  const option = hits.sort((a, b) => b.periodEntries - a.periodEntries)[0];
  const [distributions, materials] = await Promise.all([service.getDistributions(), service.getMaterials()]);
  const scoped = ctx.reportActions.filter((a) => matchesActionBreakdown(a, option.value));
  const breakdown = buildActionBreakdown(scoped, period.months, { distributions, materials });
  const sections = buildCampaignFormReport(breakdown);
  const heading = `Sprawozdanie z kampanii: ${option.label} (${actionBreakdownPeriodLabel(period.year, period.months)})`;
  const text = [
    formatActionBreakdownText(breakdown, { label: option.label, year: period.year, months: period.months }),
    sections.length ? "\n" + formatCampaignFormText(sections, heading) : "",
    hits.length > 1 ? `\n(Inne pasujące: ${hits.slice(1, 5).map((h) => h.label).join("; ")})` : "",
  ].join("\n");
  return { text, data: { period, option, breakdown, sections } };
}

/** Akcja „Bezpieczne wakacje” (zakładka Wakacje). */
export async function reportVacation(service: IOzipzDatabaseService, period: Period) {
  const ctx = await load(service, period);
  const vacation = selectVacationActions(ctx.reportActions);
  const totals = summarizeVacationActions(vacation);
  const summary = buildVacationSummary(vacation);
  const text = [
    `BEZPIECZNE WAKACJE – ${periodLabel(period)}`,
    `Wpisy: ${totals.tasks} · działania: ${totals.actions} · odbiorcy: ${n(totals.recipients)} · materiały: ${totals.materials}`,
    `Odbiorcy: dorośli ${n(summary.recipientsSplit.adults)}, dzieci z wiekiem ${n(summary.recipientsSplit.childrenWithAge)}, ` +
      `dzieci bez wieku ${n(summary.recipientsSplit.childrenWithoutAge)}`,
    ...([
      ["Formy działań", summary.byActivity],
      ["Grupy odbiorców", summary.byGroup],
      ["Wiek", summary.byAge],
      ["Tematyka", summary.byCategory],
      ["Materiały", summary.byMaterial],
    ] as const).flatMap(([title, rows]) =>
      rows.length ? ["", `${title}:`, ...rows.slice(0, 10).map((r) => `- ${r.label}: ${n(r.value)}`)] : []
    ),
  ].join("\n");
  return { text, data: { period, totals, summary } };
}
