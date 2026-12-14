// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ActionBar } from "@/components/ui/action-bar";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { ResponsiveFormGrid } from "@/components/ui/responsive-form-grid";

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

interface SchoolRow {
  id: string;
  name: string;
  hours: number;
}

const rows: SchoolRow[] = [
  { id: "1", name: "مدرسه الف", hours: 24 },
  { id: "2", name: "مدرسه ب", hours: 12 },
];

describe("responsive UI primitives", () => {
  it("renders the desktop table and the mobile card list from one dataset", () => {
    const { container } = render(
      <ResponsiveDataView<SchoolRow>
        columns={[
          { key: "name", header: "نام" },
          { key: "hours", header: "ساعت" },
        ]}
        rows={rows}
        getRowKey={(row) => row.id}
        renderCard={(row) => <article>{row.name}</article>}
      />
    );

    const tableWrapper = container.querySelector("table")?.parentElement;
    expect(tableWrapper?.className).toContain("hidden");
    expect(tableWrapper?.className).toContain("md:block");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);

    const cardList = container.querySelector("ul");
    expect(cardList?.className).toContain("md:hidden");
    expect(cardList?.className).toContain("grid-cols-1");

    // The same row appears once in the table and once in the card list.
    expect(screen.getAllByText("مدرسه الف")).toHaveLength(2);
  });

  it("shows the empty state instead of an empty table", () => {
    render(
      <ResponsiveDataView<SchoolRow>
        columns={[{ key: "name", header: "نام" }]}
        rows={[]}
        renderCard={(row) => <article>{row.name}</article>}
      />
    );

    expect(screen.getByText("داده‌ای برای نمایش نیست.")).toBeTruthy();
  });

  it("keeps forms single-column on phones and caps desktop columns", () => {
    const { container, rerender } = render(
      <ResponsiveFormGrid columns={3}>
        <input aria-label="نام" />
      </ResponsiveFormGrid>
    );
    const threeCols = container.firstElementChild as HTMLElement;
    expect(threeCols.className).toContain("grid-cols-1");
    expect(threeCols.className).toContain("sm:grid-cols-2");
    expect(threeCols.className).toContain("lg:grid-cols-3");

    rerender(
      <ResponsiveFormGrid columns={2}>
        <input aria-label="نام" />
      </ResponsiveFormGrid>
    );
    const twoCols = container.firstElementChild as HTMLElement;
    expect(twoCols.className).toContain("sm:grid-cols-2");
    expect(twoCols.className).not.toContain("lg:grid-cols-2");
  });

  it("moves secondary actions behind a menu below lg", () => {
    const { container } = render(
      <ActionBar
        primaryActions={<button type="button">ثبت</button>}
        secondaryActions={[
          { label: "خروجی اکسل", onSelect: () => {} },
          { label: "بایگانی", onSelect: () => {} },
        ]}
      />
    );

    expect(screen.getByRole("button", { name: /عملیات بیشتر/ })).toBeTruthy();

    const inlineSecondary = container.querySelector(".hidden.lg\\:flex");
    expect(inlineSecondary?.textContent).toContain("خروجی اکسل");

    const mobileMenu = container.querySelector(".lg\\:hidden");
    expect(mobileMenu).toBeTruthy();
  });
});
