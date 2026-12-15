import { expect, test } from "@playwright/test";
import { setupMockSupabaseAndTasksApi } from "./helpers/mock-backend";

test.describe("Bảo vệ trang công việc khi chưa đăng nhập", () => {
  test("người dùng chưa đăng nhập truy cập /tasks bị chuyển về /login", async ({
    page,
  }) => {
    await setupMockSupabaseAndTasksApi(page);

    await page.goto("/tasks");

    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Đăng nhập" })
    ).toBeVisible();
    await expect(page.getByLabel("Địa chỉ Email")).toBeVisible();
    await expect(page.getByLabel("Mật khẩu", { exact: true })).toBeVisible();
  });
});
