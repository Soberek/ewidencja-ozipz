import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import type { OzipzDictionaryItem } from "../../types/ozipz.types";
import { useOzipzDbStore } from "../../store/useOzipzDbStore";
import {
  buildDictionaryUsageIndex,
  findValuesOutsideDictionary,
  type DictionaryUsageData,
  type DictionaryUsageIndex,
  type ValueOutsideDictionary,
} from "../../utils/dictionaryUsage";

const EMPTY_INDEX: DictionaryUsageIndex = new Map();

function useDictionaryUsageData(): DictionaryUsageData {
  return useOzipzDbStore(
    useShallow((s) => ({
      actions: s.actions,
      scheduleEvents: s.scheduleEvents,
      materials: s.materials,
      distributions: s.distributions,
      facilities: s.facilities,
      jrwaCases: s.jrwaCases,
      staff: s.staff,
      contacts: s.contacts,
      scans: s.scans,
      programs: s.programs,
      templates: s.templates,
    }))
  );
}

/** Indeks użycia pozycji słownikowych liczony na danych ze store'a. */
export function useDictionaryUsageIndex(items: OzipzDictionaryItem[], enabled = true): DictionaryUsageIndex {
  const data = useDictionaryUsageData();
  return useMemo(() => (enabled ? buildDictionaryUsageIndex(items, data) : EMPTY_INDEX), [enabled, items, data]);
}

/** Wartości z rekordów, których brakuje w wybranym słowniku. */
export function useValuesOutsideDictionary(dictType: string, items: OzipzDictionaryItem[]): ValueOutsideDictionary[] {
  const data = useDictionaryUsageData();
  return useMemo(() => findValuesOutsideDictionary(dictType, items, data), [dictType, items, data]);
}
