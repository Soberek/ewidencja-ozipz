import type { ReactNode } from "react";
import { Check, Copy, CornerDownRight, Lock, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TableDensity } from "@/components/ui/data-table";
import { cn } from "@/lib/utils";
import type { OzipzAction } from "../../../types/ozipz.types";
import { formatDatePl, safeParseDate } from "../../../utils/dateUtils";
import type { ProgramKind } from "../../programs/components/ProgramKindBadge";
import { isPublicationActionType, normalizeActionType } from "../editor/editorUtils";
import { getActionEzdState } from "../actionEzdStatus";
import { ACTION_STATUS_CONFIG, EzdStatus, getActionTypeSolidColor } from "./ActionTableBadges";

// Jeden formatter zamiast toLocaleString w każdej komórce (tworzenie Intl przy każdym wywołaniu jest kosztowne).
/** Druga linia komórki: mniejsza i spokojniejsza, żeby wzrok szedł po pierwszych liniach. */
const SUB = "text-[0.92em] text-muted-foreground";

const PL_WEEKDAY = new Intl.DateTimeFormat("pl-PL", { weekday: "long" });
const PL_NUMBER = new Intl.NumberFormat("pl-PL");

/** Numer karty informacji bez przedrostka „IZRZ:”. */
function informationNumber(action?: OzipzAction): string {
  return action?.izrzSign?.replace(/^IZRZ:\s*/i, "").trim() ?? "";
}

function describeAction(action: OzipzAction): string {
  const sign = informationNumber(action);
  return [
    normalizeActionType(action.actionType),
    action.date ? formatDatePl(action.date) : "",
    sign ? `nr ${sign}` : "",
  ].filter(Boolean).join(", ");
}

function LinkedActionChip({ label, title, onOpen }: { label: ReactNode; title: string; onOpen?: () => void }) {
  return (
    <button
      type="button"
      disabled={!onOpen}
      onClick={(e) => {
        e.stopPropagation();
        onOpen?.();
      }}
      className="inline-flex max-w-full items-center gap-1 rounded-md bg-warning/10 px-1.5 text-[0.85em] font-medium leading-normal text-warning cursor-pointer hover:bg-warning/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-warning/10"
      title={title}
    >
      {label}
    </button>
  );
}

export function DateCell({ row, isClosed }: { row: OzipzAction; isClosed: boolean }) {
  const date = safeParseDate(row.date);
  return (
    <div className="whitespace-nowrap">
      <div className="flex items-center gap-1 font-medium tabular-nums text-foreground">
        {row.date ? formatDatePl(row.date) : "—"}
        {isClosed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Lock className="size-3 shrink-0 text-warning" aria-label="Miesiąc zablokowany" />
            </TooltipTrigger>
            <TooltipContent>Miesiąc zablokowany</TooltipContent>
          </Tooltip>
        )}
      </div>
      {date && <div className={SUB}>{PL_WEEKDAY.format(date)}</div>}
    </div>
  );
}

/** Najważniejsza komórka wiersza: forma działania, pod nią program lub temat. */
export function ActionCell({ row, kind, density, actionsById, linkedDistributionByActionId, onEdit }: {
  row: OzipzAction;
  kind: ProgramKind;
  density: TableDensity;
  actionsById?: ReadonlyMap<string, OzipzAction>;
  linkedDistributionByActionId?: ReadonlyMap<string, OzipzAction>;
  onEdit: (action: OzipzAction) => void;
}) {
  const parent = row.linkedActionId ? actionsById?.get(row.linkedActionId) : undefined;
  const distribution = linkedDistributionByActionId?.get(row.id);
  const form = normalizeActionType(row.actionType);
  const count = Number(row.numberOfActions || 1);
  const status = row.status ? ACTION_STATUS_CONFIG[row.status] : undefined;
  const subject = row.programName || row.campaignName || row.title;
  const detail = row.programName
    ? row.campaignName || (row.title !== form ? row.title : undefined)
    : undefined;

  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full dark:brightness-150"
            style={{ backgroundColor: getActionTypeSolidColor(row.actionType) }}
          />
          <span data-testid="action-form">{form}</span>
        </span>
        {count > 1 && (
          <span className="rounded-md bg-secondary px-1.5 text-[0.85em] font-medium tabular-nums text-foreground" title={`Liczba działań: ${count}`}>
            × {count}
          </span>
        )}
        <span className={cn("text-[0.85em]", kind === "PROGRAMOWE" ? "font-medium text-success" : "text-muted-foreground")}>
          {kind.toLowerCase()}
        </span>
        {status && <Badge variant="outline" className={cn("px-1.5 py-0 text-[0.85em]", status.className)}>{status.label}</Badge>}
        {row.linkedActionId && (
          <LinkedActionChip
            label={
              <>
                <CornerDownRight className="size-3 shrink-0" />
                <span className="truncate">
                  {parent ? `z działania ${informationNumber(parent) || normalizeActionType(parent.actionType)}` : "z innego działania"}
                </span>
              </>
            }
            title={parent
              ? `Dystrybucja dodana razem z działaniem: ${describeAction(parent)}. Kliknij, aby otworzyć to działanie.`
              : "Dystrybucja dodana razem z innym działaniem."}
            onOpen={parent ? () => onEdit(parent) : undefined}
          />
        )}
        {distribution && (
          <LinkedActionChip
            label={
              <>
                <Package className="size-3 shrink-0" />
                <span className="truncate">
                  + dystrybucja
                  {Number(distribution.materialsDistributedCount || 0) > 0 && ` (${PL_NUMBER.format(Number(distribution.materialsDistributedCount))} szt.)`}
                </span>
              </>
            }
            title={`Z tym działaniem zapisano dystrybucję materiałów: ${describeAction(distribution)}. Kliknij, aby ją otworzyć.`}
            onOpen={() => onEdit(distribution)}
          />
        )}
      </div>
      {subject && subject !== form && (
        <div className={cn("break-words text-foreground", density === "compact" ? "line-clamp-1" : "line-clamp-2")} title={[subject, detail].filter(Boolean).join(" · ")}>
          <span>{subject}</span>
          {detail && detail !== subject && (
            <span className={SUB}> · <span>{detail}</span></span>
          )}
        </div>
      )}
    </div>
  );
}

export function FacilityCell({ row, density }: { row: OzipzAction; density: TableDensity }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <div
        className={cn("break-words text-foreground", density === "compact" ? "line-clamp-1" : "line-clamp-2")}
        title={row.facilityName || undefined}
      >
        {row.facilityName || "Placówka nieokreślona"}
      </div>
      {(row.municipality || row.audienceGroup) && (
        <div className={cn("truncate", SUB)} title={row.audienceGroup ? `Grupa odbiorców: ${row.audienceGroup}` : undefined}>
          {row.municipality && <span>gm. {row.municipality}</span>}
          {row.municipality && row.audienceGroup && " · "}
          {row.audienceGroup && <span>{row.audienceGroup}</span>}
        </div>
      )}
    </div>
  );
}

export function ParticipantsCell({ row }: { row: OzipzAction }) {
  const odb = Number(row.participantsCount || 0);
  const mat = Number(row.materialsDistributedCount || 0);

  return (
    <div className="whitespace-nowrap text-right tabular-nums">
      <div className="font-semibold text-foreground">
        {PL_NUMBER.format(odb)} <span className="font-normal text-muted-foreground">{isPublicationActionType(row) ? "wyśw." : "os."}</span>
      </div>
      {mat > 0 && (
        <div className={cn("inline-flex items-center gap-1", SUB)} title={`Wydane materiały (MAT): ${mat}`}>
          <Package className="size-3 shrink-0" />
          {PL_NUMBER.format(mat)} szt.
        </div>
      )}
    </div>
  );
}

/** Obieg kancelaryjny w jednym miejscu: znak sprawy, numer informacji i stan w EZD. */
export function JrwaSignCell({ row, copiedSignId, onCopySign }: {
  row: OzipzAction;
  copiedSignId: string | null;
  onCopySign: (id: string, sign: string) => void;
}) {
  const ezdState = getActionEzdState(row);
  const number = informationNumber(row);

  return (
    <div className="min-w-0 space-y-0.5">
      {row.jrwaSign && (
        <div className="flex min-w-0 items-center gap-1 tabular-nums text-foreground">
          <span className="truncate" title={row.jrwaSign}>{row.jrwaSign}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCopySign(row.id, row.jrwaSign || "");
            }}
            className={cn(
              "shrink-0 cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              copiedSignId === row.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            )}
            title="Kopiuj znak JRWA"
            aria-label="Kopiuj znak JRWA"
          >
            {copiedSignId === row.id ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
          </button>
        </div>
      )}
      <div className={cn("flex flex-wrap items-center gap-x-2", SUB)}>
        {number && <span className="tabular-nums" title="Numer informacji (IZRZ)">nr <span className="font-medium text-foreground">{number}</span></span>}
        <EzdStatus state={ezdState} />
      </div>
    </div>
  );
}
