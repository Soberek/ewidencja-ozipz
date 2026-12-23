/**
 * Forma działania według słownika: działanie wskazuje pozycję po identyfikatorze (`actionTypeId`),
 * a pozycja mówi, jakiego jest rodzaju (`formKind`). Wszystkie sprawozdania korzystają z tych funkcji.
 */
import type { OzipzAction, OzipzDictionaryItem } from "../types/ozipz.types";
import { useOzipzDbStore } from "../store/useOzipzDbStore";
import { FORM_KINDS, inferFormKind, inferFormKindFromTitle, type FormKind } from "./formKinds";

export interface ActionFormSource {
  actionType?: string | null;
  actionTypeId?: string | null;
  dzialanie_nazwa?: string | null;
  title?: string | null;
  topic?: string | null;
}
/** Działanie albo sama nazwa formy (np. wartość pola formularza). */
export type ActionFormRef = ActionFormSource | string | null | undefined;

const key = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase("pl-PL");

/** Pozycja słownika o tej nazwie albo kodzie; nazwa ma pierwszeństwo. */
export function findActionFormByName(
  name: string | null | undefined,
  items: readonly OzipzDictionaryItem[]
): OzipzDictionaryItem | undefined {
  const wanted = key(name);
  if (!wanted) return undefined;
  const forms = items.filter((item) => item.dictType === "activityType");
  return forms.find((item) => key(item.label) === wanted) ?? forms.find((item) => key(item.code) === wanted);
}

/**
 * Identyfikator formy do zapisania w działaniu. Dopóki nazwa się nie zmienia, zostaje dotychczasowe powiązanie
 * (nazwa w działaniu z zamkniętego miesiąca może być starsza niż w słowniku).
 */
export function linkedActionFormId(
  actionType: string | null | undefined,
  items: readonly OzipzDictionaryItem[],
  previous?: Pick<OzipzAction, "actionType" | "actionTypeId">
): string | undefined {
  if (previous?.actionTypeId && previous.actionType === actionType) return previous.actionTypeId;
  return findActionFormByName(actionType, items)?.id;
}

interface FormIndex { byId: Map<string, OzipzDictionaryItem>; byName: Map<string, OzipzDictionaryItem> }
const NO_ITEMS: readonly OzipzDictionaryItem[] = [];
const indexes = new WeakMap<readonly OzipzDictionaryItem[], FormIndex>();

function storeItems(): readonly OzipzDictionaryItem[] {
  try {
    const items = useOzipzDbStore.getState()?.dictionaryItems;
    return Array.isArray(items) ? items : NO_ITEMS;
  } catch {
    return NO_ITEMS; // Magazyn jeszcze niezaładowany albo środowisko bez niego
  }
}

function storeForms(): FormIndex {
  const items = storeItems();
  let index = indexes.get(items);
  if (!index) {
    index = { byId: new Map(), byName: new Map() };
    const forms = items.filter((item) => item.dictType === "activityType");
    for (const item of forms) index.byId.set(item.id, item);
    for (const field of ["label", "code"] as const) {
      for (const item of forms) {
        const name = key(item[field]);
        if (name && !index.byName.has(name)) index.byName.set(name, item);
      }
    }
    indexes.set(items, index);
  }
  return index;
}

const asSource = (ref: ActionFormRef): ActionFormSource => (typeof ref === "string" ? { actionType: ref } : ref ?? {});
const formName = (source: ActionFormSource) => (source.actionType || source.dzialanie_nazwa || "").trim();
/** W polu formy bywała dawniej treść posta albo link – to nie jest nazwa formy. */
const isFormName = (name: string, limit: number) => name.length <= limit && !/http|#|\n/.test(name);

export function findActionForm(ref: ActionFormRef): OzipzDictionaryItem | undefined {
  const source = asSource(ref);
  const forms = storeForms();
  return (source.actionTypeId ? forms.byId.get(source.actionTypeId) : undefined) ?? forms.byName.get(key(formName(source)));
}

/** Rodzaj formy: pole słownika; nazwa jest odczytywana tylko dla wpisów spoza słownika. */
export function resolveFormKind(ref: ActionFormRef): FormKind {
  const source = asSource(ref);
  const item = findActionForm(source);
  if (item) return item.formKind ?? inferFormKind(item.label);
  const name = formName(source);
  return name ? inferFormKind(name) : inferFormKindFromTitle(source.title, source.topic);
}

export const isPublicationForm = (ref: ActionFormRef): boolean => Boolean(FORM_KINDS[resolveFormKind(ref)].publication);
export const isDistributionForm = (ref: ActionFormRef): boolean => Boolean(FORM_KINDS[resolveFormKind(ref)].distribution);
export const isLectureForm = (ref: ActionFormRef): boolean => Boolean(FORM_KINDS[resolveFormKind(ref)].lecture);

/** Wiersz rozpiski działań: nazwa rodzaju, a dla form nietypowych własna nazwa. Nigdy treść posta ani tytuł. */
export function resolveActivityFormLabel(ref: ActionFormRef): string {
  const source = asSource(ref);
  const kind = resolveFormKind(source);
  if (kind !== "inne") return FORM_KINDS[kind].label;
  const name = formName(source);
  if (name && (findActionForm(source) || isFormName(name, 60))) return name;
  return FORM_KINDS[inferFormKindFromTitle(source.title, source.topic)].label;
}

/** Nazwa bez rozpoznanego rodzaju, która jest linkiem lub długą treścią, liczy się w załączniku i GIS jak prelekcja. */
function reportFormKind(ref: ActionFormRef): { kind: FormKind; name: string } {
  const source = asSource(ref);
  const kind = resolveFormKind(source);
  const name = formName(source) || (source.title ?? "").trim();
  const usable = kind !== "inne" || Boolean(findActionForm(source)) || isFormName(name, 50);
  return { kind: usable ? kind : "prelekcja", name };
}

/** Wiersz załącznika i miernika. */
export function resolveAnnexFormLabel(ref: ActionFormRef): string {
  const { kind, name } = reportFormKind(ref);
  return FORM_KINDS[kind].annexLabel ?? name;
}

/** Sekcja formularza GIS. */
export const resolveGisForm = (ref: ActionFormRef) => FORM_KINDS[reportFormKind(ref).kind].gis;

/** Nazwa formy danego rodzaju do wpisów tworzonych automatycznie (dystrybucja, import publikacji). */
export function formLabelForKind(kind: FormKind, items: readonly OzipzDictionaryItem[] = storeItems()): string {
  const forms = items.filter((item) => item.dictType === "activityType" && (item.formKind ?? inferFormKind(item.label)) === kind);
  return (forms.find((item) => item.label === FORM_KINDS[kind].label) ?? forms[0])?.label ?? FORM_KINDS[kind].label;
}
