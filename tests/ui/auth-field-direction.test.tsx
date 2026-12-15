// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AuthField } from "@/app/(auth)/auth-card";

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

describe("AuthField direction", () => {
  it("keeps the Persian label RTL and lays a Latin control out LTR", () => {
    document.documentElement.dir = "rtl";
    const { container } = render(
      <AuthField label="شناسه کاربری" dir="ltr">
        <input aria-label="شناسه" />
      </AuthField>
    );

    // The label stays in the page's RTL flow; only the control flips.
    expect(screen.getByText("شناسه کاربری")).toBeTruthy();
    const control = container.querySelector('div[dir="ltr"]');
    expect(control).toBeTruthy();
    expect(control?.querySelector("input")).toBeTruthy();
  });

  it("leaves the control in the page direction by default", () => {
    const { container } = render(
      <AuthField label="رمز عبور">
        <input aria-label="رمز" />
      </AuthField>
    );

    expect(container.querySelector("[dir]")).toBeNull();
  });
});
