import { describe, expect, it } from "vitest";
import type { Task } from "@/types/task";
import {
  countRemainingTasks,
  createTaskInputSchema,
  filterTasksByStatus,
  getTaskCounts,
  getVisibleTasks,
  patchTaskInputSchema,
  searchTasks,
  sortTasks,
  taskIdSchema,
  taskTitleSchema,
} from "@/lib/tasks";

const SAMPLE_TASKS: Task[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Ôn tập Giải tích chương 3",
    subject: "Toán học",
    is_done: false,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Làm bài nghe Tiếng Anh Unit 5",
    subject: "Tiếng Anh",
    is_done: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    title: "Viết báo cáo CI/CD GitHub Actions",
    subject: "Lập trình",
    is_done: false,
  },
];

describe("taskTitleSchema và các schema Zod", () => {
  it("từ chối chuỗi rỗng (0 ký tự) và chuỗi chỉ gồm khoảng trắng", () => {
    expect(taskTitleSchema.safeParse("").success).toBe(false);
    expect(taskTitleSchema.safeParse("     ").success).toBe(false);
    expect(taskTitleSchema.safeParse(" \t\n ").success).toBe(false);
  });

  it("chấp nhận giá trị biên 1 ký tự và tự động trim khoảng trắng hai đầu", () => {
    const oneChar = taskTitleSchema.safeParse("A");
    expect(oneChar.success).toBe(true);
    if (oneChar.success) {
      expect(oneChar.data).toBe("A");
    }

    const padded = taskTitleSchema.safeParse("   Học bài   ");
    expect(padded.success).toBe(true);
    if (padded.success) {
      expect(padded.data).toBe("Học bài");
    }
  });

  it("chấp nhận giá trị biên 120 ký tự và từ chối 121 ký tự", () => {
    const exact120 = "a".repeat(120);
    const over121 = "a".repeat(121);

    const valid120 = taskTitleSchema.safeParse(exact120);
    expect(valid120.success).toBe(true);
    if (valid120.success) {
      expect(valid120.data).toHaveLength(120);
    }

    expect(taskTitleSchema.safeParse(over121).success).toBe(false);
  });

  it("createTaskInputSchema và patchTaskInputSchema từ chối body rỗng hoặc field lạ", () => {
    expect(
      createTaskInputSchema.safeParse({
        title: "Học Next.js",
        user_id: "hacker-id",
      }).success
    ).toBe(false);

    expect(patchTaskInputSchema.safeParse({}).success).toBe(false);
    expect(
      patchTaskInputSchema.safeParse({
        is_done: true,
        user_id: "hacker-id",
      }).success
    ).toBe(false);
    expect(
      patchTaskInputSchema.safeParse({
        title: "Cập nhật tiêu đề",
        is_done: true,
      }).success
    ).toBe(true);
  });

  it("taskIdSchema kiểm tra đúng định dạng UUID", () => {
    expect(
      taskIdSchema.safeParse("11111111-1111-4111-8111-111111111111").success
    ).toBe(true);
    expect(taskIdSchema.safeParse("invalid-uuid").success).toBe(false);
  });
});

describe("Các hàm thuần xử lý danh sách công việc", () => {
  it("filterTasksByStatus lọc đúng theo trạng thái all, pending, completed", () => {
    expect(filterTasksByStatus(SAMPLE_TASKS, "all")).toHaveLength(3);

    const pending = filterTasksByStatus(SAMPLE_TASKS, "pending");
    expect(pending.map((t) => t.id)).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "33333333-3333-4333-8333-333333333333",
    ]);

    const completed = filterTasksByStatus(SAMPLE_TASKS, "completed");
    expect(completed.map((t) => t.id)).toEqual([
      "22222222-2222-4222-8222-222222222222",
    ]);
  });

  it("searchTasks tìm kiếm không phân biệt hoa thường theo title và subject", () => {
    expect(searchTasks(SAMPLE_TASKS, "  giải tích ")).toHaveLength(1);
    expect(searchTasks(SAMPLE_TASKS, "GIẢI TÍCH")[0]?.title).toBe(
      "Ôn tập Giải tích chương 3"
    );
    expect(searchTasks(SAMPLE_TASKS, "lập trình")).toHaveLength(1);
    expect(searchTasks(SAMPLE_TASKS, "   ")).toHaveLength(3);
    expect(searchTasks(SAMPLE_TASKS, "không tồn tại")).toHaveLength(0);
  });

  it("sortTasks đảo thứ tự khi sortAsc = true và không làm biến đổi mảng gốc", () => {
    const snapshot = [...SAMPLE_TASKS];
    const defaultOrder = sortTasks(SAMPLE_TASKS, false);
    const reversedOrder = sortTasks(SAMPLE_TASKS, true);

    expect(defaultOrder.map((t) => t.id)).toEqual(snapshot.map((t) => t.id));
    expect(reversedOrder.map((t) => t.id)).toEqual(
      [...snapshot].reverse().map((t) => t.id)
    );
    expect(SAMPLE_TASKS).toEqual(snapshot);
  });

  it("getVisibleTasks kết hợp đồng thời lọc, tìm kiếm và sắp xếp", () => {
    const visible = getVisibleTasks(SAMPLE_TASKS, {
      filter: "pending",
      searchQuery: "",
      sortAsc: true,
    });

    expect(visible.map((t) => t.title)).toEqual([
      "Viết báo cáo CI/CD GitHub Actions",
      "Ôn tập Giải tích chương 3",
    ]);
  });

  it("countRemainingTasks và getTaskCounts tính đúng số việc còn lại và tiến độ", () => {
    expect(countRemainingTasks(SAMPLE_TASKS)).toBe(2);
    expect(getTaskCounts(SAMPLE_TASKS)).toEqual({
      totalCount: 3,
      completedCount: 1,
      pendingCount: 2,
      progressPercent: 33,
    });

    expect(getTaskCounts([])).toEqual({
      totalCount: 0,
      completedCount: 0,
      pendingCount: 0,
      progressPercent: 0,
    });
  });
});
