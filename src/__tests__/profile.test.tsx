import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "./setup";
import { renderAppAt, sampleUser } from "./testUtils";

describe("Profile Page & Regular User RBAC", () => {
  it("allows updating self display_name and blocks regular user from /admin/users", async () => {
    const user = userEvent.setup();
    let currentUser = { ...sampleUser };

    server.use(
      http.post("/api/v1/auth/refresh", () =>
        HttpResponse.json({
          access_token: "user-token",
          token_type: "Bearer",
          expires_in: 900,
          user: currentUser,
        }),
      ),
      http.get("/api/v1/users/me", () =>
        HttpResponse.json({
          ...currentUser,
          identities: [],
        }),
      ),
      http.patch("/api/v1/users/me", async ({ request }) => {
        const body = (await request.json()) as { display_name?: string; avatar_url?: string };
        currentUser = {
          ...currentUser,
          display_name: body.display_name ?? currentUser.display_name,
          avatar_url: body.avatar_url ?? currentUser.avatar_url,
        };
        return HttpResponse.json(currentUser);
      }),
    );

    // Regular user attempting to visit /admin/users must be redirected to /profile
    renderAppAt(["/admin/users"]);

    expect(await screen.findByRole("heading", { name: "個人中心" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "會員管理" })).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText("顯示名稱");
    await user.clear(nameInput);
    await user.type(nameInput, "Alice Updated");
    await user.click(screen.getByRole("button", { name: "儲存變更" }));

    expect(await screen.findByText("個人資料已更新並寫入稽核紀錄。")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Alice Updated" })).toBeInTheDocument();
  });
});
