import { catalogGroupByName } from "../recipientGroupCatalog";

const GROUP_MATCHERS: ReadonlyArray<{ keywords: readonly string[]; group: string }> = [
  { keywords: ["dzieci", "uczniowie", "uczestnicy półkolonii", "uczestnicy kolonii", "przedszko", "klasa", "kl."], group: "dzieci" },
  { keywords: ["młodzież", "studen", "ponadpodstaw"], group: "młodzież" },
  { keywords: ["seniorzy", "osoby starsze", "brb", "utw"], group: "seniorzy" },
  { keywords: ["kadra medyczna", "pielęgniarki", "lekarz", "położn", "personel medyczny", "ochrony zdrowia"], group: "kadra medyczna" },
  {
    keywords: ["dorośli", "rodzice", "opiekun", "nauczyciel", "wychowaw", "kadra pedagogiczna", "dyrektor", "koordynator", "pracownicy", "przedstawiciele"],
    group: "dorośli",
  },
  { keywords: ["ogół", "mieszk", "społeczn", "społecze", "internauci", "odbiorcy mediów"], group: "ogół społeczeństwa" },
];

export const OTHER_AUDIENCE_GROUP = "inne niż wymienione";

// Nagłówki podziału na grupy w opisie adresatów, np. "Grupa I:" — nie są grupą odbiorców
const GROUP_HEADER = /^grupa\s*[\divxlc]*\s*:?$/i;

/**
 * Rozbija opis adresatów działania na standardowe grupy odbiorców z formularza GIS.
 */
export function mapToStandardGroups(audienceDescriptions: Iterable<string>): string[] {
  const mappedGroups = new Set<string>();

  for (const description of audienceDescriptions) {
    // Nawiasy zawierają doprecyzowania (wiek, forma), często z przecinkami — nie są osobnymi grupami
    const parts = description
      .replace(/\([^)]*\)/g, "")
      .split(/[,;\n]/)
      .map((part) => part.replace(/^grupa\s*[\divxlc]*\s*:\s*/i, "").trim())
      .filter((part) => part && !GROUP_HEADER.test(part));

    for (const part of parts) {
      const known = catalogGroupByName(part.replace(/\s*[-–]\s*\d+$/, ""));
      if (known) {
        mappedGroups.add(known.gis);
        continue;
      }
      const normalized = part.toLowerCase();
      const matched = GROUP_MATCHERS.find(({ keywords }) => keywords.some((keyword) => normalized.includes(keyword)));
      mappedGroups.add(matched ? matched.group : OTHER_AUDIENCE_GROUP);
    }
  }

  return Array.from(mappedGroups);
}
