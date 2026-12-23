// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { initTables, SqliteDatabaseService } from "./sqlite-service";
import type { ISqlDatabase } from "./types";
import type { OzipzAction, OzipzDictionaryItem, OzipzProgram } from "../features/ozipz/types/ozipz.types";
import { useOzipzDbStore } from "../features/ozipz/store/useOzipzDbStore";
import { isProgramAction, resolveReportingJrwaSymbol } from "../features/ozipz/utils/calculators/jrwaClassification";
import { buildJrwaGisCategoryMap, resolveActionGisCategory } from "../features/ozipz/utils/gis/gisCategories";
import { buildReportAnnexRows } from "../features/ozipz/utils/annex/annexAggregation";
import { generateNextJrwaSign } from "../features/ozipz/utils/jrwaNumberingUtils";
import { INFORMACJE_OFFICIAL_FOOTER, informacjeFooterForYear, yearsWithActions } from "../features/ozipz/utils/registerConfig";
import { isVacationAction } from "../features/ozipz/utils/vacationReporting";

let raw: DatabaseSync;
let service: SqliteDatabaseService;
let db: ISqlDatabase;
const initial = useOzipzDbStore.getState();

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
});
afterEach(() => { raw.close(); useOzipzDbStore.setState(initial, true); });

const load = async () => useOzipzDbStore.setState({
  dictionaryItems: await service.getDictionaryItems(), programs: await service.getPrograms(),
  actions: await service.getActions(), monthClassifications: await service.getMonthClassifications(),
});
const jrwa = (code: string, label: string, kind: string, gisCategory: string) =>
  service.addDictionaryItem({ dictType: "jrwaSymbol", code, label, kind, gisCategory, isSystem: false } as never);
const lecture = (date: string, programId: string) => service.addAction({
  title: "Prelekcja", actionType: "Prelekcja", date, facilityName: "SP1", municipality: "Myślibórz", topic: "", audienceGroup: "", programId, programName: "Senior",
  participantsCount: 20, leadEducator: "Jan", ezdStatus: "do_ezd", status: "wykonane", materialsDistributedCount: 0,
});
const classify = (action: OzipzAction) => {
  const gis = resolveActionGisCategory(action, buildJrwaGisCategoryMap(useOzipzDbStore.getState().dictionaryItems));
  return [resolveReportingJrwaSymbol(action), isProgramAction(action), gis.category];
};

describe("zmiana słowników na nowy rok", () => {
  it("nie przelicza zamkniętego roku; otwarte miesiące liczą się według nowych ustawień", async () => {
    const old = await jrwa("966.15", "Seniorzy", "PROGRAMOWE", "inne");
    await jrwa("966.19", "Senior w roli głównej", "NIEPROGRAMOWE", "otylosc");
    const program = await service.addProgram({ name: "Senior", code: "S", editionYear: "2026/2027", jrwaSymbol: "966.15", targetAudience: "", description: "", status: "aktywny" } as never);
    await lecture("2026-12-10", program.id);
    await lecture("2027-01-12", program.id);
    await service.setMonthClosed("2026-12", true);

    await service.updateProgram(program.id, { jrwaSymbol: "966.19" });
    await service.updateDictionaryItem(old.id, { kind: "NIEPROGRAMOWE" } as never);
    await load();
    const [january, december] = useOzipzDbStore.getState().actions;
    expect(classify(december)).toEqual(["966.15", true, "inne"]);
    expect(classify(january)).toEqual(["966.19", false, "otylosc"]);
    expect(buildReportAnnexRows([december])[0]).toMatchObject({ kind: "programowe", jrwa: "966.15" });

    await service.setMonthClosed("2026-12", false);
    await load();
    expect(classify(december)).toEqual(["966.19", false, "otylosc"]);
  });

  it("miesiące zamknięte przed aktualizacją dostają klasyfikację z dnia aktualizacji", async () => {
    await jrwa("966.1", "Trzymaj Formę", "PROGRAMOWE", "otylosc");
    raw.exec("INSERT INTO ozipz_closed_months (month_key, closed_at) VALUES ('2026-10', '2026-11-05'); PRAGMA user_version = 19;");
    await initTables(db);
    expect((await service.getMonthClassifications())["2026-10"].symbols["966.1"]).toEqual({ kind: "PROGRAMOWE", gis: "otylosc" });
  });

  it("pusta baza też pozwala zamknąć miesiąc", async () => {
    await service.setMonthClosed("2027-01", true);
    expect(await service.getMonthClassifications()).toEqual({ "2027-01": { programs: {}, symbols: {} } });
  });
});

describe("rejestry i generatory w kolejnych latach", () => {
  it("lista lat obejmuje wszystkie lata z działaniami, nie tylko pięć ostatnich", () => {
    expect(yearsWithActions([{ date: "2026-05-01" }, { date: "2028-05-01" }, { date: "" }], 2034)).toEqual(["2034", "2028", "2026"]);
  });

  it("nowa podstawa urzędowa obowiązuje od wskazanego roku, starsze rejestry zachowują poprzednią", () => {
    const item = (code: string, label: string) => ({ id: code, dictType: "register_footer", code, label }) as OzipzDictionaryItem;
    const items = [item("2030", "pismo C"), item("2027", "pismo B")];
    expect([2026, 2027, 2029, 2031].map((year) => informacjeFooterForYear(items, year))).toEqual([INFORMACJE_OFFICIAL_FOOTER, "pismo B", "pismo B", "pismo C"]);
  });

  it.each([2027, 2031, 2040])("numeracja w %i zaczyna się od 1 i nie zatrzymuje po 999 sprawach", (year) => {
    const next = (actions: Partial<OzipzAction>[]) => generateNextJrwaSign({ symbol: "966.1", year, actions: actions as OzipzAction[] });
    expect(next([{ jrwaSign: `OZiPZ.966.1.44.${year - 1}`, izrzSign: `200/${year - 1}` }])).toMatchObject({ fullCaseSign: `OZiPZ.966.1.1.${year}`, izrzSign: `1/${year}` });
    expect(next([{ jrwaSign: `OZiPZ.966.1.999.${year}` }, { jrwaSign: `OZiPZ.966.1.1000.${year}` }]).caseNumber).toBe(1001);
  });

  it("raport wakacyjny rozpoznaje nowy symbol akcji ze słownika i nadal czyta stary", async () => {
    await jrwa("970.2", "Bezpieczne Wakacje i Ferie", "NIEPROGRAMOWE", "inne");
    await jrwa("966.1", "Trzymaj Formę", "PROGRAMOWE", "otylosc");
    await load();
    useOzipzDbStore.setState({ programs: [] as OzipzProgram[] });
    expect(isVacationAction({ jrwaSign: "OZiPZ.970.2.3.2028" })).toBe(true);
    expect(isVacationAction({ jrwaSign: "OZiPZ.966.14.3.2026" })).toBe(true);
    expect(isVacationAction({ jrwaSign: "OZiPZ.966.1.3.2028", title: "Bezpieczne wakacje" })).toBe(false);
    expect(isVacationAction({ jrwaSign: "OZiPZ.971.4.3.2028", title: "Bezpieczne wakacje" })).toBe(false);
  });
});
