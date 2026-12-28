import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "./setup";
import { renderAppAt, sampleAdmin, sampleUser } from "./testUtils";

describe("Admin Users CRUD & Audit Logs", () => {
  it("lists users, creates a user, displays LAST_ADMIN_PROTECTED error, and views audit diff", async () => {
    const user = userEvent.setup();
    const users = [sampleAdmin, sampleUser];

    server.use(
      http.post("/api/v1/auth/refresh", () =>
        HttpResponse.json({
          access_token: "admin-token",
          token_type: "Bearer",
          expires_in: 900,
          user: sampleAdmin,
        }),
      ),
      http.get("/api/v1/admin/users", () =>
        HttpResponse.json({
          items: users,
          pagination: { page: 1, page_size: 15, total_items: users.length, total_pages: 1 },
        }),
      ),
      http.post("/api/v1/admin/users", async ({ request }) => {
        const body = (await request.json()) as { email: string; display_name?: string; role?: "user" | "admin" };
        const created = {
          ...sampleUser,
          id: "0195f1b2-0003-7000-8000-000000000003",
          email: body.email,
          display_name: body.display_name || "",
          role: body.role || "user",
        };
        users.push(created);
        return HttpResponse.json(created, { status: 201 });
      }),
      http.delete(`/api/v1/admin/users/${sampleAdmin.id}`, () =>
        HttpResponse.json(
          {
            error: {
              code: "LAST_ADMIN_PROTECTED",
              message: "Cannot delete the last active admin.",
              request_id: "req_admin_guard",
            },
          },
          { status: 409 },
        ),
      ),
      http.get("/api/v1/admin/audit-logs", () =>
        HttpResponse.json({
          items: [
            {
              id: "0195f1b2-aaaa-7000-8000-000000000001",
              actor_type: "admin",
              actor_id: sampleAdmin.id,
              actor_role: "admin",
              action: "admin.user.created",
              resource_type: "user",
              target_user_id: "0195f1b2-0003-7000-8000-000000000003",
              source_service: "member-web-mvp",
              request_id: "req_audit_01",
              ip_address: "127.0.0.1",
              user_agent: "vitest",
              changes: { after: { role: "user", status: "active" } },
              created_at: "2026-12-28T10:00:00Z",
            },
          ],
          pagination: { page: 1, page_size: 20, total_items: 1, total_pages: 1 },
        }),
      ),
    );

    renderAppAt(["/admin/users"]);

    expect(await screen.findByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("admin@example.com")).toBeInTheDocument();

    // Create a new user
    await user.click(screen.getByRole("button", { name: "新增會員" }));
    await user.type(screen.getByLabelText("電子郵件（必填）"), "bob@example.com");
    await user.type(screen.getByLabelText("顯示名稱"), "Bob Lin");
    await user.click(screen.getByRole("button", { name: "確認建立" }));
    expect(await screen.findByText("bob@example.com")).toBeInTheDocument();

    // Attempt to delete the sole admin -> shows localized 409 error
    const deleteButtons = screen.getAllByRole("button", { name: "刪除" });
    await user.click(deleteButtons[0]);
    await user.click(screen.getByRole("button", { name: "確認軟刪除" }));
    expect(
      await screen.findByText("系統必須保留至少一位啟用中的管理員，無法降權、停權或刪除。"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "取消" }));

    // Navigate to Audit Logs and inspect JSON diff modal
    await user.click(screen.getByRole("link", { name: "稽核紀錄" }));
    const inspectBtn = await screen.findByRole("button", { name: "檢視 Diff" });
    expect(inspectBtn).toBeInTheDocument();
    await user.click(inspectBtn);
    expect(await screen.findByText(/req_audit_01/)).toBeInTheDocument();
    expect(screen.getByText(/稽核詳情：admin\.user\.created/)).toBeInTheDocument();
  });
});
