import type { UseFormRegisterReturn } from "react-hook-form";
import { ClipboardList } from "lucide-react";
import { FORM_KIND_IDS, FORM_KINDS, type FormKind } from "../../../utils/formKinds";
import type { GisFormCategory } from "../../../utils/gis/gisReportTypes";

const GIS_SECTIONS: Record<GisFormCategory, string> = {
  prelekcja: "prelekcje",
  wizytacja: "wizytacje",
  szkolenie: "szkolenia",
  konkurs: "konkursy",
  event: "eventy",
  "publikacja-strona": "publikacje na stronie",
  "social-media": "social media",
  dystrybucja: "dystrybucja materiałów",
  other: "tylko liczba działań i odbiorców",
};

interface FormKindFieldProps {
  field: UseFormRegisterReturn;
  error?: string;
  kind?: FormKind;
  /** Forma ma już działania, a rodzaj różni się od zapisanego. */
  changedWhileUsed?: boolean;
}

export function FormKindField({ field, error, kind, changedWhileUsed }: FormKindFieldProps) {
  return (
    <div className="space-y-1.5 p-3 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/40 rounded-[3px]">
      <label htmlFor="dictionary-form-kind" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
        <ClipboardList className="size-3.5 text-blue-600" />
        <span>Rodzaj formy <span className="text-destructive">*</span></span>
      </label>
      <select
        id="dictionary-form-kind"
        {...field}
        className="w-full h-8 rounded-[2px] border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary font-medium"
      >
        <option value="">-- Wybierz rodzaj formy --</option>
        {FORM_KIND_IDS.map((id) => <option key={id} value={id}>{FORM_KINDS[id].label}</option>)}
      </select>
      {error && <p className="text-[10px] text-destructive font-semibold">{error}</p>}
      <p className="text-[10.5px] text-muted-foreground leading-tight">
        {kind
          ? `Załącznik: ${FORM_KINDS[kind].annexLabel ?? "pod własną nazwą"}. GIS: ${GIS_SECTIONS[FORM_KINDS[kind].gis]}.`
          : "Rodzaj decyduje, gdzie działania są liczone w sprawozdaniach. Nazwę można zmieniać dowolnie."}
      </p>
      {changedWhileUsed && (
        <p className="text-[10.5px] text-amber-700 dark:text-amber-400 font-medium leading-tight">
          Forma ma już działania. Zmiana rodzaju przeliczy sprawozdania, także za zamknięte miesiące.
        </p>
      )}
    </div>
  );
}
