import ExcelJS from "exceljs";
import { csvCell } from "@/lib/csv";
import type { OfficialRegisterKey, OzipzAction, OzipzFacility } from "../types/ozipz.types";
import { OFFICIAL_REGISTERS_CONFIG, INFORMACJE_OFFICIAL_FOOTER } from "./registerConfig";
import { downloadBlob } from "./downloadHelper";
import { formatDatePl, getTodayIsoDate } from "./dateUtils";
import { isProgramAction } from "./calculators/jrwaClassification";
import { topicText } from "./topicText";

export function formatActionIzrzNumber(action: OzipzAction): string {
  if (action.izrzSign && action.izrzSign.trim()) return action.izrzSign.trim();
  return "—";
}

/** Rodzaj jak w załącznikach i rejestrze działań: decyduje rodzaj symbolu JRWA programu, nie samo wybranie programu. */
export function formatActionInterventionType(action: OzipzAction): "programowa" | "nieprogramowa" {
  return isProgramAction(action) ? "programowa" : "nieprogramowa";
}

/** Data w rejestrze (DD.MM.RRRR); nietypowy zapis zostaje bez zmian. */
export function formatActionRegisterDate(action: OzipzAction): string {
  return formatDatePl(action.date, action.date || "");
}

/** W Excelu prawdziwa data, żeby dało się po niej sortować i filtrować. */
function excelDate(action: OzipzAction): Date | string {
  return /^\d{4}-\d{2}-\d{2}/.test(action.date || "") ? new Date(`${action.date.slice(0, 10)}T00:00:00Z`) : action.date || "";
}

export function formatActionPrzedmiot(action: OzipzAction): string {
  const parts: string[] = [];
  if (action.title && action.title.trim()) parts.push(action.title.trim());
  const topic = topicText(action.topic);
  if (topic && !parts.includes(topic)) parts.push(topic);
  if (action.actionType && action.actionType.trim() && !parts.includes(action.actionType.trim())) {
    parts.push(`[${action.actionType.trim()}]`);
  }
  return parts.join(" - ") || "—";
}

export function formatActionLocationDetails(
  action: OzipzAction,
  facility?: OzipzFacility | null
): string {
  if (facility) {
    const parts: string[] = [facility.name];
    if (facility.address) parts.push(facility.address);
    if (facility.postalCode || facility.city) {
      parts.push([facility.postalCode, facility.city].filter(Boolean).join(" "));
    }
    if (facility.municipality && facility.municipality !== facility.city) {
      parts.push(`gm. ${facility.municipality}`);
    }
    return parts.filter(Boolean).join(", ");
  }

  const parts: string[] = [];
  if (action.facilityName) parts.push(action.facilityName);
  if (action.municipality) parts.push(`gm. ${action.municipality}`);
  return parts.filter(Boolean).join(", ") || "—";
}

export function formatActionRecipientCount(action: OzipzAction): number {
  return Number(action.participantsCount) || 0;
}

export interface RegisterExportOptions {
  /** Podstawa urzędowa rejestru informacji. */
  footer?: string;
  /** Rok i miesiąc wybrane w filtrze – trafiają do tytułu i nazwy pliku. */
  year?: string;
  month?: string;
}

function registerTitleForPeriod(title: string, year?: string, month?: string): string {
  if (!year) return title;
  return month ? `${title} – ${month.padStart(2, "0")}.${year}` : `${title} – rok ${year}`;
}

function periodForFileName(year?: string, month?: string): string {
  if (!year) return "";
  return month ? `za-${year}-${month.padStart(2, "0")}_` : `rok-${year}_`;
}

export function exportRegisterToCsv(
  registerKey: OfficialRegisterKey,
  actions: OzipzAction[],
  facilitiesMap: Map<string, OzipzFacility>,
  { footer = INFORMACJE_OFFICIAL_FOOTER, year, month }: RegisterExportOptions = {}
): void {
  const meta = OFFICIAL_REGISTERS_CONFIG[registerKey];
  let headers: string[];
  let rows: string[][];

  if (registerKey === "informacje") {
    headers = [
      "Lp.",
      "Nr informacji",
      "Data realizacji zadania",
      "Przedmiot sprawy",
      "Rodzaj interwencji",
      "Liczba odbiorców",
      "Osoba odpowiedzialna",
      "Uwagi",
    ];
    rows = actions.map((a, idx) => [
      String(idx + 1),
      formatActionIzrzNumber(a),
      formatActionRegisterDate(a),
      formatActionPrzedmiot(a),
      formatActionInterventionType(a),
      String(formatActionRecipientCount(a)),
      a.leadEducator || "",
      a.notes || "",
    ]);
  } else if (registerKey === "publikacje") {
    headers = [
      "Lp.",
      "Data publikacji informacji",
      "Tematyka informacji",
      "Osoba odpowiedzialna",
      "Uwagi",
    ];
    rows = actions.map((a, idx) => [
      String(idx + 1),
      formatActionRegisterDate(a),
      formatActionPrzedmiot(a),
      a.leadEducator || "",
      a.notes || "",
    ]);
  } else {
    headers = [
      "Nr protokołu",
      "Data protokołu",
      "Przedmiot wizytacji",
      "Dane wizytowanej placówki",
      "Osoba odpowiedzialna",
      "Uwagi",
    ];
    rows = actions.map((a) => {
      const fac = a.facilityId ? facilitiesMap.get(a.facilityId) : null;
      return [
        formatActionIzrzNumber(a),
        formatActionRegisterDate(a),
        formatActionPrzedmiot(a),
        formatActionLocationDetails(a, fac),
        a.leadEducator || "",
        a.notes || "",
      ];
    });
  }

  const csvContent =
    "\uFEFF" +
    [
      `# ${registerTitleForPeriod(meta.title, year, month)}`,
      ...(registerKey === "informacje" ? [`# ${footer}`] : []),
      headers.map(csvCell).join(";"),
      ...rows.map((r) => r.map(csvCell).join(";")),
    ].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `rejestr_${registerKey}_${periodForFileName(year, month)}${getTodayIsoDate()}.csv`);
}

export async function exportRegisterToExcel(
  registerKey: OfficialRegisterKey,
  actions: OzipzAction[],
  facilitiesMap: Map<string, OzipzFacility>,
  { footer = INFORMACJE_OFFICIAL_FOOTER, year, month }: RegisterExportOptions = {}
): Promise<void> {
  const meta = OFFICIAL_REGISTERS_CONFIG[registerKey];
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(meta.label);

  // Tytuł rejestru
  worksheet.addRow([registerTitleForPeriod(meta.title, year, month)]);
  worksheet.getRow(1).font = { bold: true, size: 14 };

  if (registerKey === "informacje") {
    worksheet.addRow([footer]);
    worksheet.getRow(2).font = { italic: true, size: 9, color: { argb: "FF555555" } };
    worksheet.addRow([]); // pusta linia
  } else {
    worksheet.addRow([]);
  }

  if (registerKey === "informacje") {
    const headerRow = worksheet.addRow([
      "Lp.",
      "Nr informacji",
      "Data realizacji zadania",
      "Przedmiot sprawy",
      "Rodzaj interwencji",
      "Liczba odbiorców",
      "Osoba odpowiedzialna",
      "Uwagi",
    ]);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE0F2FE" },
    };

    actions.forEach((a, idx) => {
      worksheet.addRow([
        idx + 1,
        formatActionIzrzNumber(a),
        excelDate(a),
        formatActionPrzedmiot(a),
        formatActionInterventionType(a),
        formatActionRecipientCount(a),
        a.leadEducator || "",
        a.notes || "",
      ]);
    });
  } else if (registerKey === "publikacje") {
    const headerRow = worksheet.addRow([
      "Lp.",
      "Data publikacji informacji",
      "Tematyka informacji",
      "Osoba odpowiedzialna",
      "Uwagi",
    ]);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE0F2FE" },
    };

    actions.forEach((a, idx) => {
      worksheet.addRow([
        idx + 1,
        excelDate(a),
        formatActionPrzedmiot(a),
        a.leadEducator || "",
        a.notes || "",
      ]);
    });
  } else {
    const headerRow = worksheet.addRow([
      "Nr protokołu",
      "Data protokołu",
      "Przedmiot wizytacji",
      "Dane wizytowanej placówki",
      "Osoba odpowiedzialna",
      "Uwagi",
    ]);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE0F2FE" },
    };

    actions.forEach((a) => {
      const fac = a.facilityId ? facilitiesMap.get(a.facilityId) : null;
      worksheet.addRow([
        formatActionIzrzNumber(a),
        excelDate(a),
        formatActionPrzedmiot(a),
        formatActionLocationDetails(a, fac),
        a.leadEducator || "",
        a.notes || "",
      ]);
    });
  }

  // Automatyczna szerokość kolumn
  worksheet.columns.forEach((column) => {
    let maxLength = 12;
    column.eachCell?.({ includeEmpty: true }, (cell) => {
      if (cell.value instanceof Date) {
        cell.numFmt = "dd.mm.yyyy";
        cell.alignment = { horizontal: "left" };
        return;
      }
      const len = cell.value ? String(cell.value).length : 0;
      if (len > maxLength) maxLength = Math.min(len + 3, 50);
    });
    column.width = maxLength;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, `rejestr_${registerKey}_${periodForFileName(year, month)}${getTodayIsoDate()}.xlsx`);
}
