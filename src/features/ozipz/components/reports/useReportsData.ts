import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import { OzipzDbService } from "../../../../db/client";
import type { OzipzAction } from "../../types/ozipz.types";
import { buildReportAnnexRows, buildReportHierarchy } from "../../utils/reportAnnex";
import { buildVacationSummary } from "../../utils/vacationReporting";
import { emptyMetricPlan, type MetricPlanState } from "./components/reportConstants";
import {
  selectYearActions,
  selectReportActions,
  summarizeActions,
  buildMonthlyRows,
  buildStatisticsRows,
  buildMetricSummary,
  selectVacationActions,
  summarizeVacationActions,
} from "../../utils/reportPeriod";
import { useReportExports } from "./useReportExports";

import { useDictionaries } from "../../store/useOzipzDbStore";

const METRIC_PLAN_LOOKBACK_YEARS = 5;
const METRIC_PLAN_AUTOSAVE_MS = 600;

export type MetricPlanSource = { kind: "saved" } | { kind: "inherited"; fromYear: number } | { kind: "empty" } | { kind: "loading" };

interface UseReportsDataParams {
  allActions: OzipzAction[];
  year: number;
  months: number[];
  customInterventionMap?: ReadonlyMap<string, "PROGRAMOWE" | "NIEPROGRAMOWE">;
  customInterventionNames?: ReadonlyMap<string, string>;
}

export function useReportsData({
  allActions,
  year,
  months,
  customInterventionMap,
  customInterventionNames,
}: UseReportsDataParams) {
  const dictStore = useDictionaries();
  const effectiveKindMap = customInterventionMap ?? dictStore.jrwaInterventionKindMap;
  const effectiveNamesMap = customInterventionNames ?? dictStore.jrwaInterventionNamesMap;

  const [planState, setPlanState] = useState<{ year: number; plan: MetricPlanState; source: MetricPlanSource }>(
    { year, plan: emptyMetricPlan, source: { kind: "loading" } }
  );
  const metricPlan = planState.year === year ? planState.plan : emptyMetricPlan;
  const metricPlanSource: MetricPlanSource = planState.year === year ? planState.source : { kind: "loading" };
  /** Plan zmieniony przez użytkownika i czekający na zapis w bazie. */
  const pendingPlan = useRef<{ year: number; plan: MetricPlanState } | null>(null);
  /** Licznik zmian planu wprowadzonych przez użytkownika. */
  const planEdits = useRef(0);
  const [preparedPersonId, setPreparedPersonId] = useState<string>("");


  // Osoby przygotowujące
  const persons = useMemo(() => {
    const educators = new Set<string>();
    for (const a of allActions) {
      if (a.leadEducator && a.leadEducator.trim().length > 0) {
        educators.add(a.leadEducator.trim());
      }
    }
    const list = Array.from(educators).sort();
    return list.map((name) => ({ id: name, name }));
  }, [allActions]);

  // Plan miernika trzymamy w bazie, więc trafia do kopii zapasowej. Rok bez planu
  // podpowiada ostatni zapisany plan z wcześniejszych lat – zapisze się dopiero po zatwierdzeniu lub zmianie.
  useEffect(() => {
    let cancelled = false;
    // Plan wpisany przed zakończeniem wczytywania ma pierwszeństwo – zapisze go autozapis, ekran go nie gubi.
    const editsAtStart = planEdits.current;
    const editedMeanwhile = () => planEdits.current !== editsAtStart;
    (async () => {
      for (let candidate = year; candidate >= year - METRIC_PLAN_LOOKBACK_YEARS; candidate--) {
        const plan = await OzipzDbService.getMetricPlan(candidate);
        if (cancelled || editedMeanwhile()) return;
        if (plan) {
          setPlanState({ year, plan, source: candidate === year ? { kind: "saved" } : { kind: "inherited", fromYear: candidate } });
          return;
        }
      }
      setPlanState({ year, plan: emptyMetricPlan, source: { kind: "empty" } });
    })().catch(() => {
      if (cancelled || editedMeanwhile()) return;
      setPlanState({ year, plan: emptyMetricPlan, source: { kind: "empty" } });
    });
    return () => {
      cancelled = true;
    };
  }, [year]);

  const handlePersistMetricPlan = useCallback(async (updatedPlan?: MetricPlanState, planYear = year): Promise<boolean> => {
    if (!updatedPlan && planState.year !== planYear) return false;
    try {
      await OzipzDbService.saveMetricPlan(planYear, updatedPlan || metricPlan);
      if (planYear === year) setPlanState((current) => current.year === year ? { ...current, source: { kind: "saved" } } : current);
      return true;
    } catch {
      toast.error("Nie udało się zapisać planu miernika");
      return false;
    }
  }, [metricPlan, planState.year, year]);

  const persistRef = useRef(handlePersistMetricPlan);
  persistRef.current = handlePersistMetricPlan;

  /** Zmiana w tabeli planu – zapis w bazie chwilę po ostatnim wpisanym znaku. */
  const setMetricPlan = useCallback((update: MetricPlanState | ((prev: MetricPlanState) => MetricPlanState)) => {
    setPlanState((prev) => {
      const currentPlan = prev.year === year ? prev.plan : emptyMetricPlan;
      const next = typeof update === "function" ? update(currentPlan) : update;
      pendingPlan.current = { year, plan: next };
      planEdits.current += 1;
      return { year, plan: next, source: prev.year === year && prev.source.kind !== "loading" ? prev.source : { kind: "empty" } };
    });
  }, [year]);

  useEffect(() => {
    const pending = pendingPlan.current;
    if (!pending || pending.year !== year) return;
    const timer = setTimeout(() => {
      pendingPlan.current = null;
      void persistRef.current(pending.plan, pending.year);
    }, METRIC_PLAN_AUTOSAVE_MS);
    return () => {
      clearTimeout(timer);
      // Zmiana roku albo zamknięcie ekranu przed upływem opóźnienia nie gubi wpisanych wartości.
      if (pendingPlan.current === pending) {
        pendingPlan.current = null;
        void persistRef.current(pending.plan, pending.year);
      }
    };
  }, [metricPlan, year]);

  // Obliczenia okresu: czyste funkcje z utils/reportPeriod (te same dla ekranu, eksportu i VoiceDock).
  const yearActions = useMemo(() => selectYearActions(allActions, year), [allActions, year]);

  const filteredActions = useMemo(() => selectReportActions(yearActions, months), [yearActions, months]);

  // Podsumowanie roczne i miesięczne
  const summary = useMemo(() => summarizeActions(filteredActions), [filteredActions]);

  const monthlyRows = useMemo(() => buildMonthlyRows(filteredActions, months), [filteredActions, months]);

  const maxMonthlyActions = useMemo(() => {
    let max = 1;
    for (const row of monthlyRows) {
      if (row.actions > max) max = row.actions;
    }
    return max;
  }, [monthlyRows]);

  // Statystyki programowe
  const statisticsRows = useMemo(
    () => buildStatisticsRows(filteredActions, months, effectiveKindMap),
    [filteredActions, months, effectiveKindMap]
  );

  // Miernik – te same reguły co w pliku załącznika (jedna funkcja agregująca).
  const metricSummary = useMemo(
    () => buildMetricSummary(filteredActions, metricPlan, effectiveKindMap, effectiveNamesMap),
    [filteredActions, metricPlan, effectiveKindMap, effectiveNamesMap]
  );

  // Annex Data
  const annexRows = useMemo(() => {
    return buildReportAnnexRows(filteredActions, effectiveKindMap, effectiveNamesMap);
  }, [filteredActions, effectiveKindMap, effectiveNamesMap]);

  const reportHierarchy = useMemo(() => {
    return buildReportHierarchy(annexRows);
  }, [annexRows]);

  const vacationFilteredActions = useMemo(() => selectVacationActions(filteredActions), [filteredActions]);

  const vacationActionSummary = useMemo(() => summarizeVacationActions(vacationFilteredActions), [vacationFilteredActions]);

  const vacationSummary = useMemo(() => {
    return buildVacationSummary(vacationFilteredActions);
  }, [vacationFilteredActions]);

  const {
    exportError,
    exportSuccess,
    exportPending,
    handleExportXlsx,
    handleExportAnnex,
  } = useReportExports({
    filteredActions,
    annexRows,
    year,
    months,
    preparedPersonId,
    defaultPersonName: persons[0]?.name ?? "",
  });


  return {
    metricPlan,
    metricPlanSource,
    setMetricPlan,
    handlePersistMetricPlan,
    exportError,
    exportSuccess,
    exportPending,
    preparedPersonId,
    setPreparedPersonId,
    persons,
    yearActions,
    filteredActions,
    summary,
    monthlyRows,
    maxMonthlyActions,
    statisticsRows,
    metricSummary,
    annexRows,
    reportHierarchy,
    vacationFilteredActions,
    vacationActionSummary,
    vacationSummary,
    handleExportXlsx,
    handleExportAnnex,
  };
}
