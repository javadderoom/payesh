// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { JalaliDateInput } from "@/components/ui/jalali-date-input";
import { formatJalaliDate } from "@/core/jalali";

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

function field(onChange = vi.fn()) {
  render(<JalaliDateInput label="تاریخ ابلاغ" onChange={onChange} />);
  const input = screen.getByPlaceholderText("1405/01/01");
  return { input, onChange };
}

describe("JalaliDateInput", () => {
  it("parses Persian digits into a Date on blur", () => {
    const { input, onChange } = field();

    fireEvent.change(input, { target: { value: "۱۴۰۵/۰۱/۰۱" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(formatJalaliDate(onChange.mock.calls[0][0])).toBe("1405/01/01");
    expect(screen.queryByText(/تاریخ شمسی معتبر نیست/)).toBeNull();
  });

  it("flags an invalid Jalali date instead of keeping it", () => {
    const { input, onChange } = field();

    fireEvent.change(input, { target: { value: "1405/13/40" } });
    fireEvent.blur(input);

    expect(screen.getByText(/تاریخ شمسی معتبر نیست/)).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports an empty value as null", () => {
    const { input, onChange } = field();

    fireEvent.change(input, { target: { value: "1405/01/01" } });
    fireEvent.change(input, { target: { value: "" } });

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("renders digits and placeholder LTR at standard control height", () => {
    const { input } = field();

    expect(input.getAttribute("dir")).toBe("ltr");
    expect((input as HTMLInputElement).style.minHeight).toBe("");
  });

  it("clears invalid state as soon as typed input becomes valid and syncs external value changes", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <JalaliDateInput label="تاریخ ابلاغ" value={null} onChange={onChange} />
    );
    const input = screen.getByPlaceholderText("1405/01/01") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "1405/13/40" } });
    fireEvent.blur(input);
    expect(input.getAttribute("aria-invalid")).toBe("true");

    fireEvent.change(input, { target: { value: "1405/02/15" } });
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);

    rerender(
      <JalaliDateInput
        label="تاریخ ابلاغ"
        value={new Date("2026-03-21T00:00:00Z")}
        onChange={onChange}
      />
    );
    expect(input.value).toBe("1405/01/01");
  });
});
