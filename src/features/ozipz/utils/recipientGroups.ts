import type { OzipzDictionaryItem } from "../types/ozipz.types";
import type { AudienceGroupBlock, RecipientSubItem } from "../components/actions/editor/editor.types";
import { RECIPIENT_GROUP_CATALOG, catalogGroupByCode } from "./recipientGroupCatalog";
import { parseAudienceGroups, parseAudienceItem } from "../components/actions/editor/audienceUtils";

/**
 * Grupy odbiorców („Kto?”) to zamknięty słownik `recipientGroup`. Działanie wskazuje pozycje słownika po identyfikatorze
 * (`recipientGroupIds`), a pozycja użyta w jakimkolwiek działaniu jest zablokowana (nazwa, kod i usuwanie) – zmiana
 * nazwy przepisałaby wstecz dotychczasowe sprawozdania.
 */
export const RECIPIENT_GROUP_TYPE = "recipientGroup";

type RecipientGroupRef = Pick<OzipzDictionaryItem, "id" | "code" | "label">;

/** Nazwa porównywana bez wielkości liter, zbędnych spacji i różnic w zapisie myślnika. */
export const normalizeRecipientName = (value: string | undefined | null): string =>
  (value ?? "").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLocaleLowerCase("pl");

/** Nazwa bez polskich znaków – do wykrywania „podobnych” pozycji (np. „Nauczyciele” i „nauczyciele szkół”). */
const looseKey = (value: string): string =>
  normalizeRecipientName(value).replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const isRecipientGroupItem = (item: Pick<OzipzDictionaryItem, "dictType">): boolean => item.dictType === RECIPIENT_GROUP_TYPE;

/** Pozycja słownika o danej nazwie (lub kodzie). */
export function findRecipientGroup<T extends RecipientGroupRef>(groups: T[], name: string | undefined | null): T | undefined {
  const key = normalizeRecipientName(name);
  if (!key) return undefined;
  return groups.find((g) => normalizeRecipientName(g.label) === key) ?? groups.find((g) => normalizeRecipientName(g.code) === key);
}

/** Istniejące pozycje o nazwie bliskiej wpisywanej (jedna zawiera drugą) – ostrzeżenie przed dublem. */
export function findSimilarRecipientGroups<T extends RecipientGroupRef>(groups: T[], name: string, limit = 3): T[] {
  const key = looseKey(name);
  if (key.length < 3) return [];
  return groups
    .filter((g) => {
      const other = looseKey(g.label);
      return other !== key && other.length >= 3 && (other.includes(key) || key.includes(other));
    })
    .slice(0, limit);
}

/** Kod pozycji z nazwy: małe litery, cyfry i „_”, unikalny względem istniejących kodów. */
export function uniqueRecipientGroupCode(label: string, existingCodes: Iterable<string>): string {
  const base = label
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30)
    .replace(/_+$/g, "") || "grupa";
  const taken = new Set([...existingCodes].map((c) => c.trim().toLowerCase()));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `_${n}`;
    const candidate = `${base.slice(0, 30 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Starsza grupa z wiekiem w nazwie („Dzieci przedszkolne (3-6 lat)”): odczyt opisu oddziela wiek od nazwy. */
function findGroupWithAgeInName(dictionary: RecipientGroupRef[], item: RecipientSubItem): RecipientGroupRef | undefined {
  if (item.ageFrom == null && item.ageTo == null) return undefined;
  const key = normalizeRecipientName(item.name);
  return dictionary.find((group) => {
    const parsed = parseAudienceItem(group.label);
    return normalizeRecipientName(parsed.name) === key && parsed.ageFrom === (item.ageFrom ?? null) && parsed.ageTo === (item.ageTo ?? null);
  });
}

/**
 * Przypisuje pozycjom odbiorców identyfikatory słownika po nazwie. Nazwa trafia w kanoniczną postać ze słownika;
 * pozycje spoza słownika (starsze, wpisane ręcznie) zostają bez identyfikatora.
 */
export function linkAudienceGroups(groups: AudienceGroupBlock[], dictionary: RecipientGroupRef[]): AudienceGroupBlock[] {
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      const match = findRecipientGroup(dictionary, item.name);
      if (match) return { ...item, name: match.label, recipientGroupId: match.id };
      const aged = findGroupWithAgeInName(dictionary, item);
      return aged
        ? { ...item, name: aged.label, ageFrom: null, ageTo: null, recipientGroupId: aged.id }
        : { ...item, recipientGroupId: undefined };
    }),
  }));
}

/** Unikalne identyfikatory grup odbiorców użyte w działaniu (w kolejności wystąpienia). */
export function audienceRecipientGroupIds(groups: AudienceGroupBlock[]): string[] {
  const ids: string[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.name.trim() && item.recipientGroupId && !ids.includes(item.recipientGroupId)) ids.push(item.recipientGroupId);
    }
  }
  return ids;
}

/** Nazwy wpisane w odbiorcach, których nie ma w słowniku. */
export function unlinkedAudienceNames(groups: AudienceGroupBlock[]): string[] {
  const names: string[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      const name = item.name.trim();
      if (name && !item.recipientGroupId && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

/** Ta sama kategoria odbiorców dwa razy w jednej grupie (np. dwa razy „Uczniowie”) – nazwy tych kategorii. */
export function duplicatedAudienceNames(groups: AudienceGroupBlock[]): string[] {
  const duplicated: string[] = [];
  for (const group of groups) {
    const seen = new Set<string>();
    for (const item of group.items) {
      const key = item.recipientGroupId || normalizeRecipientName(item.name);
      if (!key || !item.name.trim()) continue;
      if (seen.has(key) && !duplicated.includes(item.name.trim())) duplicated.push(item.name.trim());
      seen.add(key);
    }
  }
  return duplicated;
}

/**
 * Identyfikatory pozycji słownika wskazane przez zapisany opis odbiorców („Uczniowie - 25, Opiekunowie - 3”).
 * Używane przy przejściu starszych działań na powiązania: dopasowanie wyłącznie dokładne (nazwa lub kod),
 * bez zgadywania.
 */
export function recipientGroupIdsFromAudienceText(audience: string | null | undefined, dictionary: RecipientGroupRef[]): string[] {
  if (!audience?.trim()) return [];
  const linked = linkAudienceGroups(parseAudienceGroups(audience), dictionary);
  return audienceRecipientGroupIds(linked);
}

export const RECIPIENT_GROUP_LOCKED_MESSAGE =
  "Grupa odbiorców jest użyta w działaniach – nie można zmienić jej nazwy ani kodu. Dodaj nową grupę.";
export const RECIPIENT_GROUP_DELETE_MESSAGE = "Grupa odbiorców jest użyta w działaniach – nie można jej usunąć.";

export const RECIPIENT_GROUP_BUILT_IN_MESSAGE = "To stała grupa odbiorców – jej nazwy i kodu nie można zmienić.";

const FREQUENT_COUNT = 8;
const OWN_CATEGORY = "Pozostałe grupy ze słownika";
/** Ile razy użyto każdej grupy w działaniach. */
export function recipientGroupUsage(actions: ReadonlyArray<{ recipientGroupIds?: string[] }>): Map<string, number> {
  const usage = new Map<string, number>();
  for (const action of actions) for (const id of action.recipientGroupIds ?? []) usage.set(id, (usage.get(id) ?? 0) + 1);
  return usage;
}

/** Grupy do listy wyboru: najpierw najczęściej używane, potem kategorie w kolejności katalogu, na końcu pozostałe. */
export function orderedRecipientGroups(
  items: OzipzDictionaryItem[],
  usage: ReadonlyMap<string, number> = new Map()
): Array<{ item: OzipzDictionaryItem; category: string }> {
  const frequent = items.filter((item) => usage.get(item.id)).sort((a, b) => usage.get(b.id)! - usage.get(a.id)!).slice(0, FREQUENT_COUNT);
  const rest = items.filter((item) => !frequent.includes(item));
  const order = new Map(RECIPIENT_GROUP_CATALOG.map((group, index) => [group.code, index]));
  const known = rest.filter((item) => order.has(item.code)).sort((a, b) => order.get(a.code)! - order.get(b.code)!);
  const own = rest.filter((item) => !order.has(item.code)).sort((a, b) => a.label.localeCompare(b.label, "pl"));
  return [
    ...frequent.map((item) => ({ item, category: "Najczęściej używane" })),
    ...known.map((item) => ({ item, category: catalogGroupByCode(item.code)!.category })),
    ...own.map((item) => ({ item, category: OWN_CATEGORY })),
  ];
}

/** Zapis, który kolidowałby z inną pozycją słownika grup odbiorców (ta sama nazwa albo kod). */
export function recipientGroupConflict(
  items: OzipzDictionaryItem[],
  candidate: { id?: string; label: string; code: string }
): string | undefined {
  const others = items.filter((item) => item.dictType === RECIPIENT_GROUP_TYPE && item.id !== candidate.id);
  const label = normalizeRecipientName(candidate.label);
  const code = normalizeRecipientName(candidate.code);
  if (label && others.some((item) => normalizeRecipientName(item.label) === label)) {
    return `Grupa odbiorców „${candidate.label.trim()}” już istnieje.`;
  }
  if (code && others.some((item) => normalizeRecipientName(item.code) === code)) {
    return `Kod „${candidate.code.trim()}” jest już używany przez inną grupę odbiorców.`;
  }
  return undefined;
}

/** Czy zmiana wyróżnia pozycję (nazwa lub kod), czyli dotyka tego, co blokuje użycie w działaniach. */
export function changesRecipientGroupIdentity(
  current: Pick<OzipzDictionaryItem, "code" | "label" | "dictType">,
  next: Partial<Pick<OzipzDictionaryItem, "code" | "label" | "dictType">>
): boolean {
  return (next.label !== undefined && next.label !== current.label) ||
    (next.code !== undefined && next.code !== current.code) ||
    (next.dictType !== undefined && next.dictType !== current.dictType);
}
