import { useEffect, useState } from "react";
import { FileText, Copy, Edit, Package, Trash2 } from "lucide-react";
import { RowActionButton } from "@/components/ui/row-action-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { OzipzAction } from "../../../types/ozipz.types";

export interface ActionRowActionButtonsProps {
  row: OzipzAction;
  isClosed: boolean;
  locksStatus?: "loading" | "ready" | "error";
  canGenerateIzrz: boolean;
  isPub: boolean;
  isCancelled: boolean;
  onOpenIzrz: (action: OzipzAction) => void;
  /** Podane tylko dla działań z wydanymi materiałami – otwiera druk rozdzielnika z tym działaniem. */
  onPrintRozdzielnik?: (action: OzipzAction) => void;
  onEdit: (action: OzipzAction) => void;
  onDuplicate?: (action: OzipzAction) => void;
  onDelete: (id: string) => void | Promise<void>;
  /** Działanie ma dystrybucję zapisaną razem z nim, która po usunięciu zostanie w rejestrze. */
  hasLinkedDistribution?: boolean;
}

export function ActionRowActionButtons({
  row,
  isClosed,
  locksStatus = "ready",
  canGenerateIzrz,
  isPub,
  isCancelled,
  onOpenIzrz,
  onPrintRozdzielnik,
  onEdit,
  onDuplicate,
  onDelete,
  hasLinkedDistribution = false,
}: ActionRowActionButtonsProps) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  useEffect(() => { if (isClosed || locksStatus !== "ready") setIsConfirmOpen(false); }, [isClosed, locksStatus]);

  const isLocked = isClosed || locksStatus !== "ready";
  const lockReason = locksStatus === "error"
    ? "Nie można odczytać blokad miesięcy"
    : locksStatus === "loading" ? "Wczytywanie blokad miesięcy" : undefined;

  return (
    <>
      {/* Jeden rząd i stałe miejsca: ta sama ikona jest w każdym wierszu w tej samej kolumnie. */}
      <div className="-mt-1 flex items-center justify-end">
        {onPrintRozdzielnik && (
          <RowActionButton
            label="Drukuj rozdzielnik"
            tooltip="Drukuj rozdzielnik materiałów"
            icon={Package}
            className="size-6"
            onClick={() => onPrintRozdzielnik(row)}
          />
        )}
        <RowActionButton
          label="Karta IZRZ / Drukuj"
          tooltip={isPub ? "Publikacja nie wymaga IZRZ" : isCancelled ? "Działanie odwołane" : undefined}
          icon={FileText}
          className="size-6 disabled:opacity-30"
          disabled={!canGenerateIzrz}
          onClick={() => onOpenIzrz(row)}
        />
        <RowActionButton
          label="Edytuj działanie"
          tooltip={lockReason ?? (isClosed ? "Miesiąc zablokowany – kliknij wiersz, aby podejrzeć" : undefined)}
          icon={Edit}
          className="size-6 disabled:opacity-30"
          disabled={isLocked}
          onClick={() => onEdit(row)}
        />
        {onDuplicate && (
          <RowActionButton label="Kopiuj zadanie" icon={Copy} className="size-6" onClick={() => onDuplicate(row)} />
        )}
        <RowActionButton
          label="Usuń działanie"
          tooltip={lockReason ?? (isClosed ? "Miesiąc zablokowany" : undefined)}
          icon={Trash2}
          className="size-6 text-muted-foreground disabled:opacity-30"
          tone="destructive"
          disabled={isLocked}
          onClick={() => setIsConfirmOpen(true)}
        />
      </div>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={() => isClosed || locksStatus !== "ready" ? Promise.reject(new Error(isClosed ? "Miesiąc jest zablokowany." : "Nie można odczytać blokad miesięcy.")) : onDelete(row.id)}
        title="Usuń działanie"
        description={
          <span>
            Czy na pewno chcesz usunąć działanie{" "}
            <strong>«{row.title || "Bez tytułu"}»</strong>?
            Można je potem przywrócić w zakładce „Historia zmian i kosz”.
            {hasLinkedDistribution && " Powiązana dystrybucja materiałów zostanie w rejestrze jako osobny wpis i nadal będzie liczona w sprawozdaniach."}
          </span>
        }
        variant="destructive"
        confirmLabel="Usuń"
        cancelLabel="Anuluj"
      />
    </>
  );
}
