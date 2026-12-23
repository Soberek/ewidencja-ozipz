import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { OzipzAction } from "../../../types/ozipz.types";
import { useRegisterFiltering } from "./useRegisterFiltering";

const actions = [
  { id: "wakacje", title: "Bezpieczne wakacje", date: "2026-07-01", jrwaSign: "OZiPZ.966.14.3.2026" },
  { id: "tyton", title: "Profilaktyka tytoniowa", date: "2026-05-01", jrwaSign: "OZiPZ.966.1.14.2026" },
] as OzipzAction[];

function run(filters: { year?: string; jrwa?: string; search?: string }) {
  return renderHook(() => useRegisterFiltering({
    allRegisterActions: { informacje: actions, publikacje: [], wizytacje: [] },
    year: "", month: "", jrwa: "", educator: "", search: "", ...filters,
  })).result.current;
}
const ids = (filters: Parameters<typeof run>[0]) => run(filters).filteredInformacje.map((a) => a.id);

describe("useRegisterFiltering", () => {
  it("wyszukuje także w działaniach ze znakiem sprawy", () => {
    expect(ids({ search: "zzzz" })).toEqual([]);
    expect(ids({ search: " tytoniowa " })).toEqual(["tyton"]);
    expect(ids({ search: "966.14.3" })).toEqual(["wakacje"]);
  });

  it("dopasowuje cały symbol JRWA", () => {
    expect(ids({ jrwa: "966.1" })).toEqual(["tyton"]);
    expect(ids({ jrwa: "966.14" })).toEqual(["wakacje"]);
  });

  it("nie traktuje bieżącego roku jako filtra", () => {
    expect(run({ year: String(new Date().getFullYear()) }).isFiltered).toBe(false);
    expect(run({ year: "" }).isFiltered).toBe(true);
  });
});
