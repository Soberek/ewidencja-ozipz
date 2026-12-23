import { useState } from "react";
import { FileText, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useOzipzDbStore } from "../../../store/useOzipzDbStore";
import { INFORMACJE_OFFICIAL_FOOTER, REGISTER_FOOTER_DICT_TYPE, informacjeFooterForYear } from "../../../utils/registerConfig";

/** Podstawa urzędowa (pismo WSSE) w stopce Rejestru Informacji, z rokiem, od którego obowiązuje. */
export function RegisterFooterCard() {
  const dictionaryItems = useOzipzDbStore((s) => s.dictionaryItems);
  const addDictionaryItem = useOzipzDbStore((s) => s.addDictionaryItem);
  const updateDictionaryItem = useOzipzDbStore((s) => s.updateDictionaryItem);
  const deleteDictionaryItem = useOzipzDbStore((s) => s.deleteDictionaryItem);

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(String(currentYear));
  const [text, setText] = useState(() => informacjeFooterForYear(dictionaryItems, currentYear));
  const [isSaving, setIsSaving] = useState(false);

  const entries = dictionaryItems
    .filter((item) => item.dictType === REGISTER_FOOTER_DICT_TYPE)
    .sort((a, b) => Number(b.code) - Number(a.code));
  const isValid = /^20\d{2}$/.test(year) && text.trim().length > 0;

  const run = async (operation: () => Promise<unknown>, success: string) => {
    setIsSaving(true);
    try {
      await operation();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nie udało się zapisać stopki rejestru.");
    } finally {
      setIsSaving(false);
    }
  };

  const save = () => run(() => {
    const label = text.trim();
    const existing = entries.find((item) => item.code === year);
    return existing
      ? updateDictionaryItem(existing.id, { label })
      : addDictionaryItem({ dictType: REGISTER_FOOTER_DICT_TYPE, code: year, label, isSystem: false });
  }, `Zapisano stopkę Rejestru Informacji od roku ${year}`);

  return (
    <Card className="space-y-3 p-4 shadow-none border-border/80 bg-card">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded bg-primary/10 text-primary"><FileText className="size-4" /></div>
        <div>
          <h3 className="text-sm font-bold text-foreground">Podstawa urzędowa w stopce Rejestru Informacji</h3>
          <p className="text-xs text-muted-foreground">
            Gdy WSSE przyśle nowe pismo lub wzór, wpisz tu jego treść i rok, od którego obowiązuje. Rejestry za wcześniejsze lata zachowają dotychczasową stopkę.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="text-xs font-medium">
          Obowiązuje od roku
          <input type="number" min="2000" max="2099" value={year} onChange={(e) => setYear(e.target.value)}
            className="mt-1 block w-28 rounded border border-border bg-background px-2 py-1" />
        </label>
        <label className="flex-1 text-xs font-medium">
          Treść stopki
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)}
            className="mt-1 block w-full rounded border border-border bg-background px-2 py-1" />
        </label>
        <Button type="button" size="sm" disabled={!isValid || isSaving} onClick={save} className="gap-1 text-xs h-8 shadow-none">
          <Save className="size-3.5" /> Zapisz stopkę
        </Button>
      </div>
      <ul className="space-y-1 text-xs text-muted-foreground">
        {entries.map((item) => (
          <li key={item.id} className="flex items-start gap-2">
            <span className="font-semibold text-foreground whitespace-nowrap">od {item.code} r.</span>
            <span className="flex-1">{item.label}</span>
            <Button type="button" size="sm" variant="ghost" className="size-6 p-0" disabled={isSaving}
              aria-label={`Usuń stopkę od roku ${item.code}`}
              onClick={() => run(() => deleteDictionaryItem(item.id), `Usunięto stopkę od roku ${item.code}`)}>
              <Trash2 className="size-3.5" />
            </Button>
          </li>
        ))}
        <li className="flex gap-2">
          <span className="font-semibold text-foreground whitespace-nowrap">wcześniej</span>
          <span>{INFORMACJE_OFFICIAL_FOOTER}</span>
        </li>
      </ul>
    </Card>
  );
}
