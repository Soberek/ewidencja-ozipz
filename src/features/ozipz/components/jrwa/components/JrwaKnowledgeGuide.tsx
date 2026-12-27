import { JRWA_CLASSES_DEFINITIONS } from "../../../constants";

export function JrwaKnowledgeGuide() {
  return (
    <div className="p-3.5 rounded-md border border-info/25 bg-info/5 text-xs space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="font-bold text-info">
          Oficjalna Klasyfikacja Rzeczowa OZiPZ (Instrukcja Kancelaryjna)
        </h4>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Każda teczka sprawy lub dokument wychodzący w sekcji OZiPZ musi posiadać symbol klasyfikacyjny zgodny z poniższym wykazem akt:
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
        {JRWA_CLASSES_DEFINITIONS.map((def) => (
          <div
            key={def.code}
            className="p-2.5 bg-background rounded-sm border border-info/25 shadow-xs space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-info">
                {def.code}
              </span>
              <span className="text-[10px] bg-info/10 text-info px-1 py-0.2 rounded-sm font-mono">
                Kat. {def.category}
              </span>
            </div>
            <p className="font-semibold text-foreground text-xs">
              {def.title}
            </p>
            <p className="text-[11px] text-muted-foreground line-clamp-3">
              {def.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
