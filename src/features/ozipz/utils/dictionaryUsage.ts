import type {
  OzipzAction,
  OzipzContact,
  OzipzDictionaryItem,
  OzipzDistribution,
  OzipzFacility,
  OzipzJrwaCase,
  OzipzMaterial,
  OzipzProgram,
  OzipzScan,
  OzipzScheduleEvent,
  OzipzStaff,
  OzipzTemplate,
} from "../types/ozipz.types";
import { municipalityName } from "./facilityUtils";

/**
 * Indeks użycia pozycji słownikowych w rekordach aplikacji.
 *
 * Rekordy przechowują wartości słownikowe jako tekst — raz kod (np. "szkola", "966.7"),
 * raz etykietę (np. "Prelekcja (warsztat)"). Dopasowanie odbywa się więc po obu polach,
 * bez rozróżniania wielkości liter i białych znaków na brzegach.
 */

export interface DictionaryUsageData {
  actions?: OzipzAction[];
  scheduleEvents?: OzipzScheduleEvent[];
  materials?: OzipzMaterial[];
  distributions?: OzipzDistribution[];
  facilities?: OzipzFacility[];
  jrwaCases?: OzipzJrwaCase[];
  staff?: OzipzStaff[];
  contacts?: OzipzContact[];
  scans?: OzipzScan[];
  programs?: OzipzProgram[];
  templates?: OzipzTemplate[];
}

interface UsageSource {
  /** Nazwa modułu widoczna dla użytkownika. */
  module: string;
  /** Ścieżka modułu w aplikacji. */
  route: string;
  /** Wartości słownikowe zapisane w pojedynczym rekordzie; nazwa widoczna dla użytkownika na końcu. */
  collect: (data: DictionaryUsageData) => Array<Array<string | undefined | null>>;
}

const DICTIONARY_USAGE_SOURCES: Record<string, UsageSource[]> = {
  activityType: [
    { module: "Działania", route: "/dzialania", collect: (d) => (d.actions ?? []).map((a) => [a.actionTypeId, a.actionType]) },
    {
      module: "Harmonogram",
      route: "/harmonogram",
      collect: (d) => (d.scheduleEvents ?? []).map((e) => [e.activityTypeCode, e.activityTypeName]),
    },
    { module: "Szablony zadań", route: "/opisy-zadan", collect: (d) => (d.templates ?? []).map((t) => [t.actionType]) },
  ],
  recipientGroup: [
    // Działanie wskazuje pozycje słownika po identyfikatorze (recipientGroupIds); opis tekstowy to starszy zapis.
    {
      module: "Działania",
      route: "/dzialania",
      collect: (d) => (d.actions ?? []).map((a) => [a.audienceGroup, ...(a.recipientGroupIds ?? [])]),
    },
    { module: "Harmonogram", route: "/harmonogram", collect: (d) => (d.scheduleEvents ?? []).map((e) => [e.recipientGroup]) },
    { module: "Materiały", route: "/materialy", collect: (d) => (d.materials ?? []).map((m) => [m.targetAudience]) },
    {
      module: "Szablony zadań",
      route: "/opisy-zadan",
      collect: (d) => (d.templates ?? []).map((t) => [
        t.defaultAudience,
        ...(t.actionDefaults?.audienceGroups ?? []).flatMap((group) => group.items.map((item) => item.name)),
      ]),
    },
  ],
  campaign: [
    {
      module: "Działania",
      route: "/dzialania",
      collect: (d) => (d.actions ?? []).map((a) => [a.campaignId, a.campaignName]),
    },
    {
      module: "Harmonogram",
      route: "/harmonogram",
      collect: (d) => (d.scheduleEvents ?? []).map((e) => [e.campaignId, e.campaignName]),
    },
    { module: "Szablony zadań", route: "/opisy-zadan", collect: (d) => (d.templates ?? []).map((t) => [t.actionDefaults?.campaignId]) },
  ],
  annotationReason: [
    {
      module: "Harmonogram",
      route: "/harmonogram",
      collect: (d) => (d.scheduleEvents ?? []).map((e) => [e.annotationReasonCode, e.annotationReasonLabel]),
    },
  ],
  locationType: [
    { module: "Placówki", route: "/lokalizacje", collect: (d) => (d.facilities ?? []).map((f) => [f.type]) },
  ],
  municipality: [
    { module: "Placówki", route: "/lokalizacje", collect: (d) => (d.facilities ?? []).map((f) => [f.municipality]) },
    { module: "Działania", route: "/dzialania", collect: (d) => (d.actions ?? []).map((a) => [a.municipality]) },
    { module: "Kontakty", route: "/kontakty", collect: (d) => (d.contacts ?? []).map((c) => [c.municipality]) },
    { module: "Rozdzielniki", route: "/rozdzielniki", collect: (d) => (d.distributions ?? []).map((r) => [r.municipality]) },
  ],
  materialType: [
    { module: "Materiały", route: "/materialy", collect: (d) => (d.materials ?? []).map((m) => [m.materialType]) },
    { module: "Rozdzielniki", route: "/rozdzielniki", collect: (d) => (d.distributions ?? []).map((r) => [r.materialType]) },
  ],
  jrwaSymbol: [
    { module: "Działania", route: "/dzialania", collect: (d) => (d.actions ?? []).map((a) => [a.jrwaSign]) },
    { module: "Harmonogram", route: "/harmonogram", collect: (d) => (d.scheduleEvents ?? []).map((e) => [e.jrwa]) },
    { module: "Sprawy JRWA", route: "/znaki", collect: (d) => (d.jrwaCases ?? []).map((c) => [c.jrwaSymbol]) },
    { module: "Programy", route: "/programy", collect: (d) => (d.programs ?? []).map((p) => [p.jrwaSymbol]) },
    { module: "Szablony zadań", route: "/opisy-zadan", collect: (d) => (d.templates ?? []).map((t) => [t.actionDefaults?.jrwaSymbol]) },
  ],
  staffRole: [{ module: "Kadra", route: "/osoby", collect: (d) => (d.staff ?? []).map((s) => [s.role]) }],
  contactPosition: [
    { module: "Kontakty", route: "/kontakty", collect: (d) => (d.contacts ?? []).map((c) => [c.position]) },
  ],
  documentType: [{ module: "Skany", route: "/skany", collect: (d) => (d.scans ?? []).map((s) => [s.documentType]) }],
};

/** Moduły, w których wykorzystywana jest dana kategoria słownika. */
export function getDictionaryUsageModules(dictType: string): Array<{ module: string; route: string }> {
  const seen = new Set<string>();
  return (DICTIONARY_USAGE_SOURCES[dictType] ?? [])
    .filter((s) => (seen.has(s.module) ? false : (seen.add(s.module), true)))
    .map(({ module, route }) => ({ module, route }));
}

export function isUsageTracked(dictType: string): boolean {
  return dictType in DICTIONARY_USAGE_SOURCES;
}

export interface DictionaryItemUsage {
  total: number;
  byModule: Array<{ module: string; route: string; count: number }>;
}

export type DictionaryUsageIndex = Map<string, DictionaryItemUsage>;

export const normalizeDictionaryValue = (value: string | undefined | null): string =>
  (value ?? "").trim().toLocaleLowerCase("pl");

/** Funkcja rozpoznająca pozycję słownika po wartości zapisanej w rekordzie. */
function createValueResolver(dictType: string, typeItems: OzipzDictionaryItem[]) {
  // Etykieta ma pierwszeństwo przed kodem tylko wtedy, gdy kod nie koliduje z inną pozycją.
  const lookup = new Map<string, string>();
  for (const item of typeItems) {
    const code = normalizeDictionaryValue(item.code);
    if (code && !lookup.has(code)) lookup.set(code, item.id);
  }
  for (const item of typeItems) {
    const label = normalizeDictionaryValue(item.label);
    if (label && !lookup.has(label)) lookup.set(label, item.id);
  }
  // Rekordy trzymają gołą nazwę gminy („Myślibórz”), słownik – z prefiksem („Gmina Myślibórz”).
  if (dictType === "municipality") {
    for (const item of typeItems) {
      const name = normalizeDictionaryValue(municipalityName(item.label));
      if (name && !lookup.has(name)) lookup.set(name, item.id);
    }
  }
  // Część formularzy (np. Harmonogram – kampanie) zapisuje identyfikator pozycji słownika.
  for (const item of typeItems) {
    const id = normalizeDictionaryValue(item.id);
    if (id && !lookup.has(id)) lookup.set(id, item.id);
  }
  // Znak sprawy (np. „OZiPZ.966.14.40.2026”) zawiera symbol JRWA jako segment – najdłuższy symbol wygrywa.
  const jrwaCodes =
    dictType === "jrwaSymbol"
      ? typeItems
          .map((item) => ({ code: normalizeDictionaryValue(item.code), id: item.id }))
          .filter((c) => c.code)
          .sort((a, b) => b.code.length - a.code.length)
      : [];
  return (value: string | undefined | null): string | undefined => {
    const normalized = normalizeDictionaryValue(value);
    const exact =
      lookup.get(normalized) ??
      (dictType === "municipality" ? lookup.get(normalizeDictionaryValue(municipalityName(value))) : undefined);
    if (exact || !normalized) return exact;
    return jrwaCodes.find((c) => new RegExp(`(?:^|\\.)${c.code.replace(/\./g, "\\.")}\\.\\d`).test(normalized))?.id;
  };
}

export function buildDictionaryUsageIndex(
  items: OzipzDictionaryItem[],
  data: DictionaryUsageData
): DictionaryUsageIndex {
  const index: DictionaryUsageIndex = new Map();

  const itemsByType = new Map<string, OzipzDictionaryItem[]>();
  for (const item of items) {
    const list = itemsByType.get(item.dictType) ?? [];
    list.push(item);
    itemsByType.set(item.dictType, list);
  }

  for (const [dictType, typeItems] of itemsByType) {
    const sources = DICTIONARY_USAGE_SOURCES[dictType];
    if (!sources) continue;
    const resolve = createValueResolver(dictType, typeItems);

    for (const source of sources) {
      const perItem = new Map<string, number>();
      for (const values of source.collect(data)) {
        const matched = new Set<string>();
        for (const value of values) {
          const id = resolve(value);
          if (id) matched.add(id);
        }
        matched.forEach((id) => perItem.set(id, (perItem.get(id) ?? 0) + 1));
      }

      for (const [id, count] of perItem) {
        const usage = index.get(id) ?? { total: 0, byModule: [] };
        usage.total += count;
        const existing = usage.byModule.find((m) => m.module === source.module);
        if (existing) existing.count += count;
        else usage.byModule.push({ module: source.module, route: source.route, count });
        index.set(id, usage);
      }
    }
  }

  return index;
}

export interface ValueOutsideDictionary {
  value: string;
  count: number;
  modules: string[];
}

/**
 * Wartości zapisane w rekordach, których nie ma w słowniku (np. typ materiału z importu). Nie da się ich wybrać
 * w formularzu ani zmienić im nazwy, dopóki nie trafią do słownika.
 */
export function findValuesOutsideDictionary(
  dictType: string,
  items: OzipzDictionaryItem[],
  data: DictionaryUsageData
): ValueOutsideDictionary[] {
  // Opis odbiorców to tekst z liczbami („Uczniowie - 25”), a nie pojedyncza wartość słownika.
  if (dictType === "recipientGroup") return [];
  const resolve = createValueResolver(dictType, items.filter((item) => item.dictType === dictType));
  const found = new Map<string, ValueOutsideDictionary>();
  for (const source of DICTIONARY_USAGE_SOURCES[dictType] ?? []) {
    for (const values of source.collect(data)) {
      if (values.some((value) => resolve(value))) continue;
      const value = values.filter((v) => v?.trim()).at(-1)?.trim();
      // Znak sprawy bez symbolu ze słownika to nie wartość do dodania – liczą się same symbole.
      if (!value || (dictType === "jrwaSymbol" && !/^\d+(\.\d+)*$/.test(value))) continue;
      const key = normalizeDictionaryValue(value);
      const entry = found.get(key) ?? { value, count: 0, modules: [] };
      entry.count += 1;
      if (!entry.modules.includes(source.module)) entry.modules.push(source.module);
      found.set(key, entry);
    }
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "pl"));
}

/** Moduł, którego użycie blokuje grupę odbiorców (tak jak wyzwalacz w bazie: działania ją wskazują). */
const RECIPIENT_GROUP_LOCKING_MODULE = "Działania";

/**
 * Grupa odbiorców („Kto?”) użyta w jakimkolwiek działaniu jest zablokowana: nazwy, kodu ani istnienia nie zmienia się wstecz.
 * Zwraca liczbę działań, które ją wskazują (0 = pozycja swobodna).
 */
export function recipientGroupLockCount(item: Pick<OzipzDictionaryItem, "dictType">, usage: DictionaryItemUsage | undefined): number {
  if (item.dictType !== "recipientGroup") return 0;
  return usage?.byModule.find((m) => m.module === RECIPIENT_GROUP_LOCKING_MODULE)?.count ?? 0;
}

export function formatUsageSummary(usage: DictionaryItemUsage | undefined): string {
  if (!usage || usage.total === 0) return "Nieużywana w rekordach";
  return usage.byModule.map((m) => `${m.module}: ${m.count}`).join(" · ");
}

/** Pozycje wewnętrzne, niewyświetlane w centrum słowników. */
export function isHiddenDictionaryItem(item: OzipzDictionaryItem): boolean {
  return (
    item.dictType === "register_mapping" ||
    item.dictType === "register_footer" ||
    item.code === "070" ||
    item.code === "9010" ||
    item.id.startsWith("dict-jrw-")
  );
}
