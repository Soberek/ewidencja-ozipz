// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { initTables, SqliteDatabaseService } from "./sqlite-service";
import { migrateDatabase, SCHEMA_SQL } from "./sqlite-migrations";
import { OzipzDbService } from "./client";
import type { ISqlDatabase } from "./types";
import type { OzipzAction, OzipzDictionaryItem } from "../features/ozipz/types/ozipz.types";
import { useOzipzDbStore } from "../features/ozipz/store/useOzipzDbStore";
import {
  formLabelForKind, isPublicationForm, resolveActivityFormLabel, resolveAnnexFormLabel, resolveGisForm,
} from "../features/ozipz/utils/actionForms";
import { parseRegisterMappings, resolveActionRegisters } from "../features/ozipz/utils/registerConfig";

let raw: DatabaseSync;
let db: ISqlDatabase;
let service: SqliteDatabaseService;
const originalService = { ...OzipzDbService };
const initialDictionary = useOzipzDbStore.getState().dictionaryItems;
const store = () => useOzipzDbStore.getState();
const action = (extra: Partial<OzipzAction> = {}): Omit<OzipzAction, "id" | "createdAt" | "updatedAt"> => ({
  title: "Działanie", actionType: "Lekcja", date: "2026-09-10", facilityName: "SP1", municipality: "Myślibórz",
  topic: "", audienceGroup: "Uczniowie - 20", participantsCount: 20, leadEducator: "Jan A", ezdStatus: "do_ezd",
  status: "wykonane", materialsDistributedCount: 0, ...extra,
});
const form = (code: string, label: string, extra: Partial<OzipzDictionaryItem> = {}) =>
  ({ dictType: "activityType", code, label, isSystem: false, ...extra }) as Omit<OzipzDictionaryItem, "id" | "createdAt" | "updatedAt">;
const closeMonth = (month: string) => raw.exec(`INSERT INTO ozipz_closed_months (month_key, closed_at) VALUES ('${month}', '2026-10-01')`);

beforeEach(async () => {
  raw = new DatabaseSync(":memory:");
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
  useOzipzDbStore.setState({ dictionaryItems: initialDictionary, actions: [] });
  raw.close();
});

describe("rodzaj formy decyduje o sprawozdaniach, nazwa jest etykietą", () => {
  it("liczy formę o dowolnej nazwie według jej rodzaju i pozwala ją przemianować", async () => {
    const item = await store().addDictionaryItem(form("lekcja", "Lekcja", { formKind: "prelekcja" }));
    await store().addAction(action());
    expect(resolveAnnexFormLabel(store().actions[0])).toBe("Prelekcja (warsztat)");
    expect(resolveActivityFormLabel(store().actions[0])).toBe("Prelekcja (warsztat)");
    expect(resolveGisForm(store().actions[0])).toBe("prelekcja");

    // Nazwa sugeruje kontrolę, rodzaj mówi co innego.
    await store().updateDictionaryItem(item.id, { label: "Kontrola wiedzy" });
    expect(store().actions[0]).toMatchObject({ actionType: "Kontrola wiedzy", actionTypeId: item.id });
    expect(resolveGisForm(store().actions[0])).toBe("prelekcja");
    expect(resolveActionRegisters({ action: store().actions[0] })).toEqual(["informacje"]);

    await store().updateDictionaryItem(item.id, { formKind: "publikacja_fb" });
    expect((await service.getDictionaryItems()).find((d) => d.id === item.id)?.formKind).toBe("publikacja_fb");
    expect(isPublicationForm(store().actions[0])).toBe(true);
    expect(resolveActionRegisters({ action: store().actions[0] })).toEqual(["publikacje"]);
  });

  it("kontrola i konferencja: łączone w załączniku i GIS, osobno w rozpisce", async () => {
    expect([resolveAnnexFormLabel("Kontrola"), resolveGisForm("Kontrola"), resolveActivityFormLabel("Kontrola")]).toEqual(["Wizytacja", "wizytacja", "Kontrola"]);
    expect([resolveAnnexFormLabel("Konferencja"), resolveGisForm("Konferencja"), resolveActivityFormLabel("Konferencja")]).toEqual(["Szkolenie", "szkolenie", "Konferencja"]);
  });

  it("forma bez podanego rodzaju dostaje go z nazwy, a wpisy automatyczne biorą bieżącą nazwę ze słownika", async () => {
    await store().addDictionaryItem(form("wydanie", "Wydanie materiałów", { formKind: "dystrybucja" }));
    const guessed = await store().addDictionaryItem(form("wyklad", "Wykład"));
    expect(guessed.formKind).toBe("wyklad");
    expect(formLabelForKind("dystrybucja", store().dictionaryItems)).toBe("Wydanie materiałów");
    expect(formLabelForKind("publikacja_x", store().dictionaryItems)).toBe("Publikacja media (Portal X)");
  });
});

describe("działanie wskazuje formę po identyfikatorze", () => {
  it("ustawia powiązanie przy zapisie i zmienia je razem z formą", async () => {
    const lesson = await store().addDictionaryItem(form("lekcja", "Lekcja", { formKind: "prelekcja" }));
    const visit = await store().addDictionaryItem(form("wizyta", "Wizyta", { formKind: "wizytacja" }));
    const created = await store().addAction(action());
    expect(created.actionTypeId).toBe(lesson.id);

    // Formularz przekazuje samą nazwę; stary identyfikator z magazynu nie może zostać.
    await store().updateAction(created.id, { ...store().actions[0], actionType: "Wizyta" });
    expect(store().actions[0].actionTypeId).toBe(visit.id);
    expect((await service.getActions())[0].actionTypeId).toBe(visit.id);

    await store().updateAction(created.id, { ...store().actions[0], actionType: "Spoza słownika" });
    expect(store().actions[0].actionTypeId).toBeUndefined();
    expect((await service.getActions())[0].actionTypeId).toBeUndefined();
  });

  it("zamknięty miesiąc zachowuje nazwę, ale nadal liczy się według swojej formy", async () => {
    const lesson = await store().addDictionaryItem(form("lekcja", "Lekcja", { formKind: "prelekcja" }));
    await store().saveRegisterMappings([{ activityType: "lekcja", registers: ["wizytacje"] }]);
    await store().addAction(action());
    closeMonth("2026-09");
    await store().updateDictionaryItem(lesson.id, { label: "Zajęcia o zdrowiu" });

    const closed = store().actions[0];
    expect(closed).toMatchObject({ actionType: "Lekcja", actionTypeId: lesson.id });
    expect(resolveGisForm(closed)).toBe("prelekcja");
    expect(resolveActionRegisters({ action: closed, mappings: parseRegisterMappings(store().dictionaryItems) })).toEqual(["wizytacje"]);
    await expect(service.deleteDictionaryItem(lesson.id)).rejects.toThrow(/zamkniętego miesiąca/);
  });

  it("zmiana kodu typu materiału obejmuje dystrybucję bez pozycji katalogu", async () => {
    const type = await store().addDictionaryItem({ dictType: "materialType", code: "ulotka", label: "Ulotka", isSystem: false });
    raw.exec("INSERT INTO ozipz_distributions (id, material_title, material_type, recipient_name, municipality, quantity, distribution_date, assigned_educator, purpose, created_at, updated_at) VALUES ('d1', 'X', 'ulotka', 'SP1', 'Myślibórz', 1, '2026-09-10', 'Jan', '', '2026-01-01', '2026-01-01')");
    await store().updateDictionaryItem(type.id, { code: "ulotki" });
    expect((await service.getDistributions())[0].materialType).toBe("ulotki");
  });
});

describe("aktualizacja bazy do v19", () => {
  it("uzupełnia rodzaje i powiązania, także w zamkniętym miesiącu, bez zmiany zapisanych nazw", async () => {
    const old = new DatabaseSync(":memory:");
    try {
      // Prawdziwy układ v18: bez nowych kolumn, klucza i obiektów, które ich dotyczą.
      const v18 = SCHEMA_SQL.split("\n")
        .filter((line) => !/idx_actions_form|protect_closed_month_form_delete|TRIGGER IF NOT EXISTS sync_ozipz_dictionaries_labels/.test(line))
        .join("\n")
        .replace("action_type_id TEXT, ", "")
        .replace(", FOREIGN KEY (action_type_id) REFERENCES ozipz_dictionaries(id) ON DELETE SET NULL", "")
        .replace(/form_kind TEXT CHECK \(form_kind IN \([^)]*\)\), /, "");
      expect(v18).not.toMatch(/action_type_id|form_kind/);
      old.exec(v18);
      old.exec("PRAGMA user_version = 18");
      const dict = old.prepare("INSERT INTO ozipz_dictionaries (id, dict_type, code, label, is_system, created_at, updated_at) VALUES (?, 'activityType', ?, ?, 0, '2026-01-01', '2026-01-01')");
      dict.run("f1", "prelekcja", "Prelekcja (warsztat)");
      dict.run("f2", "spotkanie", "Spotkanie z uczniami");
      const act = old.prepare("INSERT INTO ozipz_actions (id, title, action_type, date, facility_name, municipality, topic, audience_group, lead_educator, created_at, updated_at) VALUES (?, 'T', ?, ?, 'SP1', 'M', '', 'U', 'Jan', '2026-01-01', '2026-01-01')");
      act.run("a1", "Prelekcja (warsztat)", "2026-09-10");
      act.run("a2", "prelekcja", "2026-03-10");
      act.run("a3", "Coś innego", "2026-09-10");
      old.exec("INSERT INTO ozipz_closed_months (month_key, closed_at) VALUES ('2026-03', '2026-04-01')");
      const adapter: ISqlDatabase = {
        async select<T>(sql: string, values: unknown[] = []) { return old.prepare(sql.replace(/\$\d+/g, "?")).all(...values as never[]) as T; },
        async execute(sql: string) { old.exec(sql); return {}; },
      };
      expect((await migrateDatabase(adapter)).migrated).toBe(true);
      expect(old.prepare("SELECT id, form_kind AS kind FROM ozipz_dictionaries ORDER BY id").all().map((r) => ({ ...r })))
        .toEqual([{ id: "f1", kind: "prelekcja" }, { id: "f2", kind: "inne" }]);
      expect(old.prepare("SELECT id, action_type AS name, action_type_id AS form FROM ozipz_actions ORDER BY id").all().map((r) => ({ ...r }))).toEqual([
        { id: "a1", name: "Prelekcja (warsztat)", form: "f1" },
        { id: "a2", name: "prelekcja", form: "f1" },
        { id: "a3", name: "Coś innego", form: null },
      ]);
      expect((await migrateDatabase(adapter)).migrated).toBe(false);
    } finally { old.close(); }
  });
});
