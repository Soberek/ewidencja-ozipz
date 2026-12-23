// @vitest-environment node
/**
 * Narzędzie VoiceDock na tymczasowej bazie: odczyt nie zmienia pliku, zapis tylko z kodem z podglądu,
 * z blokadą aplikacji wstrzymującą zapis, kopią zapasową i walidacją aplikacji.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { SqliteDatabaseService, initTables } from "../../src/db/sqlite-service";
import { SCHEMA_VERSION } from "../../src/db/sqlite-migrations";
import { adapt, activeLock, hydrateStore, lockPath, openForRead, withWriteAccess, CliError } from "./database";
import { previewAction, saveAction, type ActionRequest } from "./actions";
import { reportSummary, reportMetric, reportGis, reportPlan, reportCampaign } from "./reports";
import { parseMonths } from "./period";

let dir: string;
let dbPath: string;

const sha = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

async function seed(file: string) {
  const raw = new DatabaseSync(file);
  const db = adapt(raw);
  await initTables(db, { journalMode: "DELETE" });
  const s = new SqliteDatabaseService(db);
  const facility = { type: "szkoła podstawowa", address: "ul. Szkolna 1", postalCode: "74-320", county: "myśliborski", leadingAuthority: "Gmina", isComplex: false };
  await s.addFacility({ ...facility, name: "Szkoła Podstawowa nr 4 im. Henryka Sienkiewicza w Barlinku", municipality: "Barlinek", city: "Barlinek" } as never);
  await s.addFacility({ ...facility, name: "Szkoła Podstawowa nr 1 w Myśliborzu", municipality: "Myślibórz", city: "Myślibórz" } as never);
  await s.addProgram({ name: "Trzymaj Formę", code: "TF", editionYear: "2026/2027", jrwaSymbol: "966.1", targetAudience: "uczniowie", description: "", status: "aktywny" } as never);
  await s.addDictionaryItem({ dictType: "jrwaSymbol", code: "966.1", label: "Trzymaj Formę", kind: "PROGRAMOWE" } as never);
  await s.addDictionaryItem({ dictType: "recipientGroup", code: "kadra", label: "Kadra pedagogiczna i koordynatorzy" } as never);
  await s.addDictionaryItem({ dictType: "activityType", code: "prelekcja", label: "Prelekcja (warsztat)" } as never);
  await s.addDictionaryItem({ dictType: "activityType", code: "dystrybucja", label: "Dystrybucja" } as never);
  await s.addMaterial({ title: "Znamię! Znam je? Co musisz wiedzieć o czerniaku skóry", materialType: "ulotka", topic: "nowotwory", publisher: "GIS" } as never);
  await s.addStaff({ fullName: "Jan Edukator", role: "edukator", active: true } as never);
  raw.close();
}

const lecture: ActionRequest = {
  data: "2026-10-15",
  forma: "prelekcja",
  placowka: "SP 4 Barlinek",
  program: "trzymaj forme",
  odbiorcy: [
    { grupa: "uczniowie podstawowych", liczba: 25, wiekOd: 10, wiekDo: 11 },
    { grupa: "nauczyciele", liczba: 2 },
  ],
};

async function preview(req: ActionRequest) {
  const opened = await openForRead(dbPath);
  try {
    const service = new SqliteDatabaseService(opened.db);
    await hydrateStore(service);
    return await previewAction(service, req);
  } finally {
    opened.close();
  }
}

async function save(req: ActionRequest, code: string) {
  return withWriteAccess(dbPath, async (db) => {
    const service = new SqliteDatabaseService(db);
    await hydrateStore(service);
    const p = await previewAction(service, req);
    if (p.problems.length) throw new CliError(p.problems.join("; "), 3);
    if (p.code !== code) throw new CliError("kod nieaktualny", 3);
    return saveAction(service, p);
  });
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ozipz-vd-test-"));
  dbPath = path.join(dir, "ozipz.db");
  await seed(dbPath);
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("okres sprawozdania", () => {
  it("rozumie miesiące, kwartały i półrocza", () => {
    expect(parseMonths("10", 2026)).toEqual([10]);
    expect(parseMonths("1-3", 2026)).toEqual([1, 2, 3]);
    expect(parseMonths("kwartal 4", 2026)).toEqual([10, 11, 12]);
    expect(parseMonths("q2", 2026)).toEqual([4, 5, 6]);
    expect(parseMonths("polrocze 2", 2026)).toEqual([7, 8, 9, 10, 11, 12]);
    expect(parseMonths(undefined, 2020)).toHaveLength(12);
    expect(() => parseMonths("abc", 2026)).toThrow(CliError);
  });
});

describe("odczyt", () => {
  it("nie zmienia pliku bazy (bieżący schemat)", async () => {
    const before = sha(dbPath);
    const opened = await openForRead(dbPath);
    expect(opened.snapshot).toBe(false);
    await reportSummary(new SqliteDatabaseService(opened.db), { year: 2026, months: [10] });
    opened.close();
    expect(sha(dbPath)).toBe(before);
  });

  it("starszy schemat: liczy na migawce, plik nietknięty, zapis odmówiony", async () => {
    const raw = new DatabaseSync(dbPath);
    raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION - 1}`);
    raw.close();
    const before = sha(dbPath);
    const opened = await openForRead(dbPath);
    expect(opened.snapshot).toBe(true);
    expect(opened.sourceVersion).toBe(SCHEMA_VERSION - 1);
    opened.close();
    expect(sha(dbPath)).toBe(before);
    await expect(save(lecture, "x")).rejects.toMatchObject({ code: 4 });
    expect(sha(dbPath)).toBe(before);
  });
});

describe("dodawanie działania", () => {
  it("podgląd rozwiązuje skróty i słowniki według zasad formularza", async () => {
    const p = await preview(lecture);
    expect(p.problems).toEqual([]);
    expect(p.payload).toMatchObject({
      title: "Trzymaj Formę",
      actionType: "Prelekcja (warsztat)",
      facilityName: "Szkoła Podstawowa nr 4 im. Henryka Sienkiewicza w Barlinku",
      municipality: "Barlinek",
      participantsCount: 27,
      leadEducator: "Jan Edukator",
      ezdStatus: "do_ezd",
      status: "wykonane",
      jrwaSign: "OZiPZ.966.1.1.2026",
    });
    expect(p.payload.audienceGroup).toBe("Uczniowie szkół podstawowych (10-11 lat) - 25, Nauczyciele - 2");
    expect(p.payload.recipientGroupIds).toHaveLength(2);
    expect(p.code).toMatch(/^[0-9a-f]{8}$/);
  });

  it.each([
    ["uczniowie", "Uczniowie"], ["uczniowie klas 1-3", "Uczniowie klas I-III"], ["uczniowie podstawowych", "Uczniowie szkół podstawowych"],
    ["przedszkolaki", "Dzieci w wieku przedszkolnym"], ["seniorzy", "Seniorzy"], ["rodzice", "Rodzice"], ["opiekunowie", "Opiekunowie"],
  ])("rozpoznaje grupę odbiorców podaną jako „%s”", async (grupa, expected) => {
    const p = await preview({ ...lecture, odbiorcy: [{ grupa, liczba: 5 }] });
    expect(p.payload.audienceGroup).toBe(`${expected} - 5`);
  });

  it("odmawia przy braku danych, grupie spoza słownika i niejednoznacznej placówce", async () => {
    const p = await preview({ data: "2026-10-15", forma: "prelekcja", placowka: "Szkoła Podstawowa", odbiorcy: [{ grupa: "kosmonauci", liczba: 3 }] });
    expect(p.problems.join("\n")).toMatch(/niejednoznaczna/);
    expect(p.problems.join("\n")).toMatch(/kosmonauci/);
    expect(p.text).toMatch(/NIE MOŻNA ZAPISAĆ/);
    expect(p.text).not.toMatch(/KOD POTWIERDZENIA/);
  });

  it("zapisuje tylko z właściwym kodem, robi kopię i zakłada sprawę JRWA; drugi raz – duplikat", async () => {
    const p = await preview(lecture);
    await expect(save(lecture, "00000000")).rejects.toThrow(/kod/);
    const { result, backup } = await save(lecture, p.code);
    expect(result.action.jrwaSign).toBe("OZiPZ.966.1.1.2026");
    expect(result.jrwaCase).toBeTruthy();
    expect(fs.existsSync(backup)).toBe(true);
    expect(fs.existsSync(lockPath(dbPath))).toBe(false);

    const again = await preview(lecture);
    expect(again.problems.join("\n")).toMatch(/Takie działanie już jest/);
  });

  it("nie zapisuje, gdy aplikacja trzyma świeżą blokadę; porzuconą przejmuje", async () => {
    const now = Math.floor(Date.now() / 1000);
    fs.writeFileSync(lockPath(dbPath), JSON.stringify({ user: "k", host: "PC", pid: 1, since: now, heartbeat: now }));
    expect(activeLock(dbPath)).toBeTruthy();
    const before = sha(dbPath);
    const p = await preview(lecture);
    await expect(save(lecture, p.code)).rejects.toMatchObject({ code: 4 });
    expect(sha(dbPath)).toBe(before);

    fs.writeFileSync(lockPath(dbPath), JSON.stringify({ user: "k", host: "PC", pid: 1, since: now - 500, heartbeat: now - 500 }));
    const { result } = await save(lecture, p.code);
    expect(result.action.id).toBeTruthy();
  });

  it("zamknięty miesiąc blokuje zapis", async () => {
    const raw = new DatabaseSync(dbPath);
    raw.prepare("INSERT INTO ozipz_closed_months (month_key, closed_at) VALUES (?, ?)").run("2026-10", new Date().toISOString());
    raw.close();
    const p = await preview(lecture);
    expect(p.problems.join("\n")).toMatch(/zamknięty/);
  });
});

describe("dystrybucja", () => {
  it("wymaga materiału, zapisuje wydanie materiałów bez sprawy JRWA", async () => {
    const base: ActionRequest = { data: "2026-10-16", forma: "dystrybucja", placowka: "SP 1 Myślibórz", program: "trzymaj formę", odbiorcy: [{ grupa: "kadra", liczba: 1 }] };
    expect((await preview(base)).problems.join("\n")).toMatch(/wymaga materiału/);
    const req = { ...base, materialy: [{ material: "znamię czerniak", liczba: 15 }] };
    const p = await preview(req);
    expect(p.problems).toEqual([]);
    expect(p.payload).toMatchObject({ ezdStatus: "nie_dotyczy", materialsDistributedCount: 15, jrwaSign: "966.1" });
    const { result } = await save(req, p.code);
    const o = await openForRead(dbPath);
    const dists = await new SqliteDatabaseService(o.db).getDistributions();
    o.close();
    expect(dists.filter((d) => d.actionId === result.action.id).map((d) => d.quantity)).toEqual([15]);
  });
});

describe("publikacja", () => {
  it("bez placówki i odbiorców: gmina z ustawień publikacji, 0 odbiorców, 1 działanie, bez sprawy JRWA", async () => {
    const raw = new DatabaseSync(dbPath);
    await new SqliteDatabaseService(adapt(raw)).addDictionaryItem({ dictType: "activityType", code: "publikacja_fb", label: "Publikacja media (Facebook)" } as never);
    raw.close();
    const req: ActionRequest = { data: "2026-10-17", forma: "Publikacja media (Facebook)", program: "trzymaj formę", tytul: "Post o aktywności", liczbaDzialan: 1 };
    const p = await preview(req);
    expect(p.problems).toEqual([]);
    expect(p.autoCreateJrwa).toBeUndefined();
    expect(p.payload).toMatchObject({
      facilityName: "PSSE Myślibórz (media / publikacja internetowa)",
      municipality: "Myślibórz",
      participantsCount: 0,
      numberOfActions: 1,
      ezdStatus: "nie_dotyczy",
      jrwaSign: "966.1",
    });
    expect(p.payload.jrwaCaseId).toBeUndefined();
    const { result } = await save(req, p.code);
    expect(result.action).toMatchObject({ municipality: "Myślibórz", participantsCount: 0, numberOfActions: 1 });
    expect(result.jrwaCase).toBeUndefined();
  });
});

describe("prelekcja z materiałami", () => {
  it("zapisuje prelekcję i powiązaną dystrybucję jak formularz", async () => {
    const req = { ...lecture, materialy: [{ material: "czerniak", liczba: 30 }] };
    const p = await preview(req);
    expect(p.problems).toEqual([]);
    expect(p.payload).toMatchObject({ materialsDistributedCount: 0, participantsCount: 27 });
    expect(p.companionDistribution).toMatchObject({ actionType: "Dystrybucja", participantsCount: 1, materialsDistributedCount: 30, ezdStatus: "nie_dotyczy" });
    const { result } = await save(req, p.code);
    expect(result.companionAction?.linkedActionId).toBe(result.action.id);
    const o = await openForRead(dbPath);
    const s = new SqliteDatabaseService(o.db);
    await hydrateStore(s);
    const sum = await reportSummary(s, { year: 2026, months: [10] });
    o.close();
    expect(sum.data.summary).toMatchObject({ tasks: 2, recipients: 28, materials: 30 });
  });
});

describe("sprawozdania po zapisie", () => {
  it("liczą zapisane działanie jako programowe", async () => {
    const p = await preview(lecture);
    await save(lecture, p.code);
    const opened = await openForRead(dbPath);
    const service = new SqliteDatabaseService(opened.db);
    await hydrateStore(service);
    const period = { year: 2026, months: [10] };
    const summary = await reportSummary(service, period);
    expect(summary.data.summary).toMatchObject({ tasks: 1, actions: 1, recipients: 27 });
    expect(summary.data.statistics[0]).toMatchObject({ programActions: 1, otherActions: 0 });
    const metric = await reportMetric(service, period);
    expect(metric.data.metric.programoweActions).toBe(1);
    expect((await reportGis(service, period)).text).toMatch(/SPRAWOZDANIE GIS/);
    expect((await reportPlan(service, period)).text).toMatch(/Październik/);
    expect((await reportCampaign(service, period, "trzymaj")).text).toMatch(/Trzymaj Formę/);
    opened.close();
  });
});
