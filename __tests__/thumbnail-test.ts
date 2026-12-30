import { adaptInk, buildThumbnail } from "@/boards/thumbnail";

it("returns null for an empty board", () => {
  expect(buildThumbnail([])).toBeNull();
  expect(
    buildThumbnail([
      { type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: true },
    ]),
  ).toBeNull();
});

it("fits the view box around every element", () => {
  const thumb = buildThumbnail([
    {
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      strokeColor: "#1e1e1e",
      backgroundColor: "transparent",
    },
    {
      type: "arrow",
      x: 100,
      y: 50,
      width: 100,
      height: 100,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
    },
  ])!;
  const [x, y, w, h] = thumb.viewBox.split(" ").map(Number);
  expect(x).toBeLessThan(0);
  expect(y).toBeLessThan(0);
  expect(x + w).toBeGreaterThan(200);
  expect(y + h).toBeGreaterThan(150);
  expect(thumb.shapes.map((s) => s.kind)).toEqual(["rect", "polyline"]);
  expect(thumb.shapes[0]).toMatchObject({ stroke: "#1e1e1e", fill: null });
});

it("draws text as bars and notes as filled cards", () => {
  const thumb = buildThumbnail([
    {
      type: "text",
      x: 0,
      y: 0,
      width: 200,
      height: 75,
      fontSize: 20,
      strokeColor: "#1971c2",
    },
    { type: "note", x: 0, y: 100, width: 100, height: 100 },
  ])!;
  const bars = thumb.shapes.filter(
    (s) => s.kind === "rect" && s.fill === "#1971c2",
  );
  expect(bars).toHaveLength(3);
  expect(thumb.shapes.at(-1)).toMatchObject({ fill: "#fff3bf" });
});

it("lightens near-black ink only in dark mode", () => {
  expect(adaptInk("#1e1e1e", true)).toBe("#dee2e6");
  expect(adaptInk("#1e1e1e", false)).toBe("#1e1e1e");
  expect(adaptInk("#e03131", true)).toBe("#e03131");
});

it("turns the element's rotation from radians into degrees", () => {
  const thumb = buildThumbnail([
    {
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      rotation: Math.PI / 2,
    },
  ])!;
  expect(thumb.shapes[0].rotate).toBeCloseTo(90);
});
