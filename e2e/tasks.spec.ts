import { expect, test } from "@playwright/test";
import { setupMockSupabaseAndTasksApi } from "./helpers/mock-backend";

test.describe("Luồng quản lý công việc E2E (mock Supabase Auth & API)", () => {
  test("đăng nhập -> thêm -> hoàn thành -> xóa việc và giữ dữ liệu sau khi tải lại trang", async ({
    page,
  }) => {
    await setupMockSupabaseAndTasksApi(page, []);

    // 1. Đăng nhập qua giao diện /login (phiên đăng nhập được @supabase/ssr lưu vào cookie)
    await page.goto("/login");
    await page.getByLabel("Địa chỉ Email").fill("minhanh@example.com");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("Password123!");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();

    await expect(page).toHaveURL(/\/tasks$/);
    await expect(
      page.getByRole("heading", { name: "Công việc học tập của tôi" })
    ).toBeVisible();

    // 2. Thêm 2 công việc mới
    const taskInput = page.getByLabel("Tên bài học hoặc nhiệm vụ cần làm");
    const addButton = page.getByRole("button", { name: "Thêm công việc" });

    await taskInput.fill("Ôn tập Giải tích chương 3");
    await addButton.click();
    await expect(page.getByText("Ôn tập Giải tích chương 3")).toBeVisible();

    await taskInput.fill("Viết báo cáo CI/CD GitHub Actions");
    await addButton.click();
    await expect(
      page.getByText("Viết báo cáo CI/CD GitHub Actions")
    ).toBeVisible();

    // 3. Đánh dấu hoàn thành công việc đầu tiên
    await page
      .getByRole("button", {
        name: 'Đánh dấu "Ôn tập Giải tích chương 3" là đã hoàn thành',
      })
      .click();

    await expect(
      page.getByRole("button", {
        name: 'Đánh dấu "Ôn tập Giải tích chương 3" là chưa xong',
      })
    ).toBeVisible();

    // 4. Tải lại trang và kiểm tra phiên đăng nhập + dữ liệu vẫn còn trong mock backend
    await page.reload();
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByText("Ôn tập Giải tích chương 3")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: 'Đánh dấu "Ôn tập Giải tích chương 3" là chưa xong',
      })
    ).toBeVisible();
    await expect(
      page.getByText("Viết báo cáo CI/CD GitHub Actions")
    ).toBeVisible();

    // 5. Xóa một công việc qua hộp thoại xác nhận rồi tải lại trang lần nữa
    await page
      .getByRole("button", {
        name: 'Xóa công việc "Viết báo cáo CI/CD GitHub Actions"',
      })
      .click();

    const confirmDialog = page.getByRole("dialog", {
      name: "Xác nhận xóa công việc?",
    });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: "Xóa công việc" }).click();

    await expect(
      page.getByText("Viết báo cáo CI/CD GitHub Actions")
    ).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Ôn tập Giải tích chương 3")).toBeVisible();
    await expect(
      page.getByText("Viết báo cáo CI/CD GitHub Actions")
    ).toHaveCount(0);
  });
});
