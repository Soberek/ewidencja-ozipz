import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MaterialsCatalogTab } from "./MaterialsCatalogTab";
import type { OzipzDictionaryItem, OzipzMaterial } from "../../../types/ozipz.types";

const type = (code: string, label: string) => ({ id: code, dictType: "materialType", code, label, isSystem: false, createdAt: "", updatedAt: "" }) as OzipzDictionaryItem;
const material = (title: string, materialType: string) => ({ id: title, title, materialType, topic: "", publisher: "", targetAudience: "", createdAt: "", updatedAt: "" }) as unknown as OzipzMaterial;

it("filtr typu obejmuje materiały zapisane kodem i starsze zapisane nazwą", () => {
  render(
    <MaterialsCatalogTab
      materials={[material("Kodowa", "ulotka"), material("Nazwowa", "Ulotka A5"), material("Inna", "plakat")]}
      materialTypes={[type("ulotka", "Ulotka A5"), type("plakat", "Plakat")]}
      onOpenAdd={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onOpenAddDistribution={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: "Ulotka A5" }));
  expect(screen.getAllByText("Kodowa").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Nazwowa").length).toBeGreaterThan(0);
  expect(screen.queryByText("Inna")).toBeNull();
});
