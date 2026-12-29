// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FilterDrawer } from "@/components/ui/filter-drawer";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";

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

interface Row {
  id: string;
  name: string;
}

const rows: Row[] = [{ id: "1", name: "مدرسه الف" }];

const columns = [{ key: "name", header: "نام" }];

describe("glass surfaces", () => {
  it("frosts the data table instead of painting it opaque white", () => {
    const { container } = render(
      <ResponsiveDataView<Row>
        columns={columns}
        rows={rows}
        getRowKey={(row) => row.id}
        renderCard={(row) => <article>{row.name}</article>}
      />
    );

    const tableWrapper = container.querySelector("table")?.parentElement;
    expect(tableWrapper?.className).toContain("glass-panel");
    expect(tableWrapper?.className).toContain("glass-panel-strong");
  });

  it("frosts the empty state as well", () => {
    render(
      <ResponsiveDataView<Row>
        columns={columns}
        rows={[]}
        renderCard={(row) => <article>{row.name}</article>}
      />
    );

    expect(
      screen.getByText("داده‌ای برای نمایش نیست.").className
    ).toContain("glass-panel");
  });

  it("uses the glass trigger for FilterDrawer without a static sidebar", () => {
    render(
      <FilterDrawer open={false} onOpenChange={() => {}}>
        <input aria-label="جستجوی واحد" />
      </FilterDrawer>
    );

    expect(screen.getByRole("button", { name: "فیلترها" }).className).toContain(
      "lg-glass"
    );
    expect(document.querySelector("aside")).toBeNull();
  });

  it("gives the pager the glass treatment", () => {
    render(
      <Pagination
        page={1}
        totalPages={2}
        hrefForPage={(target) => `/org-units?page=${target}`}
      />
    );

    expect(screen.getByRole("link", { name: /بعدی/ }).className).toContain(
      "bg-white/50"
    );
  });

  it("defines shared zebra striping and visible hover inside @layer base for all tables", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8"
    );
    expect(css).toMatch(/@layer base[\s\S]*table tbody tr:nth-child\(even\)/);
    expect(css).toMatch(/@layer base[\s\S]*table tbody tr:hover/);
  });
});
