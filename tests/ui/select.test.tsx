// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Select } from "@/components/ui/select";

afterEach(cleanup);

const items = [
  { value: "", label: "انتخاب نقش" },
  { value: "teacher", label: "دبیر" },
  { value: "principal", label: "مدیر", disabled: true },
  { value: "admin", label: "کارشناس" },
];

function openSelect() {
  fireEvent.click(screen.getByRole("combobox"));
  return screen.getByRole("listbox");
}

describe("Select", () => {
  it("shows the first item when no value is given and keeps a hidden field for the form", () => {
    const { container } = render(<Select items={items} name="roleId" />);

    const trigger = screen.getByRole("combobox");
    expect(trigger.textContent).toContain("انتخاب نقش");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();

    const hidden = container.querySelector(
      'input[name="roleId"]'
    ) as HTMLInputElement;
    expect(hidden.value).toBe("");
  });

  it("opens a listbox of options and writes the chosen value back", () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <Select
        items={items}
        name="roleId"
        defaultValue="teacher"
        onValueChange={onValueChange}
      />
    );

    expect(screen.getByRole("combobox").textContent).toContain("دبیر");
    openSelect();
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(
      screen.getByRole("option", { name: "دبیر" }).getAttribute("aria-selected")
    ).toBe("true");

    fireEvent.click(screen.getByRole("option", { name: "کارشناس" }));

    expect(onValueChange).toHaveBeenCalledWith("admin");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("combobox").textContent).toContain("کارشناس");
    const hidden = container.querySelector(
      'input[name="roleId"]'
    ) as HTMLInputElement;
    expect(hidden.value).toBe("admin");
  });

  it("walks the options with the keyboard, skipping disabled ones", () => {
    render(<Select items={items} name="roleId" />);
    const trigger = screen.getByRole("combobox");

    fireEvent.keyDown(trigger, { key: "ArrowDown" }); // opens on the first item
    fireEvent.keyDown(trigger, { key: "ArrowDown" }); // دبیر
    fireEvent.keyDown(trigger, { key: "ArrowDown" }); // skips مدیر, lands on کارشناس
    expect(
      screen.getByRole("option", { name: "کارشناس" }).getAttribute("data-active")
    ).toBe("true");

    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger.textContent).toContain("کارشناس");
  });

  it("closes with Escape", () => {
    render(<Select items={items} name="roleId" />);
    openSelect();

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });

    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("follows a controlled value from the parent", () => {
    const { rerender } = render(<Select items={items} value="teacher" />);
    expect(screen.getByRole("combobox").textContent).toContain("دبیر");

    rerender(<Select items={items} value="admin" />);
    expect(screen.getByRole("combobox").textContent).toContain("کارشناس");
  });

  it("opens inline inside a dialog so the sheet's top layer cannot cover it", () => {
    render(
      <dialog open>
        <Select items={items} name="roleId" />
      </dialog>
    );

    openSelect();
    expect(screen.getByRole("listbox").closest("dialog")).toBeTruthy();
  });

  it("returns to its default after a form reset", async () => {
    render(
      <form>
        <Select items={items} name="roleId" defaultValue="teacher" />
      </form>
    );

    openSelect();
    fireEvent.click(screen.getByRole("option", { name: "کارشناس" }));
    expect(screen.getByRole("combobox").textContent).toContain("کارشناس");

    fireEvent.reset(screen.getByRole("combobox").closest("form")!);
    await waitFor(() =>
      expect(screen.getByRole("combobox").textContent).toContain("دبیر")
    );
  });

  it("filters options with Persian search and triggers onQuickAdd", () => {
    const onQuickAdd = vi.fn();
    render(
      <Select
        items={items}
        name="roleId"
        searchable
        onQuickAdd={onQuickAdd}
      />
    );

    openSelect();
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "کارش" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "کارشناس" })).toBeTruthy();

    fireEvent.change(search, { target: { value: "نقش جدید" } });
    expect(screen.getByText("گزینه‌ای پیدا نشد")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /افزودن «نقش جدید»/ }));
    expect(onQuickAdd).toHaveBeenCalledWith("نقش جدید");
  });

  it("does not display the first item label when a controlled non-empty value is missing", () => {
    render(<Select items={items} value="unknown-role" />);
    expect(screen.getByRole("combobox").textContent).toContain("گزینه‌ای نیست");
  });
});
