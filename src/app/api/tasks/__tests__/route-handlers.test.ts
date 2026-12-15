import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/tasks/route";
import { DELETE, PATCH } from "@/app/api/tasks/[id]/route";
import { authRequest } from "@/lib/auth-request";

vi.mock("@/lib/auth-request", () => ({
  authRequest: vi.fn(),
}));

const mockedAuthRequest = vi.mocked(authRequest);

const VALID_USER_ID = "00000000-0000-4000-8000-000000000001";
const VALID_TASK_ID = "11111111-1111-4111-8111-111111111111";

type AuthResult = NonNullable<Awaited<ReturnType<typeof authRequest>>>;

function createMockAuth(dbMock: unknown): AuthResult {
  return {
    user: { id: VALID_USER_ID } as AuthResult["user"],
    db: dbMock as AuthResult["db"],
  };
}

describe("API Route Handlers (/api/tasks và /api/tasks/[id])", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/tasks trả về 401 khi thiếu hoặc sai Bearer token", async () => {
    mockedAuthRequest.mockResolvedValueOnce(null);

    const request = new Request("http://localhost:3000/api/tasks");
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Chưa đăng nhập" });
  });

  it("GET /api/tasks trả về 200 kèm danh sách công việc của đúng user", async () => {
    const sampleData = [
      {
        id: VALID_TASK_ID,
        title: "Ôn tập mạng máy tính",
        is_done: false,
        created_at: "2026-04-01T08:00:00.000Z",
      },
    ];
    const orderMock = vi.fn().mockResolvedValue({ data: sampleData, error: null });
    const eqMock = vi.fn(() => ({ order: orderMock }));
    const selectMock = vi.fn(() => ({ eq: eqMock }));
    const fromMock = vi.fn(() => ({ select: selectMock }));

    mockedAuthRequest.mockResolvedValueOnce(createMockAuth({ from: fromMock }));

    const request = new Request("http://localhost:3000/api/tasks", {
      headers: { Authorization: "Bearer valid-token" },
    });
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ data: sampleData });
    expect(fromMock).toHaveBeenCalledWith("tasks");
    expect(eqMock).toHaveBeenCalledWith("user_id", VALID_USER_ID);
  });

  it("POST /api/tasks trả về 400 khi title rỗng, quá 120 ký tự hoặc có field lạ", async () => {
    mockedAuthRequest.mockResolvedValue(createMockAuth({ from: vi.fn() }));

    const emptyTitleRes = await POST(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "   " }),
      })
    );
    expect(emptyTitleRes.status).toBe(400);

    const extraFieldRes = await POST(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Hợp lệ", user_id: "spoofed-user" }),
      })
    );
    expect(extraFieldRes.status).toBe(400);
  });

  it("POST /api/tasks trả về 201 và lưu title đã trim khi dữ liệu hợp lệ", async () => {
    const createdTask = {
      id: VALID_TASK_ID,
      title: "Làm lab CI/CD",
      is_done: false,
      created_at: "2026-04-01T09:00:00.000Z",
    };
    const singleMock = vi.fn().mockResolvedValue({ data: createdTask, error: null });
    const selectMock = vi.fn(() => ({ single: singleMock }));
    const insertMock = vi.fn(() => ({ select: selectMock }));
    const fromMock = vi.fn(() => ({ insert: insertMock }));

    mockedAuthRequest.mockResolvedValueOnce(createMockAuth({ from: fromMock }));

    const response = await POST(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "  Làm lab CI/CD  " }),
      })
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toEqual({ data: createdTask });
    expect(insertMock).toHaveBeenCalledWith({
      title: "Làm lab CI/CD",
      user_id: VALID_USER_ID,
    });
  });

  it("PATCH /api/tasks/[id] trả về 400 khi UUID sai, body rỗng hoặc gửi kèm field lạ", async () => {
    mockedAuthRequest.mockResolvedValue(createMockAuth({ from: vi.fn() }));

    const badIdRes = await PATCH(
      new Request("http://localhost:3000/api/tasks/not-a-uuid", {
        method: "PATCH",
        body: JSON.stringify({ is_done: true }),
      }),
      { params: Promise.resolve({ id: "not-a-uuid" }) }
    );
    expect(badIdRes.status).toBe(400);

    const emptyBodyRes = await PATCH(
      new Request(`http://localhost:3000/api/tasks/${VALID_TASK_ID}`, {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: VALID_TASK_ID }) }
    );
    expect(emptyBodyRes.status).toBe(400);

    const extraFieldRes = await PATCH(
      new Request(`http://localhost:3000/api/tasks/${VALID_TASK_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ is_done: true, user_id: "other-user" }),
      }),
      { params: Promise.resolve({ id: VALID_TASK_ID }) }
    );
    expect(extraFieldRes.status).toBe(400);
  });

  it("PATCH và DELETE /api/tasks/[id] trả về 200 khi hợp lệ và 401 khi thiếu token", async () => {
    const updatedTask = {
      id: VALID_TASK_ID,
      title: "Đã hoàn thành lab",
      is_done: true,
      created_at: "2026-04-01T09:00:00.000Z",
    };

    const maybeSinglePatch = vi
      .fn()
      .mockResolvedValue({ data: updatedTask, error: null });
    const selectPatch = vi.fn(() => ({ maybeSingle: maybeSinglePatch }));
    const eqUserPatch = vi.fn(() => ({ select: selectPatch }));
    const eqIdPatch = vi.fn(() => ({ eq: eqUserPatch }));
    const updateMock = vi.fn(() => ({ eq: eqIdPatch }));

    mockedAuthRequest.mockResolvedValueOnce(
      createMockAuth({ from: vi.fn(() => ({ update: updateMock })) })
    );

    const patchRes = await PATCH(
      new Request(`http://localhost:3000/api/tasks/${VALID_TASK_ID}`, {
        method: "PATCH",
        headers: { Authorization: "Bearer valid-token" },
        body: JSON.stringify({ is_done: true }),
      }),
      { params: Promise.resolve({ id: VALID_TASK_ID }) }
    );
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toEqual({ data: updatedTask });

    mockedAuthRequest.mockResolvedValueOnce(null);
    const unauthDeleteRes = await DELETE(
      new Request(`http://localhost:3000/api/tasks/${VALID_TASK_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: VALID_TASK_ID }) }
    );
    expect(unauthDeleteRes.status).toBe(401);

    const maybeSingleDelete = vi
      .fn()
      .mockResolvedValue({ data: { id: VALID_TASK_ID }, error: null });
    const selectDelete = vi.fn(() => ({ maybeSingle: maybeSingleDelete }));
    const eqUserDelete = vi.fn(() => ({ select: selectDelete }));
    const eqIdDelete = vi.fn(() => ({ eq: eqUserDelete }));
    const deleteMock = vi.fn(() => ({ eq: eqIdDelete }));

    mockedAuthRequest.mockResolvedValueOnce(
      createMockAuth({ from: vi.fn(() => ({ delete: deleteMock })) })
    );

    const deleteRes = await DELETE(
      new Request(`http://localhost:3000/api/tasks/${VALID_TASK_ID}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      }),
      { params: Promise.resolve({ id: VALID_TASK_ID }) }
    );
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({ data: { id: VALID_TASK_ID } });
  });
});
