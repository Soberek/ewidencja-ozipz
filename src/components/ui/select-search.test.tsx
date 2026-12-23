import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Select } from "./select";

it("wyszukuje po słowach w dowolnej kolejności, bez polskich znaków i po skrócie z opisu", () => {
  render(<Select value="" onChange={vi.fn()} options={[
    { value: "1", label: "Dzieci w żłobkach i klubach dziecięcych" },
    { value: "2", label: "Uczniowie klas IV-VI", description: "kl. 4-6, SP" },
  ]} />);
  fireEvent.click(screen.getByRole("button"));
  const search = screen.getByPlaceholderText("Szukaj...");
  fireEvent.change(search, { target: { value: "zlobkach dzieci" } });
  expect(screen.queryByText("Uczniowie klas IV-VI")).toBeNull();
  expect(screen.getByText("Dzieci w żłobkach i klubach dziecięcych")).toBeDefined();
  fireEvent.change(search, { target: { value: "4-6 uczniowie" } });
  expect(screen.getByText("Uczniowie klas IV-VI")).toBeDefined();
});
