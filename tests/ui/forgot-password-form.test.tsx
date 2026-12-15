// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "@/app/(auth)/forgot-password/forgot-password-form";
import { ToastProvider, toast } from "@/components/ui/toast";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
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
});

afterEach(() => {
  cleanup();
  toast.dismiss();
});

function renderForm() {
  return render(
    <>
      <ForgotPasswordForm />
      <ToastProvider />
    </>
  );
}

function submit(container: HTMLElement) {
  fireEvent.submit(container.querySelector("form")!);
}

function requestCode(container: HTMLElement, identifier = "k.mohammadi") {
  fireEvent.change(container.querySelector('input[autocomplete="username"]')!, {
    target: { value: identifier },
  });
  submit(container);
}

describe("ForgotPasswordForm", () => {
  it("moves to the confirm step and shows the dev code after a request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          message: "کد تایید ارسال شد.",
          devOtp: "654321",
        }),
      })
    );

    const { container } = renderForm();
    requestCode(container);

    expect(await screen.findByText("تعیین رمز جدید")).toBeTruthy();
    expect(screen.getByText("654321")).toBeTruthy();
  });

  it("shows the server error and stays on the request step", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: false, message: "اطلاعات کاربری یافت نشد." }),
      })
    );

    const { container } = renderForm();
    requestCode(container);

    expect(await screen.findByText("اطلاعات کاربری یافت نشد.")).toBeTruthy();
    expect(screen.getByText("بازنشانی رمز عبور")).toBeTruthy();
  });

  it("shows a notification when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const { container } = renderForm();
    requestCode(container);

    expect(await screen.findByText("ارتباط با سرور برقرار نشد.")).toBeTruthy();
  });

  it("refuses to reset when the new password and its repeat differ", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, message: "کد تایید ارسال شد." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = renderForm();
    requestCode(container);
    await screen.findByText("تعیین رمز جدید");

    fireEvent.change(container.querySelector('input[autocomplete="one-time-code"]')!, {
      target: { value: "123456" },
    });
    const [newPassword, confirmPassword] = Array.from(
      container.querySelectorAll('input[autocomplete="new-password"]')
    );
    fireEvent.change(newPassword, { target: { value: "secret123" } });
    fireEvent.change(confirmPassword, { target: { value: "secret124" } });
    submit(container);

    expect(
      await screen.findByText("رمز جدید و تکرار آن یکسان نیستند.")
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends the user back to login after a successful reset", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ok: true, message: "کد تایید ارسال شد." }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ ok: true }),
        })
    );

    const { container } = renderForm();
    requestCode(container);
    await screen.findByText("تعیین رمز جدید");

    fireEvent.change(container.querySelector('input[autocomplete="one-time-code"]')!, {
      target: { value: "123456" },
    });
    const [newPassword, confirmPassword] = Array.from(
      container.querySelectorAll('input[autocomplete="new-password"]')
    );
    fireEvent.change(newPassword, { target: { value: "secret123" } });
    fireEvent.change(confirmPassword, { target: { value: "secret123" } });
    submit(container);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });
});
