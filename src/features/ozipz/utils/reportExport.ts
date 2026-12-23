import type { OzipzAction } from "../types/ozipz.types";
import { getActionEzdState, type ActionEzdState } from "../components/actions/actionEzdStatus";
import { csvCell } from "@/lib/csv";
import { downloadBlob } from "./downloadHelper";
import { downloadFullReportWorkbook } from "./reportAnnex";

const EZD_STATE_LABELS: Record<ActionEzdState, string> = {
  registered: "W EZD",
  pending: "Do EZD",
  not_applicable: "Nie dotyczy",
  publication: "Nie dotyczy",
};

function recipientCount(action: OzipzAction) {
  return (Number(action.participantsCount) || 0);
}

function materialCount(action: OzipzAction) {
  return Number(action.materialsDistributedCount) || 0;
}

/** `detailed` dokłada miejsce, program i prowadzącego (eksport z rejestru działań). */
export function buildHealthPromotionReportCsv(actions: readonly OzipzAction[], { detailed = false } = {}) {
  const header = ["Data", "Zadanie", "JRWA", "Forma", "Status", "Działania", "Odbiorcy", "Materiały",
    ...(detailed ? ["Placówka", "Gmina", "Program", "Prowadzący", "Nr IZRZ", "Status EZD"] : [])];
  const rows = actions.map((action) => [
    action.date,
    action.title,
    action.jrwaSign || action.jrwaCaseId || "",
    action.actionType || "",
    action.status || "wykonane",
    Number(action.numberOfActions) || 1,
    recipientCount(action),
    materialCount(action),
    ...(detailed ? [
      action.facilityName || "",
      action.municipality || "",
      action.programName || "",
      action.leadEducator || "",
      action.izrzSign || "",
      EZD_STATE_LABELS[getActionEzdState(action)],
    ] : []),
  ]);
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
}

export function downloadHealthPromotionReportCsv(
  actions: readonly OzipzAction[],
  year: number,
  months: readonly number[]
) {
  const period = months.length === 12 ? String(year) : `${year}-${months.join("-") || "brak"}`;
  downloadBlob(
    new Blob([buildHealthPromotionReportCsv(actions)], { type: "text/csv;charset=utf-8" }),
    `sprawozdanie-promocja-zdrowia-${period}.csv`
  );
}

export async function downloadHealthPromotionReportWorkbook(
  actions: readonly OzipzAction[],
  year: number,
  months: readonly number[],
  preparedBy: string,
  _reportMode?: string,
  _annexNumber: 1 | 2 = 1
) {
  await downloadFullReportWorkbook(actions, year, months, preparedBy);
}
