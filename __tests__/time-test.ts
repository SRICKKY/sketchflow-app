import { timeAgo } from "@/lib/time";

const now = new Date("2026-12-30T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

it.each([
  [ago(10_000), "just now"],
  [ago(5 * 60_000), "5 min ago"],
  [ago(3 * 3_600_000), "3 h ago"],
  [ago(30 * 3_600_000), "yesterday"],
  [ago(4 * 86_400_000), "4 days ago"],
])("%s → %s", (iso, label) => {
  expect(timeAgo(iso, now)).toBe(label);
});

it("shows a date for older edits, with the year when it differs", () => {
  expect(timeAgo("2026-11-02T12:00:00Z", now)).toMatch(/Nov/);
  expect(timeAgo("2025-11-02T12:00:00Z", now)).toMatch(/2025/);
});
