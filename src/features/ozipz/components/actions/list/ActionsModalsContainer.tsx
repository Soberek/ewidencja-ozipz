import type { OzipzAction, OzipzDistribution } from "../../../types/ozipz.types";
import { ActionsMonthManagementModal } from "./ActionsMonthManagementModal";
import { IzrzDocumentDialog } from "../IzrzDocumentDialog";
import { RozdzielnikBlankietDialog } from "../../materials/RozdzielnikBlankietDialog";

export interface ActionsModalsContainerProps {
  isMonthModalOpen: boolean;
  onCloseMonthModal: () => void;
  closedMonths: Set<string>;
  onToggleMonthLock: (monthKey: string) => void;
  onCloseYear?: (year: number) => void;
  monthsYear?: number;
  locksStatus: "loading" | "ready" | "error";
  pendingMonth: string | null;
  onRetryMonthLocks: () => void;
  selectedIzrzAction: OzipzAction | null;
  onCloseIzrzDialog: () => void;
  selectedBlankietDistribution: OzipzDistribution | null;
  onCloseBlankietDialog: () => void;
}

/** Zamyka się poprzedni miesiąc, więc w styczniu okno otwiera się na minionym roku. */
const yearOfPreviousMonth = () => {
  const now = new Date();
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
};

export function ActionsModalsContainer({
  isMonthModalOpen,
  onCloseMonthModal,
  closedMonths,
  onToggleMonthLock,
  onCloseYear,
  monthsYear,
  locksStatus,
  pendingMonth,
  onRetryMonthLocks,
  selectedIzrzAction,
  onCloseIzrzDialog,
  selectedBlankietDistribution,
  onCloseBlankietDialog,
}: ActionsModalsContainerProps) {
  return (
    <>
      <ActionsMonthManagementModal
        isOpen={isMonthModalOpen}
        onClose={onCloseMonthModal}
        key={monthsYear}
        currentYear={monthsYear ?? yearOfPreviousMonth()}
        closedMonths={closedMonths}
        onToggleMonthLock={onToggleMonthLock}
        onCloseYear={onCloseYear}
        locksStatus={locksStatus}
        pendingMonth={pendingMonth}
        onRetry={onRetryMonthLocks}
      />

      {selectedIzrzAction && (
        <IzrzDocumentDialog
          key={selectedIzrzAction.id}
          isOpen={Boolean(selectedIzrzAction)}
          onClose={onCloseIzrzDialog}
          action={selectedIzrzAction}
        />
      )}

      {selectedBlankietDistribution && (
        <RozdzielnikBlankietDialog
          open={Boolean(selectedBlankietDistribution)}
          onOpenChange={(open) => !open && onCloseBlankietDialog()}
          distribution={selectedBlankietDistribution}
        />
      )}
    </>
  );
}
