import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ReportHeaderCard } from "./ReportHeaderCard";

it("pozwala wybrać rok sprawozdawczy z podpisanej listy, także starszy niż 2020", () => {
  const onYearChange = vi.fn();
  render(
    <ReportHeaderCard
      year={2018} onYearChange={onYearChange} months={[1]} actions={[]} preparedPersonId="" onPreparedPersonChange={vi.fn()}
      persons={[]} exportPending={null} exportError={null} exportSuccess={null} onExportWorkbook={vi.fn()} onExportAnnex={vi.fn()}
    />
  );
  const year = screen.getByLabelText("Rok sprawozdawczy");
  expect((year as HTMLSelectElement).value).toBe("2018");
  fireEvent.change(year, { target: { value: "2025" } });
  expect(onYearChange).toHaveBeenCalledWith(2025);
  screen.getByLabelText("Osoba sporządzająca sprawozdanie");
});
