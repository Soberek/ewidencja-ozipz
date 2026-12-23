/**
 * Dodawanie działania według zasad aplikacji (formularz „Nowe działanie”):
 *  - payload buduje buildActionCleanPayload (ten sam co przy zapisie z formularza),
 *  - tytuł domyślnie = nazwa programu (jak w edytorze po wyborze programu),
 *  - znak sprawy JRWA: symbol programu + następny wolny numer w roku (generateNextJrwaSign),
 *    sprawa zakładana przy zapisie (autoCreateJrwa); dystrybucja/publikacja bez sprawy,
 *  - „Kto?” tylko ze słownika grup odbiorców, gmina z placówki, prowadzący jak w formularzu,
 *  - walidacja ActionSchema, wymagane pola, duplikaty, zamknięte miesiące.
 * Najpierw zawsze podgląd z kodem potwierdzenia; zapis wymaga tego kodu (te same dane).
 */
import { createHash } from "node:crypto";
import type { IOzipzDatabaseService } from "../../src/db/types";
import type {
  OzipzAction,
  OzipzDictionaryItem,
  OzipzFacility,
  OzipzProgram,
} from "../../src/features/ozipz/types/ozipz.types";
import { ActionSchema } from "../../src/features/ozipz/schemas/ozipzCoreSchemas";
import {
  buildActionCleanPayload,
  buildActionDistributionMaterials,
  getMissingActionFields,
  findDuplicateAction,
} from "../../src/features/ozipz/components/actions/editor/actionEditorSubmitUtils";
import {
  getSoleActiveStaffName,
  isNoJrwaActionType,
  isPublicationActionType,
  normalizeActionType,
} from "../../src/features/ozipz/components/actions/editor/editorUtils";
import { formatAudienceString, calculateTotalParticipants } from "../../src/features/ozipz/components/actions/editor/audienceUtils";
import type { AudienceGroupBlock } from "../../src/features/ozipz/components/actions/editor/editor.types";
import { formLabelForKind } from "../../src/features/ozipz/utils/actionForms";
import { buildLinkedDistribution } from "../../src/features/ozipz/utils/linkedDistribution";
import { isDistributionActionType } from "../../src/features/ozipz/components/actions/editor/editorUtils";
import { generateNextJrwaSign } from "../../src/features/ozipz/utils/jrwaNumberingUtils";
import { getProgramJrwaSymbol } from "../../src/features/ozipz/utils/programJrwaUtils";
import { isMonthClosed } from "../../src/features/ozipz/utils/dateUtils";
import { PUBLICATION_DEFAULTS } from "../../src/features/ozipz/constants";
import { CliError } from "./database";

/** Dane od użytkownika (VoiceDock) – naturalne nazwy, rozwiązywane według słowników i rejestru. */
export interface ActionRequest {
  data: string;                 // RRRR-MM-DD albo „dzisiaj” / „wczoraj”
  forma: string;                // np. „prelekcja”, „Wykład”, „Dystrybucja”
  placowka?: string;            // nazwa placówki (dopasowanie do bazy placówek)
  program?: string;             // nazwa lub kod programu
  tytul?: string;               // domyślnie nazwa programu
  temat?: string;
  kampania?: string;
  odbiorcy?: Array<{ grupa: string; liczba: number; wiekOd?: number; wiekDo?: number }>;
  prowadzacy?: string;
  liczbaDzialan?: number;
  opis?: string;                // opis przebiegu (jak pole „Opis działań” w formularzu)
  uwagi?: string;
  materialy?: Array<{ material: string; liczba: number }>; // wydane materiały (dystrybucja)
}

export interface Preview {
  payload: Omit<OzipzAction, "id" | "createdAt" | "updatedAt">;
  distributionMaterials: Array<{ materialId: string; title: string; type?: string; quantity: number }>;
  /** Osobna dystrybucja materiałów wydanych podczas działania (jak domyślnie w formularzu). */
  companionDistribution?: Omit<OzipzAction, "id" | "createdAt" | "updatedAt" | "linkedActionId">;
  autoCreateJrwa?: { section: string; jrwaSymbol: string; caseNumber: number; year: number; fullCaseSign: string };
  problems: string[];
  warnings: string[];
  code: string;
  text: string;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, " ").trim();

/** Skróty używane w mowie i notatkach → pełne słowa nazw placówek. */
const ABBREVIATIONS: Record<string, string> = {
  sp: "szkola podstawowa",
  zs: "zespol szkol",
  zso: "zespol szkol ogolnoksztalcacych",
  lo: "liceum ogolnoksztalcace",
  mos: "mlodziezowy osrodek socjoterapii",
  mow: "mlodziezowy osrodek wychowawczy",
  ohp: "ochotniczych hufcow pracy",
  psse: "powiatowa stacja sanitarno epidemiologiczna",
  kgw: "kgw",
  utw: "uniwersytet trzeciego wieku",
  ug: "urzad gminy",
  um: "urzad miejski",
  // Grupy odbiorców mówione potocznie → słowa ze słownika „Kto?”.
  nauczyciele: "kadra pedagogiczna",
  nauczycieli: "kadra pedagogiczna",
  pedagodzy: "kadra pedagogiczna",
  przedszkolaki: "dzieci przedszkolne",
  przedszkolakow: "dzieci przedszkolne",
  licealisci: "mlodziez ponadpodstawowych",
  opiekunowie: "rodzice opiekunowie",
  lekarze: "pracownicy ochrony zdrowia",
  pielegniarki: "pracownicy ochrony zdrowia",
  kolonisci: "uczestnicy kolonii",
};
const STOP_WORDS = new Set(["w", "we", "im", "nr", "i", "z", "na", "do", "dla", "ul"]);

function words(text: string): string[] {
  return norm(text)
    .split(" ")
    .flatMap((w) => (ABBREVIATIONS[w] ?? w).split(" "))
    .filter((w) => w && !STOP_WORDS.has(w));
}

/** Słowo z zapytania pasuje do słowa nazwy: liczby dokładnie, słowa po wspólnym rdzeniu od początku (odmiana). */
function wordMatches(q: string, h: string): boolean {
  if (/^\d+$/.test(q)) return q === h;
  if (q.length <= 3) return h === q || h.startsWith(q);
  const stem = q.slice(0, Math.max(4, q.length - 2));
  return h.startsWith(stem) || q.startsWith(h.slice(0, Math.max(4, h.length - 2)));
}

function fuzzyPick<T>(items: T[], query: string, names: (t: T) => string[]): { hit?: T; candidates: T[]; allWords?: boolean } {
  const q = norm(query);
  if (!q) return { candidates: [] };
  const exact = items.filter((t) => names(t).some((n) => norm(n) === q));
  if (exact.length === 1) return { hit: exact[0], candidates: exact };
  const qWords = words(query);
  const scored = items
    .map((t) => {
      const hay = names(t).flatMap(words);
      const score = qWords.filter((w) => hay.some((h) => wordMatches(w, h))).length;
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return { candidates: [] };
  const best = scored[0].score;
  const top = scored.filter((x) => x.score === best).map((x) => x.t);
  const allWords = best === qWords.length;
  return { hit: top.length === 1 && allWords ? top[0] : undefined, candidates: top, allWords };
}

function resolveDate(value: string): string {
  const v = norm(value);
  const d = new Date();
  if (v === "dzisiaj" || v === "dzis") return d.toLocaleDateString("sv-SE");
  if (v === "wczoraj") {
    d.setDate(d.getDate() - 1);
    return d.toLocaleDateString("sv-SE");
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const m = value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  throw new CliError(`Nieczytelna data „${value}”. Użyj RRRR-MM-DD, DD.MM.RRRR, „dzisiaj” albo „wczoraj”.`);
}

function resolveActionType(value: string, dict: OzipzDictionaryItem[], history: OzipzAction[]): { label?: string; candidates: string[] } {
  const known = Array.from(new Set([
    ...dict.filter((d) => d.dictType === "activityType").map((d) => d.label || d.code),
    ...history.map((a) => a.actionType),
  ].filter(Boolean)));
  const normalized = known.includes(value.trim()) ? value.trim() : normalizeActionType(value.trim().toLowerCase());
  if (known.includes(normalized)) return { label: normalized, candidates: [] };
  const { hit, candidates } = fuzzyPick(known, value, (t) => [t]);
  return { label: hit, candidates };
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) if (v?.trim()) counts.set(v.trim(), (counts.get(v.trim()) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

export async function previewAction(service: IOzipzDatabaseService, req: ActionRequest): Promise<Preview> {
  const [actions, programs, facilities, dict, staff, jrwaCases, closedMonths, materials] = await Promise.all([
    service.getActions(),
    service.getPrograms(),
    service.getFacilities(),
    service.getDictionaryItems(),
    service.getStaff(),
    service.getJrwaCases(),
    service.getClosedMonths(),
    service.getMaterials(),
  ]);
  const problems: string[] = [];
  const warnings: string[] = [];

  const date = resolveDate(req.data);
  const type = resolveActionType(req.forma, dict, actions);
  if (!type.label) problems.push(`Nieznana forma „${req.forma}”${type.candidates.length ? `; pasują: ${type.candidates.slice(0, 5).join(", ")}` : ""}.`);
  const actionType = type.label ?? req.forma;
  const isPublication = isPublicationActionType(actionType);
  const isNoJrwa = isNoJrwaActionType(actionType);

  let facility: OzipzFacility | undefined;
  if (!isPublication) {
    if (!req.placowka) problems.push("Brak placówki (miejsca działania).");
    else {
      const r = fuzzyPick(facilities, req.placowka, (f) => [f.name, `${f.name} ${f.city ?? ""}`]);
      facility = r.hit;
      if (!facility) {
        problems.push(
          r.candidates.length
            ? `Placówka „${req.placowka}” niejednoznaczna: ${r.candidates.slice(0, 5).map((f) => `${f.name} (${f.city || f.municipality})`).join("; ")}.`
            : `Nie ma placówki „${req.placowka}” w bazie. Dodaj ją w aplikacji.`
        );
      }
    }
  }

  let program: OzipzProgram | undefined;
  // Zasada z rejestru: każde działanie jest przypisane do programu / zadania z planu pracy.
  if (!req.program) problems.push("Brak programu lub zadania z planu pracy (każdy wpis w rejestrze go ma).");
  if (req.program) {
    const r = fuzzyPick(programs.filter((p) => p.status !== "archiwalny"), req.program, (p) => [p.name, p.code]);
    program = r.hit;
    if (!program) {
      problems.push(
        r.candidates.length
          ? `Program „${req.program}” niejednoznaczny: ${r.candidates.slice(0, 5).map((p) => p.name).join("; ")}.`
          : `Nie ma programu „${req.program}”.`
      );
    }
  }

  // „Kto?” – zamknięty słownik grup odbiorców.
  const groupsDict = dict.filter((d) => d.dictType === "recipientGroup");
  const recipientGroupIds: string[] = [];
  const blocks: AudienceGroupBlock[] = [{ id: "g1", name: "Grupa 1", items: [] }];
  if (!isPublication) {
    if (!req.odbiorcy?.length) problems.push("Brak odbiorców (grupa i liczba).");
    for (const [i, o] of (req.odbiorcy ?? []).entries()) {
      const r = fuzzyPick(groupsDict, o.grupa, (d) => [d.label, d.code]);
      // Skrót pasuje do grupy ogólnej i szczegółowych (np. pojedynczych klas) – wygrywa najkrótsza nazwa, jeśli jest jedna.
      if (!r.hit && r.allWords) {
        const shortest = Math.min(...r.candidates.map((d) => words(d.label).length));
        const general = r.candidates.filter((d) => words(d.label).length === shortest);
        if (general.length === 1) r.hit = general[0];
      }
      if (!r.hit) {
        problems.push(
          r.candidates.length
            ? `Grupa odbiorców „${o.grupa}” niejednoznaczna: ${r.candidates.slice(0, 5).map((d) => d.label).join("; ")}.`
            : `Grupy „${o.grupa}” nie ma w słowniku „Kto?”. Dodaj ją w aplikacji albo wybierz istniejącą.`
        );
        continue;
      }
      if (!Number.isInteger(o.liczba) || o.liczba < 0) problems.push(`Nieprawidłowa liczba odbiorców dla „${o.grupa}”.`);
      recipientGroupIds.push(r.hit.id);
      blocks[0].items.push({
        id: `i${i}`, name: r.hit.label, recipientGroupId: r.hit.id, count: Number(o.liczba) || 0,
        ageFrom: o.wiekOd ?? null, ageTo: o.wiekDo ?? null,
      });
    }
  }

  // Prowadzący: jak formularz (jedyny aktywny pracownik), inaczej najczęstszy w rejestrze.
  const leadEducator = req.prowadzacy?.trim() || getSoleActiveStaffName(staff) || mostCommon(actions.map((a) => a.leadEducator));

  // JRWA: symbol programu i następny numer sprawy w roku; dystrybucja/publikacja – sam symbol jako klasyfikacja.
  const symbol = getProgramJrwaSymbol(program);
  const year = Number(date.slice(0, 4));
  let autoCreateJrwa: Preview["autoCreateJrwa"];
  let jrwaSign = "";
  let izrzSign = "";
  if (!isNoJrwa && symbol) {
    const g = generateNextJrwaSign({ symbol, year, actions, jrwaCases, actionType, title: req.tytul || program?.name });
    jrwaSign = g.fullCaseSign;
    izrzSign = g.izrzSign;
    autoCreateJrwa = { section: g.section, jrwaSymbol: g.jrwaSymbol, caseNumber: g.caseNumber, year: g.year, fullCaseSign: g.fullCaseSign };
  } else if (!isNoJrwa && !symbol) {
    warnings.push("Bez programu z symbolem JRWA – znak sprawy trzeba nadać w aplikacji.");
  }

  // Materiały: tylko z bazy materiałów (jak lista w formularzu).
  const materialItems: Array<{ materialId: string; quantity: number }> = [];
  for (const m of req.materialy ?? []) {
    const r = fuzzyPick(materials, m.material, (x) => [x.title]);
    if (!r.hit) {
      problems.push(
        r.candidates.length
          ? `Materiał „${m.material}” niejednoznaczny: ${r.candidates.slice(0, 5).map((x) => x.title).join("; ")}.`
          : `Nie ma materiału „${m.material}” w bazie materiałów.`
      );
      continue;
    }
    if (!Number.isInteger(m.liczba) || m.liczba < 1) problems.push(`Nieprawidłowa liczba sztuk „${m.material}”.`);
    materialItems.push({ materialId: r.hit.id, quantity: Number(m.liczba) || 0 });
  }
  if (isNoJrwa && !isPublication && materialItems.length === 0 && !problems.some((p) => p.startsWith("Materiał"))) {
    problems.push("Dystrybucja wymaga materiału i liczby sztuk.");
  }
  const materialsCount = materialItems.reduce((sum, m) => sum + m.quantity, 0);

  const title = req.tytul?.trim() || program?.name || "";
  const payload = buildActionCleanPayload({
    data: {
      title,
      actionType,
      date,
      facilityId: facility?.id ?? "",
      facilityName: facility?.name ?? "",
      // Publikacja nie ma placówki – gmina jak w formularzu i imporcie publikacji (PUBLICATION_DEFAULTS).
      municipality: facility?.municipality ?? (isPublication ? PUBLICATION_DEFAULTS.municipality : ""),
      programId: program?.id ?? "",
      programName: program?.name ?? "",
      campaignId: req.kampania ?? "",
      topic: req.temat ?? "",
      jrwaSign,
      jrwaCaseId: "",
      izrzSign,
      scheduleEventId: "",
      ezdStatus: "",
      status: "",
      sourceInfo: "VoiceDock (głos)",
      materialId: materialItems[0]?.materialId ?? "",
      materialsDistributedCount: materialsCount,
      numberOfActions: req.liczbaDzialan ?? 1,
      leadEducator,
    } as never,
    campaignDict: dict.filter((d) => d.dictType === "campaign"),
    activitiesDescription: req.opis ?? "",
    additionalNotes: req.uwagi ?? "",
    isPublication,
    isNoJrwa,
    formattedAudienceString: formatAudienceString(blocks),
    recipientGroupIds,
    totalDirectParticipants: calculateTotalParticipants(blocks),
    classificationSymbol: isNoJrwa ? symbol : undefined,
  });

  const distributionMaterials = buildActionDistributionMaterials(materialItems, materials, payload);
  // Jak formularz (opcja „osobna dystrybucja” domyślnie włączona): materiały wydane na prelekcji, wykładzie itd.
  // trafiają do powiązanego wpisu „Dystrybucja” (1 działanie, 1 odbiorca), nie do działania głównego.
  let companionDistribution: Preview["companionDistribution"];
  if (!isPublication && !isDistributionActionType(actionType) && materialsCount > 0) {
    const distributionType = formLabelForKind("dystrybucja", dict);
    companionDistribution = buildLinkedDistribution(payload, {
      actionType: distributionType,
      materialId: distributionMaterials[0]?.materialId,
      materialsCount,
      classificationSymbol: program ? undefined : symbol,
    });
    payload.materialId = undefined;
    payload.materialsDistributedCount = 0;
  }

  const missing = getMissingActionFields(
    { ...payload, facilityName: payload.facilityName, municipality: payload.municipality } as never,
    { isPublication, hasNamedAudience: blocks[0].items.length > 0 }
  );
  const facilityProblem = !isPublication && !facility;
  const covered = new Set(facilityProblem ? ["miejsce", "gmina"] : []);
  if (blocks[0].items.length === 0 && problems.some((p) => p.startsWith("Grupa") || p.startsWith("Brak odbiorców"))) covered.add("odbiorcy");
  for (const m of missing) if (!covered.has(m)) problems.push(`Brak pola: ${m}.`);
  const stamp = new Date().toISOString();
  const parsed = ActionSchema.safeParse({ ...payload, id: "podglad", createdAt: stamp, updatedAt: stamp });
  const coveredPaths = facilityProblem ? new Set(["facilityName", "municipality"]) : new Set<string>();
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (!coveredPaths.has(String(issue.path[0]))) problems.push(`Walidacja: ${issue.message}`);
    }
  }
  if (isMonthClosed(date, closedMonths)) problems.push(`Miesiąc ${date.slice(0, 7)} jest zamknięty – nie można dodawać działań.`);
  const dup = findDuplicateAction(payload, actions);
  if (dup) problems.push(`Takie działanie już jest w rejestrze (${dup.date}, ${dup.title}, ${dup.facilityName}).`);
  if (date > new Date().toLocaleDateString("sv-SE")) warnings.push("Data w przyszłości – działanie zapisze się jako wykonane.");

  const code = createHash("sha256").update(JSON.stringify({ payload, autoCreateJrwa, distributionMaterials, companionDistribution })).digest("hex").slice(0, 8);
  const text = [
    "PODGLĄD DZIAŁANIA (jeszcze nie zapisane)",
    `Data: ${payload.date}`,
    `Forma: ${payload.actionType}`,
    `Tytuł: ${payload.title}`,
    `Miejsce: ${payload.facilityName}${payload.municipality ? ` (gm. ${payload.municipality})` : ""}`,
    `Program: ${payload.programName ?? "—"}`,
    `Odbiorcy: ${payload.audienceGroup} · razem ${payload.participantsCount}`,
    `Liczba działań: ${payload.numberOfActions}`,
    distributionMaterials.length ? `Materiały: ${distributionMaterials.map((m) => `${m.title} – ${m.quantity} szt.`).join("; ")}` : "",
    companionDistribution ? `+ osobny wpis „${companionDistribution.actionType}” z materiałami (1 działanie, 1 odbiorca, EZD nie dotyczy)` : "",
    `Prowadzący: ${payload.leadEducator}`,
    `Znak sprawy: ${payload.jrwaSign ?? "—"}${autoCreateJrwa ? " (nowa sprawa zostanie założona)" : ""} · EZD: ${payload.ezdStatus}`,
    payload.notes ? `Uwagi: ${payload.notes}` : "",
    ...warnings.map((w) => `UWAGA: ${w}`),
    ...(problems.length ? ["NIE MOŻNA ZAPISAĆ:", ...problems.map((p) => `- ${p}`)] : [`KOD POTWIERDZENIA: ${code}`]),
  ].filter(Boolean).join("\n");
  return { payload, distributionMaterials, companionDistribution, autoCreateJrwa, problems, warnings, code, text };
}

export async function saveAction(service: IOzipzDatabaseService, preview: Preview) {
  const result = await service.saveActionWithRelations({
    action: preview.payload,
    autoCreateJrwa: preview.autoCreateJrwa,
    distributionMaterials: preview.distributionMaterials.length ? preview.distributionMaterials : undefined,
    companionDistribution: preview.companionDistribution,
  });
  const saved = (await service.getActions()).find((a) => a.id === result.action.id);
  if (!saved) throw new CliError("Zapis nie został potwierdzony odczytem z bazy.");
  return { action: saved, jrwaCase: result.jrwaCase, companionAction: result.companionAction };
}
