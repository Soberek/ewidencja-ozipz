/**
 * ozipz-cli – Ewidencja OZiPZ bez okna, dla asystenta głosowego VoiceDock.
 *
 *   node dist-voicedock/ozipz-cli.mjs raport podsumowanie|miernik|plan|gis|wakacje [--rok R] [--miesiace 1-3|10|kwartal 4]
 *   node dist-voicedock/ozipz-cli.mjs raport akcja [nazwa akcji/zadania] [--rok R] [--miesiace …]
 *   node dist-voicedock/ozipz-cli.mjs dzialanie podglad '<json>'
 *   node dist-voicedock/ozipz-cli.mjs dzialanie zapisz '<json>' --kod XXXXXXXX
 *   node dist-voicedock/ozipz-cli.mjs status
 * Opcje: --baza <ścieżka do ozipz.db> (domyślnie Dokumenty/Ewidencja OZiPZ/ozipz.db), --json.
 * Kody wyjścia: 0 OK, 1 błąd danych/polecenia, 3 podgląd z problemami, 4 zapis zablokowany (aplikacja otwarta / stary schemat).
 */
import { SqliteDatabaseService } from "../../src/db/sqlite-service";
import { SCHEMA_VERSION } from "../../src/db/sqlite-migrations";
import { CliError, activeLock, defaultDatabasePath, hydrateStore, openForRead, withWriteAccess } from "./database";
import {
  reportSummary, reportMetric, reportPlan, reportGis, reportCampaign, reportVacation, type Period,
} from "./reports";
import { previewAction, saveAction, type ActionRequest } from "./actions";
import { parseMonths } from "./period";

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else flags[key] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

function print(result: { text: string; data?: unknown }, asJson: boolean) {
  process.stdout.write((asJson ? JSON.stringify(result.data ?? result, null, 2) : result.text) + "\n");
}

async function main(argv: string[]): Promise<number> {
  const { positional, flags } = parseArgs(argv);
  const [cmd, sub, ...rest] = positional;
  const dbPath = typeof flags.baza === "string" ? flags.baza : defaultDatabasePath();
  const asJson = flags.json === true;

  if (!cmd || cmd === "pomoc" || flags.help) {
    process.stdout.write(
      "Polecenia: raport podsumowanie|miernik|plan|gis|wakacje|akcja [nazwa] [--rok R] [--miesiace M]; " +
        "dzialanie podglad '<json>'; dzialanie zapisz '<json>' --kod K; status\n"
    );
    return 0;
  }

  if (cmd === "status") {
    const opened = await openForRead(dbPath);
    opened.close();
    const lock = activeLock(dbPath);
    process.stdout.write(
      [
        `Baza: ${dbPath}`,
        `Schemat: ${opened.sourceVersion} (narzędzie: ${SCHEMA_VERSION})${opened.snapshot ? " – odczyt przez migawkę; zapis wymaga otwarcia aktualnej aplikacji" : ""}`,
        `Aplikacja: ${lock ? `otwarta (${lock.user}, ${lock.host}) – zapis z VoiceDock wstrzymany` : "zamknięta – zapis możliwy"}`,
      ].join("\n") + "\n"
    );
    return 0;
  }

  if (cmd === "raport") {
    const year = flags.rok ? Number(flags.rok) : new Date().getFullYear();
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new CliError("Nieprawidłowy rok.");
    const period: Period = { year, months: parseMonths(flags.miesiace, year) };
    const opened = await openForRead(dbPath);
    try {
      const service = new SqliteDatabaseService(opened.db);
      await hydrateStore(service);
      const run = {
        podsumowanie: () => reportSummary(service, period),
        miernik: () => reportMetric(service, period),
        plan: () => reportPlan(service, period),
        gis: () => reportGis(service, period),
        wakacje: () => reportVacation(service, period),
        akcja: () => reportCampaign(service, period, rest.join(" ").trim() || undefined),
      }[sub as string];
      if (!run) throw new CliError("Raporty: podsumowanie, miernik, plan, gis, wakacje, akcja.");
      const result = await run();
      if (opened.snapshot && !asJson) {
        result.text += `\n(Baza w schemacie ${opened.sourceVersion}: liczone na migawce, plik nietknięty.)`;
      }
      print(result, asJson);
      return 0;
    } finally {
      opened.close();
    }
  }

  if (cmd === "dzialanie") {
    const raw = rest[0];
    if (!raw) throw new CliError("Podaj dane działania jako JSON.");
    let req: ActionRequest;
    try {
      req = JSON.parse(raw) as ActionRequest;
    } catch {
      throw new CliError("Dane działania muszą być poprawnym JSON-em.");
    }
    if (sub === "podglad") {
      const opened = await openForRead(dbPath);
      try {
        const service = new SqliteDatabaseService(opened.db);
        await hydrateStore(service);
        const preview = await previewAction(service, req);
        print({ text: preview.text, data: preview }, asJson);
        return preview.problems.length ? 3 : 0;
      } finally {
        opened.close();
      }
    }
    if (sub === "zapisz") {
      const code = typeof flags.kod === "string" ? flags.kod.trim() : "";
      if (!code) throw new CliError("Zapis wymaga --kod z podglądu (najpierw: dzialanie podglad).");
      const { result, backup } = await withWriteAccess(dbPath, async (db) => {
        const service = new SqliteDatabaseService(db);
        await hydrateStore(service);
        const preview = await previewAction(service, req); // przeliczone na żywej bazie
        if (preview.problems.length) throw new CliError("Nie można zapisać:\n- " + preview.problems.join("\n- "), 3);
        if (preview.code !== code) {
          throw new CliError(
            `Dane zmieniły się od podglądu (np. zajęty numer sprawy). Nowy podgląd:\n${preview.text}`, 3
          );
        }
        return saveAction(service, preview);
      });
      const a = result.action;
      print({
        text: `ZAPISANO: ${a.date} · ${a.actionType} · ${a.title} · ${a.facilityName} · ${a.participantsCount} odb. · znak ${a.jrwaSign ?? "—"}\n` +
          (result.companionAction ? `+ dystrybucja: ${result.companionAction.materialsDistributedCount} szt. materiałów\n` : "") +
          `Kopia przed zapisem: ${backup}`,
        data: { action: a, jrwaCase: result.jrwaCase, backup },
      }, asJson);
      return 0;
    }
    throw new CliError("Działanie: podglad albo zapisz.");
  }

  throw new CliError(`Nieznane polecenie „${cmd}”.`);
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    const code = err instanceof CliError ? err.code : 1;
    process.stdout.write(`BŁĄD: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(code);
  }
);

