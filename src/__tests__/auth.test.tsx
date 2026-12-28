import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "./setup";
import { renderAppAt, sampleUser } from "./testUtils";
import { apiClient, getAccessToken, setAccessToken } from "../api/client";

describe("Authentication & Single-Flight Refresh", () => {
  it("completes two-step Email OTP login and redirects to /profile", async () => {
    const user = userEvent.setup();
    let observedSourceHeader = "";

    server.use(
      http.post("/api/v1/auth/refresh", () =>
        HttpResponse.json(
          { error: { code: "MISSING_REFRESH_TOKEN", message: "missing", request_id: "r1" } },
          { status: 401 },
        ),
      ),
      http.post("/api/v1/auth/otp/request", ({ request }) => {
        observedSourceHeader = request.headers.get("X-Source-Service") || "";
        return HttpResponse.json(
          { message: "sent", expires_in: 300, resend_after: 60 },
          { status: 202 },
        );
      }),
      http.post("/api/v1/auth/otp/verify", () =>
        HttpResponse.json({
          access_token: "fresh-access-token",
          token_type: "Bearer",
          expires_in: 900,
          user: sampleUser,
        }),
      ),
      http.get("/api/v1/users/me", () =>
        HttpResponse.json({
          ...sampleUser,
          identities: [],
        }),
      ),
    );

    renderAppAt(["/login"]);

    const emailInput = await screen.findByLabelText("電子郵件信箱");
    await user.type(emailInput, "alice@example.com");
    await user.click(screen.getByRole("button", { name: "寄送 6 位數驗證碼" }));

    const otpInput = await screen.findByLabelText("6 位數驗證碼");
    expect(observedSourceHeader).toBe("member-web-mvp");

    await user.type(otpInput, "123456");
    await user.click(screen.getByRole("button", { name: "驗證並登入" }));

    expect(await screen.findByRole("heading", { name: "個人中心" })).toBeInTheDocument();
    expect(getAccessToken()).toBe("fresh-access-token");
    expect(localStorage.getItem("access_token")).toBeNull();
  });

  it("handles OAuth callback single-use exchange code", async () => {
    let exchangeCalls = 0;

    server.use(
      http.post("/api/v1/auth/refresh", () =>
        HttpResponse.json(
          { error: { code: "MISSING_REFRESH_TOKEN", message: "missing", request_id: "r2" } },
          { status: 401 },
        ),
      ),
      http.post("/api/v1/auth/oauth/exchange", () => {
        exchangeCalls += 1;
        return HttpResponse.json({
          access_token: "oauth-jwt-token",
          token_type: "Bearer",
          expires_in: 900,
          user: sampleUser,
        });
      }),
      http.get("/api/v1/users/me", () =>
        HttpResponse.json({
          ...sampleUser,
          identities: [
            {
              id: "0195f1b2-9999-7000-8000-000000000001",
              provider: "google",
              provider_email: "alice@example.com",
              created_at: "2026-12-28T09:05:00Z",
            },
          ],
        }),
      ),
    );

    renderAppAt(["/auth/callback?code=single-use-exchange-code-123456"]);

    expect(await screen.findByRole("heading", { name: "個人中心" })).toBeInTheDocument();
    expect(await screen.findByText(/google OAuth/i)).toBeInTheDocument();
    expect(exchangeCalls).toBe(1);
  });

  it("deduplicates concurrent 401 refreshes via Single-Flight lock", async () => {
    let refreshCount = 0;
    setAccessToken("expired-token");

    server.use(
      http.get("/api/v1/users/me", ({ request }) => {
        if (request.headers.get("Authorization") === "Bearer expired-token") {
          return HttpResponse.json(
            { error: { code: "INVALID_ACCESS_TOKEN", message: "expired", request_id: "r3" } },
            { status: 401 },
          );
        }
        return HttpResponse.json({ ...sampleUser, identities: [] });
      }),
      http.post("/api/v1/auth/refresh", async () => {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 30));
        return HttpResponse.json({
          access_token: "rotated-new-token",
          token_type: "Bearer",
          expires_in: 900,
          user: sampleUser,
        });
      }),
    );

    const [res1, res2] = await Promise.all([
      apiClient.GET("/v1/users/me"),
      apiClient.GET("/v1/users/me"),
    ]);

    await waitFor(() => {
      expect(res1.response.status).toBe(200);
      expect(res2.response.status).toBe(200);
    });
    expect(refreshCount).toBe(1);
    expect(getAccessToken()).toBe("rotated-new-token");
  });
});
