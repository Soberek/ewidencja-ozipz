import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";
import type { OzipzAction } from "../../../types/ozipz.types";
import { buildHealthPromotionReportCsv } from "../../../utils/reportExport";
import { duplicateActionDraft } from "../editor/editorUtils";
import { useActionSelection } from "./useActionSelection";
import { useActionsFiltering } from "./useActionsFiltering";

const action = (id: string, extra: Partial<OzipzAction> = {}) => ({
  id, title: id, actionType: "Prelekcja (warsztat)", date: "2026-09-10", facilityName: "SP1", municipality: "Barlinek",
  programName: "Program Z", leadEducator: "Jan Kowalski", ezdStatus: "do_ezd", status: "wykonane", ...extra,
}) as OzipzAction;

const select = (actions: OzipzAction[], onUpdateAction = vi.fn(), onDeleteAction = vi.fn()) => {
  const hook = renderHook(() => useActionSelection({ actions, filteredActions: actions, onDeleteAction, onUpdateAction }));
  act(() => hook.result.current.handleSelectAll(true));
  return hook.result;
};

it("masowa zmiana EZD pomija wpisy, których EZD nie dotyczy", async () => {
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const result = select([
    action("a"), action("fb", { actionType: "Publikacja media (Facebook)" }),
    action("d", { actionType: "Dystrybucja", ezdStatus: "nie_dotyczy" }),
  ], onUpdate);
  await act(() => result.current.handleBulkMarkEzd("w_ezd"));
  expect(onUpdate).toHaveBeenCalledExactlyOnceWith("a", { ezdStatus: "w_ezd" });
});

it("przerwana operacja masowa podaje, ile wpisów zmieniono", async () => {
  const error = vi.spyOn(toast, "error");
  const failing = () => vi.fn().mockResolvedValueOnce(undefined).mockRejectedValue(new Error("błąd"));
  const updating = select([action("a"), action("b"), action("c")], failing());
  await act(() => updating.current.handleBulkMarkEzd("w_ezd"));
  expect(error).toHaveBeenLastCalledWith(expect.stringContaining("1 z 3"));

  const deleting = select([action("a"), action("b"), action("c")], vi.fn(), failing());
  await act(async () => { await deleting.current.handleBulkDelete().catch(() => undefined); });
  expect(error).toHaveBeenLastCalledWith(expect.stringContaining("Usunięto 1 z 3"));
  error.mockRestore();
});

it("filtr EZD obejmuje starsze zapisy statusu", () => {
  localStorage.clear();
  const actions = [
    action("nowy", { ezdStatus: "w_ezd" }), action("stary", { ezdStatus: "zarejestrowana" }),
    action("czeka"), action("pusty", { ezdStatus: "" }),
  ];
  const { result } = renderHook(() => useActionsFiltering({ actions, onDeleteAction: vi.fn(), onUpdateAction: vi.fn() }));
  act(() => result.current.setEzdFilter("w_ezd"));
  expect(result.current.filteredActions.map((a) => a.id)).toEqual(["nowy", "stary"]);
  act(() => result.current.setEzdFilter("do_ezd"));
  expect(result.current.filteredActions.map((a) => a.id)).toEqual(["czeka", "pusty"]);
});

it("kopia odwołanego działania jest zwykłym działaniem", () => {
  expect(duplicateActionDraft(action("a", { status: "odwolane" })).status).toBe("wykonane");
  expect(duplicateActionDraft(action("a", { status: "wykonane" })).status).toBe("wykonane");
});

it("eksport z rejestru zawiera miejsce, program, prowadzącego i status EZD", () => {
  const [header, row] = buildHealthPromotionReportCsv([action("a")], { detailed: true }).split("\r\n");
  expect(header).toContain('"Placówka";"Gmina";"Program";"Prowadzący";"Nr IZRZ";"Status EZD"');
  expect(row).toContain('"SP1";"Barlinek";"Program Z";"Jan Kowalski";"";"Do EZD"');
});
