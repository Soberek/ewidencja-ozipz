import type { OzipzDictionaryItem } from "../../features/ozipz/types/ozipz.types";
import { inferFormKind, type FormKind } from "../../features/ozipz/utils/formKinds";

/** Każda forma działania ma rodzaj: wybrany w słowniku albo – gdy go nie podano – wynikający z nazwy. */
export function storedFormKind(item: Pick<OzipzDictionaryItem, "dictType" | "label" | "formKind">): FormKind | undefined {
  return item.dictType === "activityType" ? item.formKind ?? inferFormKind(item.label) : undefined;
}

/**
 * Łączy pozycję słownika ze zmianami z formularza. Pole opcjonalne podane jako `undefined` zostało wyczyszczone
 * i takie ma trafić do bazy; pola wymagane zachowują wtedy dotychczasową wartość.
 */
export function mergeDictionaryUpdates(
  current: OzipzDictionaryItem,
  updates: Partial<OzipzDictionaryItem>
): OzipzDictionaryItem {
  const merged = {
    ...current,
    ...updates,
    id: current.id,
    createdAt: current.createdAt,
    dictType: updates.dictType ?? current.dictType,
    code: updates.code ?? current.code,
    label: updates.label ?? current.label,
    isSystem: updates.isSystem ?? current.isSystem,
    updatedAt: new Date().toISOString(),
  };
  return { ...merged, formKind: storedFormKind(merged) };
}
