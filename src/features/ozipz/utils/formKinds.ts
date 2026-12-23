/**
 * Rodzaje form działań: jedyne miejsce, które mówi, jak dana forma liczy się w sprawozdaniach.
 * Rodzaj jest polem pozycji słownika `activityType` (`formKind`); nazwa pozycji to tylko etykieta.
 * Moduł bez zależności od magazynu danych – używa go też migracja bazy.
 */
import type { GisFormCategory } from "./gis/gisReportTypes";
import type { OfficialRegisterKey } from "../types/ozipz.types";

export const FORM_KIND_IDS = [
  "prelekcja", "wyklad", "rozmowa", "szkolenie", "konferencja", "narada", "wizytacja", "kontrola", "konkurs",
  "happening", "stoisko", "dystrybucja", "publikacja_x", "publikacja_fb", "publikacja_strona", "publikacja_inna",
  "wywiad", "pismo", "sprawozdanie", "inne",
] as const;
export type FormKind = (typeof FORM_KIND_IDS)[number];

interface FormKindRule {
  /** Nazwa rodzaju: wybór w słowniku i wiersz w rozpisce działań. */
  label: string;
  /** Wiersz w załączniku/mierniku; `null` = własna nazwa formy. */
  annexLabel: string | null;
  /** Sekcja formularza GIS. */
  gis: GisFormCategory;
  /** Rejestr urzędowy, gdy użytkownik nie skonfigurował innego. */
  register: OfficialRegisterKey;
  publication?: boolean;
  distribution?: boolean;
  /** Liczy się jako prelekcja dla szkoły zgłoszonej do programu. */
  lecture?: boolean;
}

const rule = (label: string, gis: GisFormCategory, extra: Partial<FormKindRule> = {}): FormKindRule =>
  ({ label, annexLabel: label, gis, register: "informacje", ...extra });
const publication = (label: string, gis: GisFormCategory, extra: Partial<FormKindRule> = {}) =>
  rule(label, gis, { register: "publikacje", publication: true, ...extra });

export const FORM_KINDS: Record<FormKind, FormKindRule> = {
  prelekcja: rule("Prelekcja (warsztat)", "prelekcja", { lecture: true }),
  wyklad: rule("Wykład", "prelekcja", { lecture: true }),
  rozmowa: rule("Rozmowa indywidualna (instruktaż)", "prelekcja"),
  szkolenie: rule("Szkolenie", "szkolenie"),
  // Konferencja i kontrola mają w rozpisce własny wiersz, a w załączniku i GIS liczą się ze szkoleniami i wizytacjami.
  konferencja: rule("Konferencja", "szkolenie", { annexLabel: "Szkolenie" }),
  narada: rule("Narada", "szkolenie"),
  wizytacja: rule("Wizytacja", "wizytacja", { register: "wizytacje" }),
  kontrola: rule("Kontrola", "wizytacja", { annexLabel: "Wizytacja", register: "wizytacje" }),
  konkurs: rule("Konkurs (quiz)", "konkurs"),
  happening: rule("Happening (przemarsz, gra, event)", "event"),
  stoisko: rule("Stoisko edukacyjno-informacyjne", "event"),
  dystrybucja: rule("Dystrybucja", "dystrybucja", { distribution: true }),
  publikacja_x: publication("Publikacja media (Portal X)", "social-media"),
  publikacja_fb: publication("Publikacja media (Facebook)", "social-media"),
  publikacja_strona: publication("Publikacja media (Strona)", "publikacja-strona"),
  publikacja_inna: publication("Publikacja w mediach", "social-media", { annexLabel: null }),
  wywiad: rule("Wywiad do mediów", "other"),
  pismo: rule("Pismo (list intencyjny)", "other"),
  sprawozdanie: rule("Sprawozdanie (z programu, miernik, tytoń)", "other"),
  inne: rule("Inna forma", "other", { annexLabel: null }),
};

/** Kolejność ma znaczenie: pierwszy pasujący wzorzec wygrywa. Tekst jest bez wielkich liter i polskich znaków. */
const NAME_MATCHERS: ReadonlyArray<[RegExp, FormKind]> = [
  [/publikacja_x|portal x\b|twitter|tweet/, "publikacja_x"],
  [/facebook|\bfb\b|publikacja_fb|\bmeta\b/, "publikacja_fb"],
  [/publikacja_strona|\bstrona\b|gov\.pl|portal|publikacja internetowa/, "publikacja_strona"],
  [/wywiad/, "wywiad"],
  [/publikac|social medi|instagram/, "publikacja_inna"],
  [/stoisko|punkt informacyjny/, "stoisko"],
  [/prelekcj|warsztat|pogadank|zajecia/, "prelekcja"],
  [/wyklad/, "wyklad"],
  [/dystrybucj|rozdawnictwo|rozdzielnik/, "dystrybucja"],
  [/konkurs|quiz|olimpiad|turniej/, "konkurs"],
  [/^pismo|list intencyjny|korespondencja/, "pismo"],
  [/rozmowa|instruktaz/, "rozmowa"],
  [/sprawozdanie|miernik|raport/, "sprawozdanie"],
  [/happening|przemarsz|festyn|event/, "happening"],
  [/szkoleni/, "szkolenie"],
  [/narada/, "narada"],
  [/wizytacj/, "wizytacja"],
  [/kontrol/, "kontrola"],
  [/konferencj/, "konferencja"],
  [/artykul|\bpost(y)?\b|prasa|prasow/, "publikacja_inna"],
];

/** Dodatkowe wskazówki w tytule działania, które nie ma wpisanej formy. */
const TITLE_MATCHERS: ReadonlyArray<[RegExp, FormKind]> = [
  [/#/, "publikacja_x"],
  [/artykul|strona www/, "publikacja_strona"],
  [/ulot|broszur/, "dystrybucja"],
];

const plain = (text: string) =>
  text.trim().toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const match = (text: string, matchers: ReadonlyArray<[RegExp, FormKind]>): FormKind =>
  matchers.find(([pattern]) => pattern.test(text))?.[1] ?? "inne";

export function isFormKind(value: unknown): value is FormKind {
  return typeof value === "string" && (FORM_KIND_IDS as readonly string[]).includes(value);
}

/**
 * Rodzaj odgadnięty z nazwy. Służy tylko do podpowiedzi w słowniku, jednorazowego uzupełnienia bazy
 * i do starych wpisów, których nazwy nie ma w słowniku.
 */
export function inferFormKind(name: string | null | undefined): FormKind {
  return match(plain(name ?? ""), NAME_MATCHERS);
}

/** Rodzaj działania bez wpisanej formy – z tytułu, a gdy nic nie mówi, z tematyki. */
export function inferFormKindFromTitle(title?: string | null, topic?: string | null): FormKind {
  for (const text of [title, topic]) {
    const kind = match(plain(text ?? ""), [...NAME_MATCHERS.slice(0, 3), ...TITLE_MATCHERS, ...NAME_MATCHERS.slice(3)]);
    if (kind !== "inne") return kind;
  }
  return "inne";
}
