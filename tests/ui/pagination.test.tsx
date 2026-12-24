// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Pagination } from "@/components/ui/pagination";
import { ClientPagination } from "@/components/ui/pagination-controls";
import {
  buildPaginationHref,
  getPageWindow,
  parsePageSize,
} from "@/components/ui/pagination-utils";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  cleanup();
  pushMock.mockClear();
});

describe("pagination-utils", () => {
  it("builds compact page windows with ellipses", () => {
    expect(getPageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPageWindow(1, 12)).toEqual([1, 2, "ellipsis", 12]);
    expect(getPageWindow(6, 12)).toEqual([1, "ellipsis", 5, 6, 7, "ellipsis", 12]);
    expect(getPageWindow(12, 12)).toEqual([1, "ellipsis", 11, 12]);
  });

  it("preserves filters and omits default page/pageSize", () => {
    expect(
      buildPaginationHref({
        basePath: "/org-units",
        query: { search: "دبستان", page: "9", pageSize: "100" },
        page: 1,
        pageSize: 20,
        defaultPageSize: 20,
      })
    ).toBe("/org-units?search=%D8%AF%D8%A8%D8%B3%D8%AA%D8%A7%D9%86");

    expect(
      buildPaginationHref({
        basePath: "/org-units",
        query: { status: "all" },
        page: 3,
        pageSize: 50,
        defaultPageSize: 20,
      })
    ).toBe("/org-units?status=all&pageSize=50&page=3");
  });

  it("validates pageSize against allowed values", () => {
    expect(parsePageSize("50", [20, 50, 100], 20)).toBe(50);
    expect(parsePageSize("999", [20, 50, 100], 20)).toBe(20);
    expect(parsePageSize(undefined, [20, 50, 100], 20)).toBe(20);
  });
});

describe("Pagination", () => {
  it("renders numbered pages, first/last, range summary, and jump input", () => {
    render(
      <Pagination
        page={5}
        totalPages={12}
        totalItems={230}
        pageSize={20}
        defaultPageSize={20}
        basePath="/org-units"
        query={{ status: "all" }}
      />
    );

    expect(screen.getByText(/نمایش ۸۱–۱۰۰ از ۲۳۰/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "صفحه اول" }).getAttribute("href")).toBe(
      "/org-units?status=all"
    );
    expect(screen.getByRole("link", { name: "صفحه آخر" }).getAttribute("href")).toBe(
      "/org-units?status=all&page=12"
    );
    expect(screen.getByText("۵").getAttribute("aria-current")).toBe("page");

    const jumpInput = screen.getByLabelText("رفتن به صفحه");
    expect(jumpInput.getAttribute("dir")).toBe("ltr");
    fireEvent.change(jumpInput, { target: { value: "9" } });
    fireEvent.submit(jumpInput.closest("form")!);
    expect(pushMock).toHaveBeenCalledWith("/org-units?status=all&page=9");
  });

  it("keeps pageSize selector visible when totalItems exceeds smallest option", () => {
    render(
      <Pagination
        page={1}
        totalPages={1}
        totalItems={45}
        pageSize={50}
        defaultPageSize={20}
        basePath="/org-units"
      />
    );

    expect(screen.getByRole("combobox", { name: "تعداد ردیف در صفحه" })).toBeTruthy();
  });
});

describe("ClientPagination", () => {
  it("calls onPageChange and onPageSizeChange", () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <ClientPagination
        page={2}
        totalItems={128}
        pageSize={20}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    );

    expect(screen.getByText(/نمایش ۲۱–۴۰ از ۱۲۸/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "صفحه آخر" }));
    expect(onPageChange).toHaveBeenCalledWith(7);

    fireEvent.click(screen.getByRole("button", { name: "قبلی" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
});
