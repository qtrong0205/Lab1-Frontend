## 1. Thay đổi trong PR này là gì?

- [ ] Mô tả ngắn gọn nội dung thay đổi:
  - ...

## 2. Kiểm thử nào kiểm tra thay đổi này?

- [ ] Unit test (`src/lib/__tests__/tasks.test.ts`): ...
- [ ] API Route test (`src/app/api/tasks/__tests__/route-handlers.test.ts`): ...
- [ ] UI / Integration test (`src/components/__tests__/TaskDashboard.integration.test.tsx`): ...
- [ ] E2E Playwright (`e2e/*.spec.ts`): ...

## 3. Checklist trước khi Merge

- [ ] Đã chạy xanh `npm test` và `npm run build` ở máy cá nhân
- [ ] Đã chạy xanh `npm run test:e2e` (nếu ảnh hưởng luồng giao diện / điều hướng)
- [ ] Không chứa khóa thật, token, hoặc tệp `.env.local`
- [ ] Hai status check `unit-and-build` và `e2e` trên GitHub Actions đều đạt (xanh)
