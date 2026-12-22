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
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

describe("FilterDrawer", () => {
  it("renders a compact trigger with active count and no static sidebar", () => {
    const onOpenChange = vi.fn();
    render(
      <FilterDrawer open={false} onOpenChange={onOpenChange} activeCount={2}>
        <label>
          سال تحصیلی
          <input aria-label="سال تحصیلی" />
        </label>
      </FilterDrawer>
    );

    expect(document.querySelector("aside")).toBeNull();
    expect(screen.queryByLabelText("سال تحصیلی")).toBeNull();
    expect(screen.getByText("۲")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it("mounts the filter form when opened", () => {
    render(
      <FilterDrawer open onOpenChange={() => {}}>
        <input aria-label="سال تحصیلی" />
      </FilterDrawer>
    );

    expect(screen.getByLabelText("سال تحصیلی")).toBeTruthy();
  });
});
