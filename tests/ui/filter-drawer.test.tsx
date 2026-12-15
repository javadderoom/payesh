// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FilterDrawer } from "@/components/ui/filter-drawer";

beforeAll(() => {
  // glisse measures its glass surfaces; jsdom has no layout engine.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(cleanup);

describe("FilterDrawer", () => {
  it("renders the filters in the desktop panel", () => {
    render(
      <FilterDrawer open={false} onOpenChange={() => {}}>
        <label>
          سال تحصیلی
          <input aria-label="سال تحصیلی" />
        </label>
      </FilterDrawer>
    );

    const panel = screen.getByLabelText("سال تحصیلی").closest("aside");
    expect(panel).toBeTruthy();
  });

  it("asks to open the sheet from the mobile trigger", () => {
    const onOpenChange = vi.fn();
    render(
      <FilterDrawer open={false} onOpenChange={onOpenChange}>
        <input aria-label="سال تحصیلی" />
      </FilterDrawer>
    );

    fireEvent.click(screen.getByRole("button", { name: "فیلترها" }));

    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
