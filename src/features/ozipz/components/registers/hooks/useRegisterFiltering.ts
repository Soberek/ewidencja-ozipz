import { useMemo, useCallback } from "react";
import { jrwaSymbolPattern, resolveReportingJrwaSymbol } from "../../../utils/calculators/jrwaClassification";
import { parseNumerIzrz } from "../../../utils/izrzUtils";
import type { OfficialRegisterKey, OzipzAction } from "../../../types/ozipz.types";

interface UseRegisterFilteringParams {
  allRegisterActions: Record<OfficialRegisterKey, OzipzAction[]>;
  year: string;
  month: string;
  jrwa: string;
  educator: string;
  search: string;
}

export function useRegisterFiltering({
  allRegisterActions,
  year,
  month,
  jrwa,
  educator,
  search,
}: UseRegisterFilteringParams) {
  const filterActions = useCallback(
    (actionList: OzipzAction[]) => {
      const filtered = actionList.filter((a) => {
        // 1. Rok
        if (year) {
          const actionYear = a.date ? a.date.slice(0, 4) : "";
          if (actionYear !== year) return false;
        }

        // 2. Miesiąc
        if (month) {
          const actionMonth = a.date ? String(parseInt(a.date.slice(5, 7), 10)) : "";
          if (actionMonth !== month) return false;
        }

        // 3. JRWA
        if (jrwa) {
          // Działanie bez znaku sprawy (np. publikacja) ma symbol swojego programu.
          const sign = a.jrwaSign || a.jrwaCaseId;
          if (!(sign && jrwaSymbolPattern(jrwa).test(sign)) && !(!a.jrwaSign && resolveReportingJrwaSymbol(a) === jrwa)) return false;
        }

        // 4. Edukator / Osoba odpowiedzialna
        if (educator) {
          if ((a.leadEducator || "").trim() !== educator.trim()) return false;
        }

        // 5. Szukaj
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const mTitle = (a.title || "").toLowerCase().includes(q);
          const mTopic = (a.topic || "").toLowerCase().includes(q);
          const mFac = (a.facilityName || "").toLowerCase().includes(q);
          const mMuni = (a.municipality || "").toLowerCase().includes(q);
          const mIzrz = (a.izrzSign || "").toLowerCase().includes(q);
          const mJrwa = (a.jrwaSign || "").toLowerCase().includes(q);
          const mNotes = (a.notes || "").toLowerCase().includes(q);
          const mPerson = (a.leadEducator || "").toLowerCase().includes(q);

          if (!mTitle && !mTopic && !mFac && !mMuni && !mIzrz && !mJrwa && !mNotes && !mPerson) {
            return false;
          }
        }

        return true;
      });
      // Najnowsze na górze, w obrębie dnia według numeru IZRZ. Wydruk i eksport odwracają tę kolejność, więc Lp. rośnie
      // chronologicznie i nie zmienia się po dopisaniu kolejnych działań.
      const number = (a: OzipzAction) => parseNumerIzrz(a.izrzSign)?.nr ?? 0;
      return filtered.sort((a, b) => (b.date || "").localeCompare(a.date || "") || number(b) - number(a) || (b.createdAt || "").localeCompare(a.createdAt || ""));
    },
    [year, month, jrwa, educator, search]
  );

  const filteredInformacje = useMemo(
    () => filterActions(allRegisterActions.informacje),
    [filterActions, allRegisterActions.informacje]
  );

  const filteredPublikacje = useMemo(
    () => filterActions(allRegisterActions.publikacje),
    [filterActions, allRegisterActions.publikacje]
  );

  const filteredWizytacje = useMemo(
    () => filterActions(allRegisterActions.wizytacje),
    [filterActions, allRegisterActions.wizytacje]
  );

  // Bieżący rok to widok domyślny, więc sam nie liczy się jako filtr.
  const isFiltered = Boolean(year !== String(new Date().getFullYear()) || month || jrwa || educator || search.trim());

  return {
    filteredInformacje,
    filteredPublikacje,
    filteredWizytacje,
    isFiltered,
  };
}
