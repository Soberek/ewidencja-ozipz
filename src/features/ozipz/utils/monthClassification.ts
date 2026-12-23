import type { GisCategory } from "../types/ozipz.types";

/**
 * Klasyfikacja obowiązująca w dniu zamknięcia miesiąca: symbole JRWA programów oraz rodzaj i obszar GIS symboli.
 * Sprawozdania za zamknięty miesiąc czytają ją zamiast bieżących słowników, więc zmiany na kolejny rok
 * (nowy symbol programu, inny rodzaj, inny obszar GIS) nie przeliczają wstecz lat już sprawozdanych.
 */
export interface MonthClassification {
  /** Identyfikator programu → symbol JRWA. */
  programs: Record<string, string>;
  /** Symbol JRWA → rodzaj i obszar GIS. */
  symbols: Record<string, { kind: "PROGRAMOWE" | "NIEPROGRAMOWE" | null; gis: GisCategory | null }>;
}

export type MonthClassifications = Record<string, MonthClassification>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Uszkodzony albo pusty zapis = brak zamrożenia (miesiąc liczony według bieżących słowników). */
export function parseMonthClassification(raw: string | null | undefined): MonthClassification | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.programs) || !isRecord(parsed.symbols)) return null;
    return parsed as unknown as MonthClassification;
  } catch {
    return null;
  }
}
