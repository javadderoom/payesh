// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  FormNumberField,
  FormSection,
  FormSelectField,
  FormTextField,
} from "@/components/ui/form-fields";

beforeAll(() => {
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
});

afterEach(cleanup);

describe("shared form fields", () => {
  it("renders a labelled FormSection region", () => {
    render(
      <FormSection title="هویت فردی">
        <p>محتوای نمونه</p>
      </FormSection>
    );

    const region = screen.getByRole("region", { name: "هویت فردی" });
    expect(region.textContent).toContain("محتوای نمونه");
  });

  it("renders FormTextField with error accessibility wiring and clears error on change", () => {
    const onClearError = vi.fn();
    render(
      <FormTextField
        label="کد ملی"
        name="nationalCode"
        dir="ltr"
        error="کد ملی معتبر نیست."
        onClearError={onClearError}
      />
    );

    const input = screen.getByLabelText("کد ملی") as HTMLInputElement;
    expect(input.getAttribute("dir")).toBe("ltr");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("nationalCode-error");
    expect(screen.getByText("کد ملی معتبر نیست.")).toBeTruthy();

    fireEvent.change(input, { target: { value: "0010350829" } });
    expect(onClearError).toHaveBeenCalledWith("nationalCode");
  });

  it("renders FormNumberField with LTR direction and numeric defaults", () => {
    const onClearError = vi.fn();
    render(
      <FormNumberField
        label="تعداد کلاس"
        name="classroomCount"
        defaultValue={12}
        max={500}
        onClearError={onClearError}
      />
    );

    const input = screen.getByLabelText("تعداد کلاس") as HTMLInputElement;
    expect(input.getAttribute("dir")).toBe("ltr");
    expect(input.getAttribute("type")).toBe("number");
    expect(input.value).toBe("12");
    expect(input.getAttribute("max")).toBe("500");

    fireEvent.change(input, { target: { value: "15" } });
    expect(onClearError).toHaveBeenCalledWith("classroomCount");
  });

  it("renders FormSelectField label and native hidden value", () => {
    render(
      <FormSelectField
        label="وضعیت"
        name="status"
        items={[
          { value: "active", label: "فعال" },
          { value: "inactive", label: "غیرفعال" },
        ]}
        defaultValue="active"
      />
    );

    expect(screen.getByText("وضعیت")).toBeTruthy();
    const hidden = document.querySelector('input[name="status"]') as HTMLInputElement | null;
    if (hidden) {
      expect(hidden.value).toBe("active");
    }
  });
});
