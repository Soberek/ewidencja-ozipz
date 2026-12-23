/**
 * Dostęp do bazy Ewidencji OZiPZ z Node (node:sqlite) – te same zasady co serwer deweloperski
 * (src/db/vite-sqlite-plugin.ts): parametry `$1` → `?`, migracje z sqlite-migrations.
 *
 * Odczyt NIGDY nie zmienia pliku użytkownika:
 *  - baza w bieżącej wersji schematu → połączenie tylko do odczytu,
 *  - baza w starszej wersji → spójna migawka (VACUUM INTO) w katalogu tymczasowym, migrowana tam.
 * Zapis:
 *  - tylko gdy wersja schematu = SCHEMA_VERSION (inaczej najpierw trzeba otworzyć aplikację),
 *  - tylko gdy aplikacja nie trzyma blokady `ozipz.db.lock` (ten sam format co db_lock.rs),
 *  - na czas zapisu zakładamy własną blokadę, a przed zapisem robimy kopię zapasową.
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ISqlDatabase } from "../../src/db/types";
import { SCHEMA_VERSION, migrateDatabase } from "../../src/db/sqlite-migrations";

/** Blokada bez odświeżenia dłużej niż tyle sekund jest porzucona (jak STALE_AFTER_SECS w db_lock.rs). */
const LOCK_STALE_SECS = 90;
const BACKUP_KEEP = 20;

export class CliError extends Error {
  constructor(message: string, readonly code = 1) {
    super(message);
  }
}

export function defaultDatabasePath(): string {
  return path.join(os.homedir(), "Documents", "Ewidencja OZiPZ", "ozipz.db");
}

/**
 * W aplikacji parametry idą do SQLite przez JSON (Tauri / serwer deweloperski): undefined staje się null,
 * a wartości logiczne – 1/0. node:sqlite tego nie robi, więc robimy to tu, tak samo.
 */
function bindable(values: unknown[]): never[] {
  return values.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v)) as never[];
}

export function adapt(connection: DatabaseSync): ISqlDatabase {
  return {
    async select<T>(query: string, values: unknown[] = []): Promise<T> {
      return connection.prepare(query.replace(/\$\d+/g, "?")).all(...bindable(values)) as T;
    },
    async execute(query: string, values: unknown[] = []) {
      if (values.length) {
        const r = connection.prepare(query.replace(/\$\d+/g, "?")).run(...bindable(values));
        return { rowsAffected: Number(r.changes ?? 0), lastInsertId: Number(r.lastInsertRowid ?? 0) };
      }
      connection.exec(query);
      return { rowsAffected: 0, lastInsertId: 0 };
    },
  };
}

function schemaVersion(connection: DatabaseSync): number {
  const row = connection.prepare("PRAGMA user_version").get() as { user_version: number };
  return Number(row.user_version);
}

export interface OpenedDatabase {
  db: ISqlDatabase;
  /** Wersja schematu pliku użytkownika (przed ewentualną migracją migawki). */
  sourceVersion: number;
  /** true, gdy pracujemy na zmigrowanej migawce (plik użytkownika ma starszy schemat). */
  snapshot: boolean;
  close(): void;
}

export async function openForRead(dbPath: string): Promise<OpenedDatabase> {
  if (!fs.existsSync(dbPath)) throw new CliError(`Nie znaleziono bazy: ${dbPath}`);
  const source = new DatabaseSync(dbPath, { readOnly: true });
  const version = schemaVersion(source);
  if (version > SCHEMA_VERSION) {
    source.close();
    throw new CliError(
      `Baza ma nowszy schemat (${version}) niż to narzędzie (${SCHEMA_VERSION}). Zaktualizuj narzędzie VoiceDock.`
    );
  }
  if (version === SCHEMA_VERSION) {
    return { db: adapt(source), sourceVersion: version, snapshot: false, close: () => source.close() };
  }
  // Starszy schemat: migrujemy KOPIĘ (plik użytkownika zostaje nietknięty).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ozipz-voicedock-"));
  const copy = path.join(dir, "ozipz.db");
  source.prepare("VACUUM INTO ?").run(copy);
  source.close();
  const conn = new DatabaseSync(copy);
  const db = adapt(conn);
  await migrateDatabase(db);
  return {
    db,
    sourceVersion: version,
    snapshot: true,
    close: () => {
      conn.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

interface LockHolder {
  user: string;
  host: string;
  pid: number;
  since: number;
  heartbeat: number;
}

export function lockPath(dbPath: string): string {
  return `${dbPath}.lock`;
}

/** Aktywna blokada aplikacji (inny proces, świeże tętno) albo null. */
export function activeLock(dbPath: string, now = Math.floor(Date.now() / 1000)): LockHolder | null {
  try {
    const holder = JSON.parse(fs.readFileSync(lockPath(dbPath), "utf8")) as LockHolder;
    if (now - Number(holder.heartbeat) > LOCK_STALE_SECS) return null;
    return holder;
  } catch {
    return null;
  }
}

function backupBeforeWrite(connection: DatabaseSync, dbPath: string): string {
  const dir = path.join(path.dirname(dbPath), "VoiceDock-kopie");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(dir, `ozipz-przed-zapisem-${stamp}.db`);
  connection.prepare("VACUUM INTO ?").run(target);
  const old = fs.readdirSync(dir).filter((f) => f.startsWith("ozipz-przed-zapisem-")).sort();
  for (const f of old.slice(0, Math.max(0, old.length - BACKUP_KEEP))) fs.rmSync(path.join(dir, f), { force: true });
  return target;
}

/**
 * Wykonuje `work` z zapisem do bazy użytkownika, z blokadą i kopią zapasową.
 * Zwraca wynik `work` oraz ścieżkę kopii.
 */
export async function withWriteAccess<T>(
  dbPath: string,
  work: (db: ISqlDatabase) => Promise<T>
): Promise<{ result: T; backup: string }> {
  if (!fs.existsSync(dbPath)) throw new CliError(`Nie znaleziono bazy: ${dbPath}`);
  const holder = activeLock(dbPath);
  if (holder) {
    throw new CliError(
      `Ewidencja OZiPZ jest otwarta (${holder.user}, ${holder.host}). Zamknij aplikację albo dodaj wpis w niej – ` +
        "VoiceDock nie zapisuje do bazy używanej przez aplikację.",
      4
    );
  }
  const probe = new DatabaseSync(dbPath, { readOnly: true });
  const version = schemaVersion(probe);
  probe.close();
  if (version !== SCHEMA_VERSION) {
    throw new CliError(
      `Baza ma schemat ${version}, a zapis wymaga ${SCHEMA_VERSION}. Otwórz raz Ewidencję OZiPZ w aktualnej ` +
        "wersji (sama zaktualizuje bazę z kopią), potem spróbuj ponownie.",
      4
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const ownLock: LockHolder = { user: os.userInfo().username, host: "VoiceDock", pid: process.pid, since: now, heartbeat: now };
  let fd: number;
  try {
    fd = fs.openSync(lockPath(dbPath), "wx"); // wyłącznie gdy nie ma pliku blokady
  } catch {
    // Plik istnieje, ale jest porzucony (sprawdzone wyżej) – przejmujemy go.
    fs.writeFileSync(lockPath(dbPath), JSON.stringify(ownLock));
    fd = fs.openSync(lockPath(dbPath), "r");
  }
  fs.writeFileSync(lockPath(dbPath), JSON.stringify(ownLock));
  fs.closeSync(fd);
  const connection = new DatabaseSync(dbPath);
  try {
    connection.exec("PRAGMA foreign_keys = ON");
    const backup = backupBeforeWrite(connection, dbPath);
    const result = await work(adapt(connection));
    return { result, backup };
  } finally {
    connection.close();
    try {
      const current = JSON.parse(fs.readFileSync(lockPath(dbPath), "utf8")) as LockHolder;
      if (current.pid === process.pid && current.host === "VoiceDock") fs.rmSync(lockPath(dbPath), { force: true });
    } catch {
      /* blokada już usunięta */
    }
  }
}

/**
 * Część funkcji aplikacji (klasyfikacja JRWA: programowe/nieprogramowe, symbole spraw) czyta słowniki
 * z magazynu stanu, który w oknie aplikacji jest wypełniany po starcie. Bez okna wypełniamy go tu,
 * tymi samymi danymi z bazy – inaczej każde działanie wyszłoby jako „nieprogramowe”.
 */
export async function hydrateStore(service: import("../../src/db/types").IOzipzDatabaseService): Promise<void> {
  const { useOzipzDbStore } = await import("../../src/features/ozipz/store/useOzipzDbStore");
  const [dictionaryItems, programs, jrwaCases, facilities, actions, monthClassifications] = await Promise.all([
    service.getDictionaryItems(),
    service.getPrograms(),
    service.getJrwaCases(),
    service.getFacilities(),
    service.getActions(),
    service.getMonthClassifications(),
  ]);
  useOzipzDbStore.setState({ dictionaryItems, programs, jrwaCases, facilities, actions, monthClassifications });
}
