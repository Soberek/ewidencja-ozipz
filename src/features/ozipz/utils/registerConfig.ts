import type { OfficialRegisterKey, OzipzAction, OzipzDictionaryItem, OzipzRegisterMapping } from "../types/ozipz.types";
import { FORM_KINDS } from "./formKinds";
import { findActionForm, resolveFormKind, type ActionFormRef } from "./actionForms";

export const OFFICIAL_REGISTERS_CONFIG: Record<
  OfficialRegisterKey,
  {
    key: OfficialRegisterKey;
    label: string;
    title: string;
    description: string;
  }
> = {
  informacje: {
    key: "informacje",
    label: "Informacje",
    title: "Rejestr Informacji z Realizacji Zadań",
    description: "Rejestr informacji dotyczących realizacji zadań edukacyjnych i profilaktycznych (Zał. nr 3 WSSE)",
  },
  publikacje: {
    key: "publikacje",
    label: "Publikacje",
    title: "Rejestr Publikacji Medialnych i Internetowych",
    description: "Rejestr artykułów, postów, komunikatów medialnych i dystrybucji materiałów",
  },
  wizytacje: {
    key: "wizytacje",
    label: "Wizytacje",
    title: "Rejestr Wizytacji i Kontroli",
    description: "Rejestr wizytacji, narad i kontroli koordynacyjnych w terenie",
  },
};

export const INFORMACJE_OFFICIAL_FOOTER =
  "WSSE Szczecin; Rejestr Informacji dotyczących realizacji zadania- zał. nr 3 wyd. I do pisma ZWPIS w Szczecinie nr PZ.110.1.2024 z dn. 18.01.2024 r.";

/** Podstawa urzędowa rejestru informacji zapisana w słowniku: kod = rok, od którego obowiązuje, nazwa = treść stopki. */
export const REGISTER_FOOTER_DICT_TYPE = "register_footer";

/** Stopka właściwa dla roku rejestru – nowe pismo WSSE nie zmienia rejestrów za wcześniejsze lata. */
export function informacjeFooterForYear(dictionaryItems: readonly OzipzDictionaryItem[], year: number): string {
  const current = dictionaryItems
    .filter((item) => item.dictType === REGISTER_FOOTER_DICT_TYPE && Number(item.code) <= year)
    .sort((a, b) => Number(b.code) - Number(a.code))[0];
  return current?.label.trim() || INFORMACJE_OFFICIAL_FOOTER;
}

/** Lata do wyboru: wszystkie, w których są działania, oraz bieżący – bez sztywnej granicy. */
export function yearsWithActions(actions: readonly Pick<OzipzAction, "date">[], currentYear = new Date().getFullYear()): string[] {
  const years = new Set(actions.map((a) => (a.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  years.add(String(currentYear));
  return [...years].sort((a, b) => b.localeCompare(a));
}

/** Rejestr wynikający z rodzaju formy – gdy użytkownik nie skonfigurował innego. */
export function defaultRegistersForActivity(form: ActionFormRef): OfficialRegisterKey[] {
  return [FORM_KINDS[resolveFormKind(form)].register];
}

export interface ResolveRegistersInput {
  action: Pick<OzipzAction, "id" | "actionType" | "actionTypeId" | "title" | "topic" | "jrwaSign">;
  mappings?: OzipzRegisterMapping[];
}

/** Konfiguracja zapisana jest po kodzie formy, a działania przechowują jej nazwę – stąd zamiana kodu na nazwę. */
export function parseRegisterMappings(dictionaryItems: OzipzDictionaryItem[]): OzipzRegisterMapping[] {
  const labels = new Map(
    dictionaryItems.filter((item) => item.dictType === "activityType").map((item) => [item.code, item.label || item.code])
  );
  return dictionaryItems
    .filter((item) => item.dictType === "register_mapping")
    .map((item) => {
      let registers: OfficialRegisterKey[] = [];
      try {
        const parsed: unknown = JSON.parse(item.description || "[]");
        if (Array.isArray(parsed)) {
          registers = [...new Set(parsed.filter((key): key is OfficialRegisterKey =>
            key === "informacje" || key === "publikacje" || key === "wizytacje"
          ))];
        }
      } catch {
        registers = [];
      }
      return { id: item.id, activityType: labels.get(item.code) ?? item.code, registers, updatedAt: item.updatedAt };
    });
}

/**
 * Rozpoznaje, do których rejestrów należy dane działanie:
 * 1. Bezpośrednie nadpisanie per action.id
 * 2. Konfiguracja per action.actionType
 * 3. Rejestr wynikający z rodzaju formy
 */
export function resolveActionRegisters({
  action,
  mappings = [],
}: ResolveRegistersInput): OfficialRegisterKey[] {
  // 1. Sprawdź czy jest jawne mapowanie dla tego konkretnego działania
  const actionOverride = mappings.find((m) => m.actionId === action.id);
  if (actionOverride) {
    return [...actionOverride.registers];
  }

  // 2. Konfiguracja formy; nazwa bieżąca ze słownika, bo działanie z zamkniętego miesiąca mogło zachować starszą
  if (action.actionType) {
    const activityType = findActionForm(action)?.label ?? action.actionType;
    const activityMapping = mappings.find(
      (m) => !m.actionId && (m.activityType === activityType || m.id === action.actionType)
    );
    if (activityMapping) {
      return [...activityMapping.registers];
    }
  }

  // 3. Rejestr właściwy dla rodzaju formy
  return defaultRegistersForActivity(action);
}
