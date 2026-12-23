// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { initTables, SqliteDatabaseService } from "./sqlite-service";
import type { ISqlDatabase } from "./types";
import type { OzipzDictionaryItem, OzipzJrwaCase } from "../features/ozipz/types/ozipz.types";
import { formatAudienceString, parseAudienceGroups } from "../features/ozipz/components/actions/editor/audienceUtils";
import { mapToStandardGroups } from "../features/ozipz/utils/gis/gisClassification";
import { RECIPIENT_GROUP_CATALOG, isAdultRecipient } from "../features/ozipz/utils/recipientGroupCatalog";
import { audienceRecipientGroupIds, linkAudienceGroups, orderedRecipientGroups } from "../features/ozipz/utils/recipientGroups";
import { generateNextJrwaSign } from "../features/ozipz/utils/jrwaNumberingUtils";

let raw: DatabaseSync;
let db: ISqlDatabase;
let service: SqliteDatabaseService;
beforeEach(() => {
  raw = new DatabaseSync(":memory:");
  db = {
    async select<T>(sql: string, values: unknown[] = []) { return raw.prepare(sql.replace(/\$\d+/g, "?")).all(...values as never[]) as T; },
    async execute(sql: string, values: unknown[] = []) {
      if (values.length) return raw.prepare(sql.replace(/\$\d+/g, "?")).run(...values as never[]);
      raw.exec(sql);
      return {};
    },
  };
  service = new SqliteDatabaseService(db);
});
afterEach(() => raw.close());
const groups = async () => (await service.getDictionaryItems()).filter((d) => d.dictType === "recipientGroup");
const action = {
  title: "Prelekcja", actionType: "Prelekcja", date: "2027-01-12", facilityName: "SP1", municipality: "Myślibórz", topic: "",
  participantsCount: 27, leadEducator: "Jan", ezdStatus: "do_ezd", status: "wykonane", materialsDistributedCount: 0,
};

describe("katalog grup odbiorców", () => {
  it("ma unikalne kody i nazwy, które nie psują zapisu odbiorców", () => {
    expect(new Set(RECIPIENT_GROUP_CATALOG.map((g) => g.code)).size).toBe(RECIPIENT_GROUP_CATALOG.length);
    expect(new Set(RECIPIENT_GROUP_CATALOG.map((g) => g.label.toLocaleLowerCase("pl"))).size).toBe(RECIPIENT_GROUP_CATALOG.length);
    for (const group of RECIPIENT_GROUP_CATALOG) expect(group.label).not.toMatch(/[,;:()\d]| [-–] /);
  });

  it("każda grupa wraca z zapisu działania do tej samej pozycji i trafia do swojej grupy GIS", () => {
    const dictionary = RECIPIENT_GROUP_CATALOG.map((g) => ({ id: g.code, code: g.code, label: g.label }));
    for (const group of RECIPIENT_GROUP_CATALOG) {
      const text = formatAudienceString([{ id: "g", name: "Grupa 1", items: [
        { id: "a", name: group.label, count: 25, ageFrom: 7, ageTo: 9 }, { id: "b", name: "Opiekunowie", count: 2, ageFrom: null, ageTo: null },
      ] }]);
      const linked = linkAudienceGroups(parseAudienceGroups(text, 27), dictionary);
      expect(audienceRecipientGroupIds(linked)[0]).toBe(group.code);
      expect(linked[0].items.map((item) => item.count)).toEqual([25, 2]);
      expect(mapToStandardGroups([`${group.label} - 25`])).toEqual([group.gis]);
    }
    expect(isAdultRecipient("Pacjenci")).toBe(true);
    expect(isAdultRecipient("Uczniowie szkół ponadpodstawowych")).toBe(false);
  });

  it("stara grupa z wiekiem w nazwie pozostaje rozpoznana po odczycie działania", () => {
    const dictionary = [{ id: "d1", code: "przedszkolaki", label: "Dzieci przedszkolne (3-6 lat)" }];
    const linked = linkAudienceGroups(parseAudienceGroups("Dzieci przedszkolne (3-6 lat) - 20", 20), dictionary);
    expect(linked[0].items[0]).toMatchObject({ recipientGroupId: "d1", count: 20 });
    expect(formatAudienceString(linked)).toBe("Dzieci przedszkolne (3-6 lat) - 20");
    expect(linkAudienceGroups(parseAudienceGroups("Dzieci przedszkolne (4-5 lat) - 20", 20), dictionary)[0].items[0].recipientGroupId).toBeUndefined();
  });
});

describe("katalog w bazie", () => {
  it("jest w nowej bazie, nie powiela się i nie nadpisuje istniejących grup", async () => {
    await initTables(db);
    expect(await groups()).toHaveLength(RECIPIENT_GROUP_CATALOG.length);

    raw.exec("DELETE FROM ozipz_dictionaries WHERE code IN ('seniorzy', 'opiekunowie')");
    const insert = raw.prepare("INSERT INTO ozipz_dictionaries (id, dict_type, code, label, is_system, created_at, updated_at) VALUES (?, 'recipientGroup', ?, ?, 0, '2026-01-01', '2026-01-01')");
    insert.run("old1", "seniorzy", "Seniorzy (UTW, Domy Seniora, Kluby)");
    insert.run("old2", "opiekun_grupy", "OPIEKUNOWIE");
    await initTables(db);
    await initTables(db);
    const items = await groups();
    expect(items).toHaveLength(RECIPIENT_GROUP_CATALOG.length);
    expect(items.find((d) => d.code === "seniorzy")).toMatchObject({ id: "old1", label: "Seniorzy (UTW, Domy Seniora, Kluby)" });
  });

  it("grupy są stałe: działanie wskazuje je po identyfikatorze, a nazwy ani istnienia nie da się zmienić", async () => {
    await initTables(db);
    const group = (await groups()).find((d) => d.code === "uczniowie_klas_1_3")!;
    await service.addAction({ ...action, audienceGroup: `${group.label} - 27`, recipientGroupIds: [group.id] });
    expect((await service.getActions())[0].recipientGroupIds).toEqual(["rg_uczniowie_klas_1_3"]);

    const unused = (await groups()).find((d) => d.code === "grzybiarze")!;
    await expect(service.updateDictionaryItem(unused.id, { label: "Inna nazwa" })).rejects.toThrow(/stała grupa/);
    await service.updateDictionaryItem(unused.id, { description: "nowy opis" });
    await service.deleteDictionaryItem(unused.id);
    expect((await groups()).find((d) => d.id === unused.id)).toMatchObject({ label: "Grzybiarze", description: "nowy opis" });
  });
});

it("lista wyboru: najczęściej używane na górze, potem kategorie katalogu, własne na końcu", () => {
  const item = (id: string, code: string, label: string) => ({ id, dictType: "recipientGroup", code, label, isSystem: true, createdAt: "", updatedAt: "" }) as OzipzDictionaryItem;
  const list = orderedRecipientGroups(
    [item("x", "wlasna", "Własna"), item("s", "seniorzy", "Seniorzy"), item("d", "dzieci", "Dzieci"), item("o", "opiekunowie", "Opiekunowie")],
    new Map([["o", 5]])
  );
  expect(list.map(({ item: g, category }) => [g.label, category])).toEqual([
    ["Opiekunowie", "Najczęściej używane"], ["Dzieci", "Dzieci"], ["Seniorzy", "Seniorzy"], ["Własna", "Pozostałe grupy ze słownika"],
  ]);
});

it("rok 2027 zaczyna numerację spraw i IZRZ od 1", () => {
  const cases = [{ id: "c", section: "OZiPZ", jrwaSymbol: "966.1", caseNumber: 14, year: 2026, fullCaseSign: "OZiPZ.966.1.14.2026" }] as OzipzJrwaCase[];
  const actions = [{ ...action, id: "a", date: "2026-12-20", audienceGroup: "", izrzSign: "120/2026", jrwaSign: "OZiPZ.966.1.14.2026", createdAt: "", updatedAt: "" }];
  expect(generateNextJrwaSign({ symbol: "966.1", year: 2027, actions, jrwaCases: cases })).toMatchObject({ fullCaseSign: "OZiPZ.966.1.1.2027", izrzSign: "1/2027" });
});
