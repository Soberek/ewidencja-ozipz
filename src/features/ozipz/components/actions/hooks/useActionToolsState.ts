import { useState, useCallback } from "react";
import { toast } from "sonner";
import { copyTextToClipboard } from "../../../utils/emailUtils";
import { useOzipzDbStore } from "../../../store/useOzipzDbStore";
import { useClosedMonths } from "./useClosedMonths";

export function useActionToolsState() {
  const [isMonthModalOpen, setIsMonthModalOpen] = useState(false);
  const { closedMonths, status: locksStatus, refresh: refreshClosedMonths } = useClosedMonths();
  const setMonthClosed = useOzipzDbStore((state) => state.setMonthClosed);
  const [pendingMonth, setPendingMonth] = useState<string | null>(null);

  const toggleMonthLock = useCallback(async (monthKey: string) => {
    if (pendingMonth) return;
    setPendingMonth(monthKey);
    try {
      if (!(await refreshClosedMonths())) throw new Error("Nie można odczytać blokad miesięcy.");
      const isClosed = useOzipzDbStore.getState().closedMonths.includes(monthKey);
      await setMonthClosed(monthKey, !isClosed);
    } catch {
      toast.error("Nie udało się zmienić blokady miesiąca.");
    } finally {
      setPendingMonth(null);
    }
  }, [pendingMonth, refreshClosedMonths, setMonthClosed]);

  const closeYear = useCallback(async (year: number) => {
    if (pendingMonth) return;
    setPendingMonth(String(year));
    try {
      if (!(await refreshClosedMonths())) throw new Error("Nie można odczytać blokad miesięcy.");
      const closed = new Set(useOzipzDbStore.getState().closedMonths);
      for (let month = 1; month <= 12; month++) {
        const monthKey = `${year}-${String(month).padStart(2, "0")}`;
        if (!closed.has(monthKey)) await setMonthClosed(monthKey, true);
      }
      toast.success(`Zamknięto rok ${year}`);
    } catch {
      toast.error("Nie udało się zamknąć wszystkich miesięcy.");
    } finally {
      setPendingMonth(null);
    }
  }, [pendingMonth, refreshClosedMonths, setMonthClosed]);

  const [copiedSignId, setCopiedSignId] = useState<string | null>(null);
  const handleCopySign = useCallback(async (id: string, sign: string) => {
    if (!(await copyTextToClipboard(sign))) {
      toast.error("Nie udało się skopiować znaku");
      return;
    }
    setCopiedSignId(id);
    toast.success(`Skopiowano znak: ${sign}`);
    setTimeout(() => setCopiedSignId(null), 2000);
  }, []);

  return {
    isMonthModalOpen,
    setIsMonthModalOpen,
    closedMonths,
    locksStatus,
    refreshClosedMonths,
    pendingMonth,
    toggleMonthLock,
    closeYear,
    copiedSignId,
    handleCopySign,
  };
}
