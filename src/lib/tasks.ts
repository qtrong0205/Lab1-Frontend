import { z } from "zod";
import type { Task, TaskFilter } from "@/types/task";

export const TASK_TITLE_MIN_LENGTH = 1;
export const TASK_TITLE_MAX_LENGTH = 120;

export const taskTitleSchema = z
  .string()
  .trim()
  .min(TASK_TITLE_MIN_LENGTH)
  .max(TASK_TITLE_MAX_LENGTH);

export const createTaskInputSchema = z
  .object({
    title: taskTitleSchema,
  })
  .strict();

export const taskIdSchema = z.string().uuid();

export const patchTaskInputSchema = z
  .object({
    title: taskTitleSchema.optional(),
    is_done: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export function filterTasksByStatus(
  tasks: readonly Task[],
  filter: TaskFilter
): Task[] {
  if (filter === "pending") {
    return tasks.filter((task) => !task.is_done);
  }
  if (filter === "completed") {
    return tasks.filter((task) => task.is_done);
  }
  return [...tasks];
}

export function searchTasks(
  tasks: readonly Task[],
  searchQuery: string
): Task[] {
  const normalizedSearch = searchQuery.trim().toLowerCase();
  if (!normalizedSearch) {
    return [...tasks];
  }

  return tasks.filter(
    (task) =>
      task.title.toLowerCase().includes(normalizedSearch) ||
      Boolean(task.subject && task.subject.toLowerCase().includes(normalizedSearch))
  );
}

export function sortTasks(tasks: readonly Task[], sortAsc: boolean): Task[] {
  return sortAsc ? [...tasks].reverse() : [...tasks];
}

export function getVisibleTasks(
  tasks: readonly Task[],
  options: {
    filter: TaskFilter;
    searchQuery: string;
    sortAsc: boolean;
  }
): Task[] {
  const filtered = filterTasksByStatus(tasks, options.filter);
  const searched = searchTasks(filtered, options.searchQuery);
  return sortTasks(searched, options.sortAsc);
}

export function countRemainingTasks(tasks: readonly Task[]): number {
  return tasks.filter((task) => !task.is_done).length;
}

export function getTaskCounts(tasks: readonly Task[]) {
  const totalCount = tasks.length;
  const pendingCount = countRemainingTasks(tasks);
  const completedCount = totalCount - pendingCount;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    totalCount,
    completedCount,
    pendingCount,
    progressPercent,
  };
}
