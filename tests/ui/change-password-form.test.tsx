// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm } from "@/app/(auth)/change-password/change-password-form";
import { ToastProvider, toast } from "@/components/ui/toast";

const { push, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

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

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
});

afterEach(() => {
  cleanup();
  toast.dismiss();
});

function renderForm(mustChange = false) {
  return render(
    <>
      <ChangePasswordForm mustChange={mustChange} />
      <ToastProvider />
    </>
  );
}

function fill(container: HTMLElement, values: [string, string, string]) {
  const [current, next, repeat] = values;
  fireEvent.change(container.querySelector('input[autocomplete="current-password"]')!, {
    target: { value: current },
  });
  const [newPassword, confirmPassword] = Array.from(
    container.querySelectorAll('input[autocomplete="new-password"]')
  );
  fireEvent.change(newPassword, { target: { value: next } });
  fireEvent.change(confirmPassword, { target: { value: repeat } });
}

function submit(container: HTMLElement) {
  fireEvent.submit(container.querySelector("form")!);
}

describe("ChangePasswordForm", () => {
  it("explains the forced change when the user must change the password", () => {
    renderForm(true);

    expect(
      screen.getByText("برای ادامه، ابتدا باید رمز عبور خود را تغییر دهید.")
    ).toBeTruthy();
  });

  it("refuses to submit when the new password and its repeat differ", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { container } = renderForm();
    fill(container, ["old-secret", "secret123", "secret124"]);
    submit(container);

    expect(
      await screen.findByText("رمز جدید و تکرار آن یکسان نیستند.")
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns to the home page after a successful change", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true }),
      })
    );

    const { container } = renderForm();
    fill(container, ["old-secret", "secret123", "secret123"]);
    submit(container);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the server error as a notification", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ ok: false, message: "رمز فعلی نادرست است." }),
      })
    );

    const { container } = renderForm();
    fill(container, ["wrong-secret", "secret123", "secret123"]);
    submit(container);

    expect(await screen.findByText("رمز فعلی نادرست است.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a notification when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const { container } = renderForm();
    fill(container, ["old-secret", "secret123", "secret123"]);
    submit(container);

    expect(await screen.findByText("ارتباط با سرور برقرار نشد.")).toBeTruthy();
  });
});
