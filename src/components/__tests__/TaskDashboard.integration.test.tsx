import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TaskDashboard from "@/components/TaskDashboard";
import type { Task } from "@/types/task";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const getSessionMock = vi.fn();
const onAuthStateChangeMock = vi.fn();
const signOutMock = vi.fn();

vi.mock("@/lib/supabase-browser", () => ({
  createClient: () => ({
    auth: {
      getSession: getSessionMock,
      onAuthStateChange: onAuthStateChangeMock,
      signOut: signOutMock,
    },
  }),
}));

const FAKE_SESSION = {
  access_token: "test-access-token",
  user: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "student@example.com",
  },
};

function setupStatefulFetchMock(initialTasks: Task[] = []) {
  let tasks = [...initialTasks];
  let nextSeq = tasks.length + 1;

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = new Headers(init?.headers);

      if (headers.get("Authorization") !== `Bearer ${FAKE_SESSION.access_token}`) {
        return Response.json({ error: "Chưa đăng nhập" }, { status: 401 });
      }

      if (url === "/api/tasks" && method === "GET") {
        return Response.json({ data: [...tasks] }, { status: 200 });
      }

      if (url === "/api/tasks" && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { title: string };
        const created: Task = {
          id: `00000000-0000-4000-8000-00000000001${nextSeq++}`,
          title: body.title.trim(),
          is_done: false,
        };
        tasks = [created, ...tasks];
        return Response.json({ data: created }, { status: 201 });
      }

      if (url.startsWith("/api/tasks/") && method === "PATCH") {
        const id = url.replace("/api/tasks/", "");
        const body = JSON.parse(String(init?.body ?? "{}")) as Partial<Task>;
        const target = tasks.find((item) => item.id === id);
        if (!target) {
          return Response.json({ error: "Không tìm thấy công việc" }, { status: 404 });
        }
        const updated: Task = {
          ...target,
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.is_done !== undefined ? { is_done: body.is_done } : {}),
        };
        tasks = tasks.map((item) => (item.id === id ? updated : item));
        return Response.json({ data: updated }, { status: 200 });
      }

      if (url.startsWith("/api/tasks/") && method === "DELETE") {
        const id = url.replace("/api/tasks/", "");
        tasks = tasks.filter((item) => item.id !== id);
        return Response.json({ data: { id } }, { status: 200 });
      }

      return Response.json({ error: "Not found" }, { status: 404 });
    }
  );

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("TaskDashboard UI / Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionMock.mockResolvedValue({
      data: { session: FAKE_SESSION },
    });
    onAuthStateChangeMock.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    signOutMock.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("chuyển hướng về /login khi người dùng chưa có phiên đăng nhập", async () => {
    getSessionMock.mockResolvedValueOnce({ data: { session: null } });
    setupStatefulFetchMock();

    render(<TaskDashboard />);

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
  });

  it("hiển thị lỗi khi nhập tên công việc rỗng và không gọi POST /api/tasks", async () => {
    const user = userEvent.setup();
    const fetchMock = setupStatefulFetchMock([]);

    render(<TaskDashboard />);

    const input = await screen.findByLabelText(
      /tên bài học hoặc nhiệm vụ cần làm/i
    );
    await user.type(input, "    ");
    await user.click(screen.getByRole("button", { name: /thêm công việc/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /tên công việc không được để trống/i
    );

    const postCalls = fetchMock.mock.calls.filter(
      ([, init]) => (init?.method ?? "GET").toUpperCase() === "POST"
    );
    expect(postCalls).toHaveLength(0);
  });

  it("thêm công việc hợp lệ gọi POST /api/tasks kèm Bearer token và hiển thị lên danh sách", async () => {
    const user = userEvent.setup();
    const fetchMock = setupStatefulFetchMock([]);

    render(<TaskDashboard />);

    const input = await screen.findByLabelText(
      /tên bài học hoặc nhiệm vụ cần làm/i
    );
    await user.type(input, "  Ôn tập Giải tích chương 3  ");
    await user.click(screen.getByRole("button", { name: /thêm công việc/i }));

    expect(
      await screen.findByText("Ôn tập Giải tích chương 3")
    ).toBeInTheDocument();
    expect(input).toHaveValue("");

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/tasks" && (init?.method ?? "GET").toUpperCase() === "POST"
    );
    expect(postCall).toBeDefined();
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      title: "Ôn tập Giải tích chương 3",
    });
  });

  it("đánh dấu hoàn thành gọi PATCH /api/tasks/[id] và lọc đúng ở tab Đã xong", async () => {
    const user = userEvent.setup();
    const fetchMock = setupStatefulFetchMock([
      {
        id: "11111111-1111-4111-8111-111111111111",
        title: "Làm bài tập Tiếng Anh",
        is_done: false,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Đọc tài liệu Next.js 16",
        is_done: false,
      },
    ]);

    render(<TaskDashboard />);

    const toggleButton = await screen.findByRole("button", {
      name: 'Đánh dấu "Làm bài tập Tiếng Anh" là đã hoàn thành',
    });
    await user.click(toggleButton);

    await screen.findByRole("button", {
      name: 'Đánh dấu "Làm bài tập Tiếng Anh" là chưa xong',
    });

    const patchCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/tasks/11111111-1111-4111-8111-111111111111" &&
        init?.method === "PATCH"
    );
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ is_done: true });

    await user.click(screen.getByRole("tab", { name: /đã xong/i }));
    expect(screen.getByText("Làm bài tập Tiếng Anh")).toBeInTheDocument();
    expect(screen.queryByText("Đọc tài liệu Next.js 16")).not.toBeInTheDocument();
  });

  it("xóa công việc qua hộp thoại xác nhận gọi DELETE /api/tasks/[id] và gỡ khỏi giao diện", async () => {
    const user = userEvent.setup();
    const fetchMock = setupStatefulFetchMock([
      {
        id: "11111111-1111-4111-8111-111111111111",
        title: "Bài tập cần xóa",
        is_done: false,
      },
    ]);

    render(<TaskDashboard />);

    const deleteButton = await screen.findByRole("button", {
      name: 'Xóa công việc "Bài tập cần xóa"',
    });
    await user.click(deleteButton);

    const dialog = await screen.findByRole("dialog", {
      name: /xác nhận xóa công việc/i,
    });
    await user.click(
      within(dialog).getByRole("button", { name: /^xóa công việc$/i })
    );

    await waitFor(() => {
      expect(screen.queryByText("Bài tập cần xóa")).not.toBeInTheDocument();
    });

    const deleteCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === "/api/tasks/11111111-1111-4111-8111-111111111111" &&
        init?.method === "DELETE"
    );
    expect(deleteCall).toBeDefined();
  });
});
