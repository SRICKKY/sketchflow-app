import { createRng, roughen, roundedRectOutline } from "@/canvas/rough";
import {
  boardBounds,
  buildScene,
  type CanvasElement,
  cornerRadius,
  elbowPath,
  elementBounds,
  type Measure,
  type PathDrawable,
  rectPath,
  type TextDrawable,
  wrapText,
} from "@/canvas/scene";
import { getDarkModeColor } from "@/canvas/themeColors";

/** Every character is half the font size wide. */
const measure: Measure = (text, font) => text.length * font.size * 0.5;

const base = {
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  strokeWidth: 2,
  opacity: 1,
  fillStyle: "solid",
  strokeStyle: "solid",
  roughness: 0,
  rotation: 0,
  seed: 1,
};

function el(fields: CanvasElement): CanvasElement {
  return { ...base, ...fields };
}

describe("rough outlines", () => {
  it("matches the Park-Miller sequence", () => {
    const rng = createRng(1);
    expect(rng()).toBeCloseTo(16806 / 2147483646, 12);
  });

  it("draws two pen passes that close without a seam", () => {
    const outline = roundedRectOutline(0, 0, 100, 60, 10);
    const passes = roughen(outline, 42, 2);
    expect(passes).toHaveLength(2);
    expect(passes[0]).toHaveLength(outline.length);
    expect(roughen(outline, 42, 0)).toEqual([outline]);
  });
});

describe("geometry", () => {
  it("rounds corners like the canvas", () => {
    expect(cornerRadius(100, 50, "sharp")).toBe(0);
    expect(cornerRadius(100, 50, "round")).toBe(6);
    expect(cornerRadius(400, 400, "round")).toBe(12);
    expect(cornerRadius(400, 400, "soft")).toBe(20);
  });

  it("writes rectangles as path data", () => {
    expect(rectPath(0, 0, 10, 20, 0)).toBe("M0 0 H10 V20 H0 Z");
    expect(rectPath(0, 0, 10, 20, 50)).toContain("A5 5 0 0 1");
  });

  it("rounds elbow corners", () => {
    const d = elbowPath(
      [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
      22,
    );
    expect(d).toBe("M 0 0 L 78 0 Q 100 0 100 22 L 100 100");
  });

  it("includes rotation in bounds", () => {
    const box = elementBounds(
      el({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        rotation: Math.PI / 4,
      }),
    );
    expect(box.width).toBeCloseTo(100 * Math.SQRT2, 6);
  });

  it("fits every element and frame name", () => {
    const bounds = boardBounds([
      el({ type: "frame", x: 0, y: 0, width: 100, height: 100 }),
      el({
        type: "line",
        x: 200,
        y: 200,
        points: [
          { x: 0, y: 0 },
          { x: 50, y: 50 },
        ],
      }),
    ]);
    expect(bounds).toEqual({ x: 0, y: -24, width: 251, height: 275 });
    expect(boardBounds([])).toBeNull();
  });
});

describe("text", () => {
  it("wraps greedily and keeps long words whole", () => {
    const width = (line: string) => line.length;
    expect(wrapText("one two three", 7, width)).toEqual(["one two", "three"]);
    expect(wrapText("unbreakable", 3, width)).toEqual(["unbreakable"]);
    expect(wrapText("a\n\nb", null, width)).toEqual(["a", "", "b"]);
  });

  it("wraps bound labels at their container's width", () => {
    const scene = buildScene(
      [
        el({ id: "box", type: "rectangle", x: 0, y: 0, width: 72, height: 80 }),
        el({
          id: "label",
          type: "text",
          containerId: "box",
          text: "aaaa bbbb",
          fontSize: 10,
          x: 16,
          y: 30,
          width: 20,
          height: 13,
          textAlign: "center",
          zIndex: 1,
        }),
      ],
      { dark: false, measure },
    );
    const text = scene.find((d) => d.kind === "text") as TextDrawable;
    // 72 - 2 * 16 = 40px of room: "aaaa bbbb" is 45px wide.
    expect(text.lines).toEqual(["aaaa", "bbbb"]);
    expect(text.align).toBe("center");
    expect(text.x).toBe(26);
  });
});

describe("buildScene", () => {
  it("draws in zIndex order", () => {
    const scene = buildScene(
      [
        el({
          id: "b",
          type: "rectangle",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          zIndex: 2,
        }),
        el({
          id: "a",
          type: "ellipse",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          zIndex: 1,
        }),
      ],
      { dark: false, measure },
    );
    expect((scene[0] as PathDrawable).d).toContain("A5 5 0 1 0");
    expect((scene[1] as PathDrawable).d).toMatch(/^M/);
  });

  it("draws rough shapes as two passes, filling only the first", () => {
    const scene = buildScene(
      [
        el({
          type: "rectangle",
          x: 0,
          y: 0,
          width: 100,
          height: 60,
          roughness: 1,
          backgroundColor: "#ffc9c9",
        }),
      ],
      { dark: false, measure },
    ) as PathDrawable[];
    expect(scene).toHaveLength(2);
    expect(scene[0]!.fill).toEqual({ kind: "solid", color: "#ffc9c9" });
    expect(scene[1]!.fill).toBeNull();
  });

  it("adds arrowheads and dashes", () => {
    const scene = buildScene(
      [
        el({
          type: "arrow",
          x: 0,
          y: 0,
          strokeStyle: "dashed",
          startArrowhead: "dot",
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
        }),
      ],
      { dark: false, measure },
    ) as PathDrawable[];
    expect(scene).toHaveLength(3);
    expect(scene[0]!.stroke?.dash).toEqual([10, 7]);
    expect(scene[1]!.stroke?.dash).toBeNull();
    expect(scene[2]!.fill).toEqual({ kind: "solid", color: "#1e1e1e" });
  });

  it("uses hatch fills", () => {
    const [shape] = buildScene(
      [
        el({
          type: "diamond",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          backgroundColor: "#a5d8ff",
          fillStyle: "cross-hatch",
        }),
      ],
      { dark: false, measure },
    ) as PathDrawable[];
    expect(shape!.fill).toEqual({
      kind: "hatch",
      color: "#a5d8ff",
      cross: true,
      width: 1,
    });
  });

  it("clips frame contents, but not connectors leaving the frame", () => {
    const scene = buildScene(
      [
        el({
          id: "f",
          type: "frame",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          name: "Flow",
        }),
        el({
          id: "in",
          type: "rectangle",
          frameId: "f",
          x: 10,
          y: 10,
          width: 20,
          height: 20,
          zIndex: 1,
        }),
        el({
          id: "out",
          type: "rectangle",
          x: 300,
          y: 10,
          width: 20,
          height: 20,
          zIndex: 1,
        }),
        el({
          id: "arrow",
          type: "arrow",
          frameId: "f",
          x: 30,
          y: 20,
          points: [
            { x: 0, y: 0 },
            { x: 270, y: 0 },
          ],
          startBinding: { elementId: "in" },
          endBinding: { elementId: "out" },
          zIndex: 2,
        }),
      ],
      { dark: false, measure },
    );
    const frameLabel = scene[1] as TextDrawable;
    expect(frameLabel.lines).toEqual(["Flow"]);
    expect(frameLabel.yIs).toBe("baseline");
    expect(scene[2]!.clip?.d).toBe(rectPath(0, 0, 100, 100, 10));
    expect(scene[3]!.clip).toBeNull();
    expect(scene[4]!.clip).toBeNull();
  });

  it("themes colours in dark mode and keeps them in light mode", () => {
    const shapes: CanvasElement[] = [
      el({ type: "rectangle", x: 0, y: 0, width: 10, height: 10 }),
    ];
    const [light] = buildScene(shapes, {
      dark: false,
      measure,
    }) as PathDrawable[];
    const [dark] = buildScene(shapes, {
      dark: true,
      measure,
    }) as PathDrawable[];
    expect(light!.stroke?.color).toBe("#1e1e1e");
    expect(dark!.stroke?.color).toBe(getDarkModeColor("#1e1e1e"));
  });

  it("colours stroke-following icons", () => {
    const [icon] = buildScene(
      [
        el({
          type: "svg",
          x: 0,
          y: 0,
          width: 24,
          height: 24,
          strokeColor: "#1971c2",
          icon: { color: "stroke" },
          svg: '<svg viewBox="0 0 24 24"><path stroke="currentColor" d="M0 0"/></svg>',
        }),
      ],
      { dark: false, measure },
    );
    expect(icon).toMatchObject({ kind: "svg" });
    expect((icon as { markup: string }).markup).toContain('stroke="#1971c2"');
  });

  it("lays out notes inside their padding", () => {
    const scene = buildScene(
      [
        el({
          type: "note",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          backgroundColor: "#fff3bf",
          text: "Call the team",
          fontSize: 10,
          createdAt: "Dec 30",
        }),
      ],
      { dark: false, measure },
    );
    const body = scene[1] as TextDrawable;
    expect(body.x).toBe(14);
    expect(body.lines).toEqual(["Call the team"]);
    const date = scene[2] as TextDrawable;
    expect(date).toMatchObject({ align: "right", x: 86, y: 90, opacity: 0.55 });
  });

  it("skips unknown types and leaves open freehand strokes unfilled", () => {
    const scene = buildScene(
      [
        el({ type: "mystery", x: 0, y: 0 }),
        el({
          type: "freehand",
          x: 0,
          y: 0,
          backgroundColor: "#ffc9c9",
          points: [
            { x: 0, y: 0 },
            { x: 5, y: 5 },
            { x: 10, y: 0 },
          ],
        }),
      ],
      { dark: false, measure },
    ) as PathDrawable[];
    expect(scene).toHaveLength(1);
    expect(scene[0]!.fill).toBeNull();
  });
});
