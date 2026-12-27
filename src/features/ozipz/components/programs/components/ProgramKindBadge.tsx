import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type ProgramKind = "PROGRAMOWE" | "NIEPROGRAMOWE";

const KIND_BADGE: Record<ProgramKind, string> = {
  PROGRAMOWE:
    "bg-success/10 text-success border-transparent",
  NIEPROGRAMOWE:
    "bg-purple-500/10 text-purple-700 border-transparent dark:text-purple-300",
};

interface ProgramKindBadgeProps {
  kind: ProgramKind;
  className?: string;
}

/** Rodzaj interwencji (PROGRAMOWE / NIEPROGRAMOWE) – te same kolory w słownikach, programach i rejestrze działań. */
export function ProgramKindBadge({ kind, className }: ProgramKindBadgeProps) {
  return (
    <Badge variant="outline" className={cn("font-mono text-[10px] px-1.5 py-0.5 font-semibold", KIND_BADGE[kind], className)}>
      {kind}
    </Badge>
  );
}
