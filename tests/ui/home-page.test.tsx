// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import HomePage from "@/app/page";

afterEach(cleanup);

describe("HomePage", () => {
  it("lists the main modules of the system", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: /سامانه یکپارچه/ })
    ).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
    expect(screen.getByText("واحدهای سازمانی و مدارس")).toBeTruthy();
    expect(screen.getByText("پرسنل و ابلاغ‌ها")).toBeTruthy();
    expect(screen.getByText("گزارش‌ساز پویا و تراز")).toBeTruthy();
  });
});
