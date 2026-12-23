// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { initTables, SqliteDatabaseService } from "./sqlite-service";
import { OzipzDbService } from "./client";
import type { ISqlDatabase } from "./types";
import type { OzipzAction, OzipzDictionaryItem } from "../features/ozipz/types/ozipz.types";
import { useOzipzDbStore } from "../features/ozipz/store/useOzipzDbStore";
import { parseRegisterMappings, resolveActionRegisters } from "../features/ozipz/utils/registerConfig";

let raw: DatabaseSync;
let db: ISqlDatabase;
let service: SqliteDatabaseService;
const originalService = { ...OzipzDbService };
const store = () => useOzipzDbStore.getState();

const action = (extra: Partial<OzipzAction> = {}): Omit<OzipzAction, "id" | "createdAt" | "updatedAt"> => ({
  title: "Działanie", actionType: "Prelekcja (warsztat)", date: "2026-09-10", facilityName: "SP1", municipality: "Myślibórz",
  topic: "", audienceGroup: "Uczniowie - 20", participantsCount: 20, leadEducator: "Jan A", ezdStatus: "do_ezd",
  status: "wykonane", materialsDistributedCount: 0, ...extra,
});
const entry = (dictType: string, code: string, label: string, extra: Partial<OzipzDictionaryItem> = {}) =>
  ({ dictType, code, label, isSystem: false, ...extra }) as Omit<OzipzDictionaryItem, "id" | "createdAt" | "updatedAt">;

beforeEach(async () => {
  raw = new DatabaseSync(":memory:");
  // Tak samo jak serwer trybu przeglądarkowego: każdy $n zamieniany jest na kolejny „?”.
  db = {
    async select<T>(sql: string, values: unknown[] = []) { return raw.prepare(sql.replace(/\$\d+/g, "?")).all(...values as never[]) as T; },
    async execute(sql: string, values: unknown[] = []) {
      if (values.length) return raw.prepare(sql.replace(/\$\d+/g, "?")).run(...values as never[]);
      raw.exec(sql);
      return {};
    },
  };
  await initTables(db);
  service = new SqliteDatabaseService(db);
  const target = OzipzDbService as unknown as Record<string, unknown>;
  const source = service as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const key of Object.keys(originalService)) {
    if (typeof source[key] === "function") target[key] = (...args: unknown[]) => source[key](...args);
  }
  await store().loadAll();
});
afterEach(() => {
  Object.assign(OzipzDbService, originalService);
  raw.close();
});

describe("słowniki: zapis i odświeżanie danych", () => {
  it("zapisuje kategorię, znacznik pozycji systemowej i wyczyszczone pola", async () => {
    const item = await store().addDictionaryItem(entry("activityType", "x1", "Forma X", { description: "opis" }));
    await store().updateDictionaryItem(item.id, { dictType: "materialType", isSystem: true, description: undefined });

    const saved = (await service.getDictionaryItems()).find((d) => d.id === item.id);
    expect(saved).toMatchObject({ dictType: "materialType", isSystem: true, code: "x1", label: "Forma X" });
    expect(saved?.description).toBeFalsy();
  });

  it("po zmianie nazwy formy odświeża działania, a ich edycja nie przywraca starej nazwy", async () => {
    const form = await store().addDictionaryItem(entry("activityType", "prelekcja", "Prelekcja (warsztat)"));
    const created = await store().addAction(action());
    await store().updateDictionaryItem(form.id, { label: "Prelekcja" });
    expect(store().actions[0].actionType).toBe("Prelekcja");

    await store().updateAction(created.id, { ...store().actions[0], notes: "edycja" });
    expect((await service.getActions())[0]).toMatchObject({ actionType: "Prelekcja", notes: "edycja" });
  });

  it("odświeża prowadzącego i znak sprawy w działaniach", async () => {
    const person = await store().addStaff({ fullName: "Jan A", role: "", active: true, phone: "", email: "" });
    const jrwaCase = await store().addJrwaCase({
      section: "OZiPZ", jrwaSymbol: "966.1", caseNumber: 1, year: 2026, fullCaseSign: "OZiPZ.966.1.1.2026",
      title: "Sprawa", status: "w_toku", assignedEducator: "",
    });
    await store().addAction(action({ jrwaSign: "OZiPZ.966.1.1.2026", jrwaCaseId: jrwaCase.id }));
    await store().updateStaff(person.id, { fullName: "Jan B" });
    await store().updateJrwaCase(jrwaCase.id, { caseNumber: 2, fullCaseSign: "OZiPZ.966.1.2.2026" });
    expect(store().actions[0]).toMatchObject({ leadEducator: "Jan B", jrwaSign: "OZiPZ.966.1.2.2026" });
  });

  it("konfiguracja rejestrów działa dla nazwy formy i przetrwa zmianę jej kodu", async () => {
    const form = await store().addDictionaryItem(entry("activityType", "prelekcja", "Prelekcja (warsztat)"));
    await store().saveRegisterMappings([{ activityType: "prelekcja", registers: ["wizytacje"] }]);
    const registers = () => resolveActionRegisters({
      action: { ...action(), id: "a1" }, mappings: parseRegisterMappings(store().dictionaryItems),
    });
    expect(registers()).toEqual(["wizytacje"]);
    await store().updateDictionaryItem(form.id, { code: "prelekcja_nowa" });
    expect(registers()).toEqual(["wizytacje"]);
  });

  it("raz uzupełnia skrócone nazwy form z wcześniejszych wersji, bez zamkniętych miesięcy", async () => {
    await service.addDictionaryItem(entry("activityType", "prelekcja", "Prelekcja (warsztat)"));
    await service.addAction(action({ actionType: "Prelekcja" }));
    await service.addAction(action({ actionType: "Prelekcja", date: "2026-08-10" }));
    await service.setMonthClosed("2026-08", true);
    raw.exec("DELETE FROM ozipz_meta WHERE key = 'action_type_labels_v1'");
    await initTables(db);
    expect((await service.getActions()).map((a) => a.actionType)).toEqual(["Prelekcja (warsztat)", "Prelekcja"]);
  });
});
