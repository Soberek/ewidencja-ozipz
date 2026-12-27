import type { ColumnDef, TableDensity } from "@/components/ui/data-table";
import type { OzipzAction } from "../../../types/ozipz.types";
import { isMonthClosed } from "../../../utils/dateUtils";
import { isActionCancelled } from "../../../utils/calculators/actionMetrics";
import { isProgramAction } from "../../../utils/calculators/jrwaClassification";
import { isPublicationActionType, normalizeActionType } from "../editor/editorUtils";
import { ActionRowActionButtons } from "./ActionRowActionButtons";
import { ActionCell, DateCell, FacilityCell, JrwaSignCell, ParticipantsCell } from "./ActionTableCells";

/**
 * Pola urzędowego rejestru: eksport CSV i lista „Sortuj”. Nazwy i kolejność odpowiadają arkuszowi,
 * a widoczna tabela łączy te same pola w mniej kolumn (patrz `createActionColumns`).
 */
export const ACTION_DATA_COLUMNS: ColumnDef<OzipzAction>[] = [
  {
    id: "izrzSign",
    header: "Nr informacji",
    accessorKey: "izrzSign",
    sortFn: (a, b) => {
      const signA = a.izrzSign?.replace(/^IZRZ:\s*/i, "").trim() || "";
      const signB = b.izrzSign?.replace(/^IZRZ:\s*/i, "").trim() || "";
      if (!signA && !signB) return 0;
      if (!signA) return 1;
      if (!signB) return -1;
      return signA.localeCompare(signB, "pl", { numeric: true });
    },
  },
  {
    id: "jrwaSign",
    header: "Numer sprawy JRWA",
    accessorKey: "jrwaSign",
    sortFn: (a, b) => {
      const signA = a.jrwaSign?.trim() || "";
      const signB = b.jrwaSign?.trim() || "";
      if (!signA && !signB) return 0;
      if (!signA) return 1;
      if (!signB) return -1;
      return signA.localeCompare(signB, "pl", { numeric: true });
    },
  },
  {
    id: "programName",
    header: "Nazwa programu",
    accessorKey: "programName",
    sortFn: (a, b) => {
      const progA = a.programName || a.campaignName || "";
      const progB = b.programName || b.campaignName || "";
      if (!progA && !progB) return 0;
      if (!progA) return 1;
      if (!progB) return -1;
      return progA.localeCompare(progB, "pl");
    },
  },
  {
    id: "actionType",
    header: "Działanie",
    accessorKey: "actionType",
    sortFn: (a, b) => normalizeActionType(a.actionType).localeCompare(normalizeActionType(b.actionType), "pl"),
  },
  {
    id: "numberOfActions",
    header: "Liczba działań",
    accessorFn: (row) => Number(row.numberOfActions || 1),
    sortFn: (a, b) => Number(a.numberOfActions || 1) - Number(b.numberOfActions || 1),
  },
  {
    id: "participantsCount",
    header: "Liczba odbiorców",
    accessorFn: (row) => Number(row.participantsCount || 0),
    sortFn: (a, b) => Number(a.participantsCount || 0) - Number(b.participantsCount || 0),
  },
  {
    id: "date",
    header: "Data",
    accessorKey: "date",
    sortFn: (a, b) => (a.date || "").localeCompare(b.date || "") || (a.id || "").localeCompare(b.id || ""),
  },
  {
    id: "facilityName",
    header: "Lokalizacja",
    accessorKey: "facilityName",
  },
];

/** Sortowanie nagłówka widocznej kolumny – to samo co w liście „Sortuj”. */
const sortBy = (id: string): Pick<ColumnDef<OzipzAction>, "id" | "accessorKey" | "accessorFn" | "sortFn"> => {
  const { accessorKey, accessorFn, sortFn } = ACTION_DATA_COLUMNS.find((column) => column.id === id)!;
  return { id, accessorKey, accessorFn, sortFn };
};

export interface CreateActionColumnsOptions {
  onToggleSelect: (id: string, checked: boolean) => void;
  onSelectAll: (checked: boolean) => void;
  isAllSelected: boolean;
  closedMonths: Set<string>;
  locksStatus?: "loading" | "ready" | "error";
  copiedSignId: string | null;
  onCopySign: (id: string, sign: string) => void;
  onOpenIzrz: (action: OzipzAction) => void;
  /** Zwraca funkcję druku rozdzielnika dla wiersza z wydanymi materiałami albo undefined. */
  getRozdzielnikPrinter?: (action: OzipzAction) => (() => void) | undefined;
  onEdit: (action: OzipzAction) => void;
  onDuplicate?: (action: OzipzAction) => void;
  onDelete: (id: string) => void;
  density?: TableDensity;
  /** Wszystkie działania po id — żeby dystrybucja pokazała działanie, z którym została zapisana (także gdy jest odfiltrowane). */
  actionsById?: ReadonlyMap<string, OzipzAction>;
  /** Dystrybucja zapisana razem z działaniem, po id działania głównego. */
  linkedDistributionByActionId?: ReadonlyMap<string, OzipzAction>;
  /** Rodzaj symboli JRWA ze słownika – oznaczenie programowe/nieprogramowe jak w sprawozdaniach. */
  jrwaKindMap?: ReadonlyMap<string, "PROGRAMOWE" | "NIEPROGRAMOWE">;
}

export function createActionColumns(options: CreateActionColumnsOptions): ColumnDef<OzipzAction>[] {
  const {
    onToggleSelect,
    onSelectAll,
    isAllSelected,
    closedMonths,
    locksStatus = "ready",
    copiedSignId,
    onCopySign,
    onOpenIzrz,
    getRozdzielnikPrinter,
    onEdit,
    onDuplicate,
    onDelete,
    density = "normal",
    actionsById,
    linkedDistributionByActionId,
    jrwaKindMap,
  } = options;

  return [
    {
      id: "select",
      header: (
        <input
          type="checkbox"
          checked={isAllSelected}
          onChange={(e) => onSelectAll(e.target.checked)}
          className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
          title="Zaznacz wszystkie widoczne"
          aria-label="Zaznacz wszystkie widoczne działania"
        />
      ),
      // Stan zaznaczenia przychodzi z DataTable (selectedIds), więc kolumny nie przebudowują się przy każdym kliknięciu.
      cell: ({ row, isSelected }) => (
        <input
          type="checkbox"
          checked={Boolean(isSelected)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            e.stopPropagation();
            onToggleSelect(row.id, e.target.checked);
          }}
          className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
          aria-label={`Zaznacz działanie: ${row.title}`}
        />
      ),
      width: "40px",
    },
    {
      ...sortBy("date"),
      header: "Data",
      width: "8em",
      cell: ({ row }) => <DateCell row={row} isClosed={isMonthClosed(row.date, closedMonths)} />,
    },
    {
      // Bez szerokości: opis działania bierze całe wolne miejsce.
      ...sortBy("actionType"),
      header: "Działanie",
      cell: ({ row, density: cellDensity }) => (
        <ActionCell
          row={row}
          kind={isProgramAction(row, jrwaKindMap) ? "PROGRAMOWE" : "NIEPROGRAMOWE"}
          density={cellDensity ?? density}
          actionsById={actionsById}
          linkedDistributionByActionId={linkedDistributionByActionId}
          onEdit={onEdit}
        />
      ),
    },
    {
      ...sortBy("facilityName"),
      header: "Miejsce",
      width: "20em",
      cell: ({ row, density: cellDensity }) => <FacilityCell row={row} density={cellDensity ?? density} />,
    },
    {
      ...sortBy("participantsCount"),
      header: "Odbiorcy",
      width: "8.5em",
      align: "right",
      cell: ({ row }) => <ParticipantsCell row={row} />,
    },
    {
      ...sortBy("jrwaSign"),
      header: "Sprawa",
      width: "15.5em",
      cell: ({ row }) => <JrwaSignCell row={row} copiedSignId={copiedSignId} onCopySign={onCopySign} />,
    },
    {
      id: "actions",
      header: <span className="sr-only">Akcje</span>,
      width: "140px",
      cell: ({ row }) => {
        const isClosed = isMonthClosed(row.date, closedMonths);
        const isPub = isPublicationActionType(row);
        const isCancelled = isActionCancelled(row.status);
        const canGenerateIzrz = !isPub && !isCancelled;

        return (
          <ActionRowActionButtons
            row={row}
            isClosed={isClosed}
            locksStatus={locksStatus}
            canGenerateIzrz={canGenerateIzrz}
            isPub={isPub}
            isCancelled={isCancelled}
            onOpenIzrz={onOpenIzrz}
            onPrintRozdzielnik={getRozdzielnikPrinter?.(row) ? () => getRozdzielnikPrinter(row)?.() : undefined}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
            hasLinkedDistribution={linkedDistributionByActionId?.has(row.id)}
          />
        );
      },
    },
  ];
}
