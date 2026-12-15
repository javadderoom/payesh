// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/app/(auth)/login/login-form";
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

function renderLogin() {
  return render(
    <>
      <LoginForm nextPath="/dashboard" />
      <ToastProvider />
    </>
  );
}

function fillAndSubmit(container: HTMLElement) {
  fireEvent.change(container.querySelector('input[autocomplete="username"]')!, {
    target: { value: "k.mohammadi" },
  });
  fireEvent.change(
    container.querySelector('input[autocomplete="current-password"]')!,
    { target: { value: "secret123" } }
  );
  fireEvent.submit(container.querySelector("form")!);
}

describe("LoginForm", () => {
  it("sends the user to the requested page after a successful login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true, user: {} }),
      })
    );

    const { container } = renderLogin();
    fillAndSubmit(container);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(refresh).toHaveBeenCalled();
  });

  it("sends a user who must change their password to that page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true, user: { mustChangePassword: true } }),
      })
    );

    const { container } = renderLogin();
    fillAndSubmit(container);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/change-password"));
  });

  it("shows the server error as a notification", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ ok: false, message: "شناسه یا رمز نادرست است." }),
      })
    );

    const { container } = renderLogin();
    fillAndSubmit(container);

    expect(await screen.findByText("شناسه یا رمز نادرست است.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a notification when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const { container } = renderLogin();
    fillAndSubmit(container);

    expect(await screen.findByText("ارتباط با سرور برقرار نشد.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});
