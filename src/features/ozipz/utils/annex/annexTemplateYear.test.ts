// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ExcelJS from "exceljs";
import { applyReportYearToWorksheet } from "./annexTemplateExport";

async function loadTemplate(name: string): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  const bytes = readFileSync(resolve(process.cwd(), "public/generate-templates", name));
  await workbook.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return workbook.worksheets[0];
}

function cellText(worksheet: ExcelJS.Worksheet, address: string): string {
  const value = worksheet.getCell(address).value;
  if (value && typeof value === "object" && "richText" in value) return value.richText.map((p) => p.text).join("");
  return String(value ?? "");
}

describe("rok sprawozdawczy w szablonach załączników", () => {
  it("Załącznik nr 2: legenda i plan miernika mówią o roku sprawozdawczym", async () => {
    const ws = await loadTemplate("zalnr2.xlsx");
    applyReportYearToWorksheet(ws, 2027);
    expect(cellText(ws, "A158")).toContain("w roku 2027");
    expect(cellText(ws, "H158")).toContain("w roku 2027");
    expect(cellText(ws, "A168")).toContain("w roku 2027");
    expect(cellText(ws, "A168")).not.toMatch(/w roku 2026/);
  });

  it("Załącznik nr 1: legenda nie zostaje z rokiem z szablonu", async () => {
    const ws = await loadTemplate("zalnr1.xlsx");
    applyReportYearToWorksheet(ws, 2027);
    expect(cellText(ws, "A134")).toContain("w roku 2027");
    expect(cellText(ws, "A134")).not.toMatch(/w roku 2025/);
  });

  it("nie rusza liczb, które nie są rokiem w tekście", () => {
    const ws = new ExcelJS.Workbook().addWorksheet("x");
    ws.getCell("A1").value = "miernik 20.5.1.W w roku 2026, kod 2026";
    ws.getCell("A2").value = 2026;
    applyReportYearToWorksheet(ws, 2027);
    expect(ws.getCell("A1").value).toBe("miernik 20.5.1.W w roku 2027, kod 2026");
    expect(ws.getCell("A2").value).toBe(2026);
  });
});
