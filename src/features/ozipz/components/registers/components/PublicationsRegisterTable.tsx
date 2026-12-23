import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import type { OzipzAction } from "../../../types/ozipz.types";
import { formatActionPrzedmiot, formatActionRegisterDate } from "../../../utils/registerPresentation";
import { topicText } from "../../../utils/topicText";

export interface PublicationsRegisterTableProps {
  actions: OzipzAction[];
  onActionClick: (action: OzipzAction) => void;
}

export function PublicationsRegisterTable({
  actions,
  onActionClick,
}: PublicationsRegisterTableProps) {
  const columns: ColumnDef<OzipzAction>[] = [
    {
      id: "lp",
      header: "Lp.",
      width: "50px",
      align: "center",
      cell: ({ row }) => {
        // Lista jest od najnowszych, a Lp. rośnie chronologicznie – jak na wydruku i w eksporcie.
        const index = actions.findIndex((a) => a.id === row.id);
        return <span className="text-xs font-mono font-medium text-muted-foreground">{actions.length - index}</span>;
      },
    },
    {
      id: "date",
      header: "Data publikacji informacji",
      width: "160px",
      sortable: true,
      accessorKey: "date",
      cell: ({ row }) => (
        <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
          {formatActionRegisterDate(row) || "—"}
        </span>
      ),
    },
    {
      id: "topic",
      header: "Tematyka informacji",
      minWidth: "260px",
      sortable: true,
      accessorFn: (row) => formatActionPrzedmiot(row),
      cell: ({ row }) => {
        const subject = topicText(row.topic) || row.title || formatActionPrzedmiot(row) || "—";
        return (
          <div className="min-w-[200px] max-w-[340px] space-y-0.5">
            <span
              className="text-xs font-semibold text-foreground leading-tight line-clamp-2 break-words block"
              title={topicText(row.topic) || subject}
            >
              {row.title || topicText(row.topic) || formatActionPrzedmiot(row)}
            </span>
            {topicText(row.topic) && topicText(row.topic) !== row.title ? (
              <span
                className="text-[11px] text-muted-foreground line-clamp-1 truncate block"
                title={topicText(row.topic)}
              >
                {topicText(row.topic)}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "leadEducator",
      header: "Osoba odpowiedzialna",
      width: "180px",
      sortable: true,
      accessorKey: "leadEducator",
      cell: ({ row }) => {
        const educatorText = row.leadEducator || "—";
        return (
          <span
            className="text-xs font-medium text-foreground truncate block max-w-[170px]"
            title={educatorText}
          >
            {educatorText}
          </span>
        );
      },
    },
    {
      id: "notes",
      header: "Uwagi",
      width: "140px",
      cell: ({ row }) => {
        const notesText = row.notes || "—";
        return (
          <span
            className="text-[11px] text-muted-foreground truncate block max-w-[130px]"
            title={row.notes || notesText}
          >
            {row.notes || ""}
          </span>
        );
      },
    },
  ];

  return (
    <DataTable
      data={actions}
      columns={columns}
      keyExtractor={(item) => item.id}
      defaultSortField="date"
      defaultSortDirection="desc"
      entityLabel="publikacji medialnych"
      totalCount={actions.length}
      onRowClick={onActionClick}
      rowClassName={() => "hover:bg-muted/40 cursor-pointer transition-colors"}
    />
  );
}
