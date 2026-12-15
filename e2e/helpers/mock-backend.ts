import type { Page } from "@playwright/test";

export interface MockTaskRecord {
  id: string;
  title: string;
  is_done: boolean;
  created_at: string;
}

const MOCK_USER = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "minhanh@example.com",
  email_confirmed_at: "2026-01-01T00:00:00.000Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Minh Anh" },
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

function toBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function createMockAccessToken(expiresInSeconds = 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = toBase64Url(
    JSON.stringify({
      aud: "authenticated",
      exp: now + expiresInSeconds,
      iat: now,
      sub: MOCK_USER.id,
      email: MOCK_USER.email,
      role: "authenticated",
    })
  );
  return `${header}.${payload}.mock-signature`;
}

export async function setupMockSupabaseAndTasksApi(
  page: Page,
  initialTasks: MockTaskRecord[] = []
) {
  let tasks: MockTaskRecord[] = [...initialTasks];
  let sequence = tasks.length + 1;

  // Mock Supabase Auth endpoints (không dùng mạng hay project Supabase thật)
  await page.route("**/auth/v1/**", async (route) => {
    const url = new URL(route.request().url());

    if (url.pathname.endsWith("/token")) {
      const now = Math.floor(Date.now() / 1000);
      const accessToken = createMockAccessToken(3600);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: accessToken,
          token_type: "bearer",
          expires_in: 3600,
          expires_at: now + 3600,
          refresh_token: "mock-refresh-token",
          user: MOCK_USER,
        }),
      });
      return;
    }

    if (url.pathname.endsWith("/user")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_USER),
      });
      return;
    }

    if (url.pathname.endsWith("/logout")) {
      await route.fulfill({ status: 204, body: "" });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });

  // Mock in-memory backend cho /api/tasks và /api/tasks/[id]
  await page.route(
    (url) =>
      url.pathname === "/api/tasks" || url.pathname.startsWith("/api/tasks/"),
    async (route) => {
      const request = route.request();
      const method = request.method().toUpperCase();
      const url = new URL(request.url());
      const authHeader = request.headers()["authorization"] ?? "";

      if (!authHeader.startsWith("Bearer ")) {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: "Chưa đăng nhập" }),
        });
        return;
      }

      if (url.pathname === "/api/tasks" && method === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ data: tasks }),
        });
        return;
      }

      if (url.pathname === "/api/tasks" && method === "POST") {
        const body = (request.postDataJSON() ?? {}) as { title?: string };
        const trimmed = (body.title ?? "").trim();
        if (!trimmed || trimmed.length > 120) {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ error: "Tên phải có 1–120 ký tự" }),
          });
          return;
        }

        const created: MockTaskRecord = {
          id: `00000000-0000-4000-8000-${String(sequence++).padStart(12, "0")}`,
          title: trimmed,
          is_done: false,
          created_at: new Date().toISOString(),
        };
        tasks = [created, ...tasks];

        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ data: created }),
        });
        return;
      }

      if (url.pathname.startsWith("/api/tasks/")) {
        const id = url.pathname.replace("/api/tasks/", "");

        if (method === "PATCH") {
          const body = (request.postDataJSON() ?? {}) as {
            title?: string;
            is_done?: boolean;
          };
          const existing = tasks.find((item) => item.id === id);
          if (!existing) {
            await route.fulfill({
              status: 404,
              contentType: "application/json",
              body: JSON.stringify({ error: "Không tìm thấy công việc" }),
            });
            return;
          }

          const updated: MockTaskRecord = {
            ...existing,
            ...(body.title !== undefined ? { title: body.title.trim() } : {}),
            ...(body.is_done !== undefined ? { is_done: body.is_done } : {}),
          };
          tasks = tasks.map((item) => (item.id === id ? updated : item));

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ data: updated }),
          });
          return;
        }

        if (method === "DELETE") {
          const exists = tasks.some((item) => item.id === id);
          if (!exists) {
            await route.fulfill({
              status: 404,
              contentType: "application/json",
              body: JSON.stringify({ error: "Không tìm thấy công việc" }),
            });
            return;
          }

          tasks = tasks.filter((item) => item.id !== id);
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ data: { id } }),
          });
          return;
        }
      }

      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "Not found" }),
      });
    }
  );
}
