import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { SortDirection } from "./types";

interface DataTableSortControlProps {
  options: { id: string; label: string }[];
  field?: string;
  direction: SortDirection;
  onFieldChange: (field: string) => void;
  onDirectionChange: (direction: SortDirection) => void;
}

/** Sortowanie po dowolnym polu rekordu, także takim, które nie ma własnej kolumny. */
export function DataTableSortControl({ options, field, direction, onFieldChange, onDirectionChange }: DataTableSortControlProps) {
  const isAscending = direction === "asc";
  const label = isAscending ? "Kolejność rosnąca – zmień na malejącą" : "Kolejność malejąca – zmień na rosnącą";
  return (
    <div className="flex items-center gap-1">
      <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline" aria-hidden="true">Sortuj:</span>
      <NativeSelect
        aria-label="Sortuj według"
        value={field ?? ""}
        onChange={(event) => onFieldChange(event.target.value)}
        className="h-6 pl-2 text-[11px]"
      >
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </NativeSelect>
      <Button
        variant="outline"
        size="sm"
        className="size-6 p-0"
        aria-label={label}
        title={label}
        onClick={() => onDirectionChange(isAscending ? "desc" : "asc")}
      >
        {isAscending ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      </Button>
    </div>
  );
}
