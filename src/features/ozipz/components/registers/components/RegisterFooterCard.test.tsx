import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useOzipzDbStore } from "../../../store/useOzipzDbStore";
import { RegisterFooterCard } from "./RegisterFooterCard";

const initial = useOzipzDbStore.getState();
afterEach(() => useOzipzDbStore.setState(initial, true));

it("zapisuje stopkę od wskazanego roku, a istniejącą dla tego roku aktualizuje", async () => {
  const addDictionaryItem = vi.fn().mockResolvedValue({});
  const updateDictionaryItem = vi.fn().mockResolvedValue(undefined);
  useOzipzDbStore.setState({ addDictionaryItem, updateDictionaryItem, dictionaryItems: [{ id: "f", dictType: "register_footer", code: "2028", label: "pismo B", isSystem: false, createdAt: "", updatedAt: "" }] });
  render(<RegisterFooterCard />);
  fireEvent.change(screen.getByLabelText("Treść stopki"), { target: { value: " pismo A " } });
  fireEvent.change(screen.getByLabelText("Obowiązuje od roku"), { target: { value: "2027" } });
  fireEvent.click(screen.getByText("Zapisz stopkę"));
  await waitFor(() => expect(addDictionaryItem).toHaveBeenCalledWith({ dictType: "register_footer", code: "2027", label: "pismo A", isSystem: false }));
  await waitFor(() => expect(screen.getByText("Zapisz stopkę").closest("button")!.disabled).toBe(false));
  fireEvent.change(screen.getByLabelText("Obowiązuje od roku"), { target: { value: "2028" } });
  fireEvent.click(screen.getByText("Zapisz stopkę"));
  await waitFor(() => expect(updateDictionaryItem).toHaveBeenCalledWith("f", { label: "pismo A" }));
});
