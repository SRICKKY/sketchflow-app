import { ApiError } from "@/api";
import type { CanvasElement, Measure } from "@/canvas/scene";
import {
  createArrow,
  createLabel,
  createNote,
  createShape,
  createText,
  DEFAULT_STYLE,
  randomId,
  todayNoteDate,
} from "@/editor/elements";
import {
  elbowPoints,
  fitElementToBox,
  fitTextBox,
  followBindings,
  handleAt,
  hitTest,
  layoutLabel,
  moveElement,
  pathMidpoint,
  resizeBox,
  rotateElement,
  rotationTo,
  selectionBox,
  selectionFor,
  trimToOutline,
} from "@/editor/geometry";
import { applyAfter, createEditorStore, visibleElements } from "@/editor/store";
import { BoardSync, type PatchBody, type SaveStatus } from "@/editor/sync";

const measure: Measure = (text, font) => text.length * font.size * 0.5;

function rect(fields: CanvasElement = {}): CanvasElement {
  return {
    ...createShape("rectangle", 0, 0, DEFAULT_STYLE, 1),
    width: 100,
    height: 50,
    ...fields,
  };
}

describe("new elements", () => {
  it("match the web editor's defaults and the server schema", () => {
    const shape = createShape("ellipse", 10, 20, DEFAULT_STYLE, 3);
    expect(shape).toMatchObject({
      type: "ellipse",
      x: 10,
      y: 20,
      strokeColor: "#1e1e1e",
      backgroundColor: "transparent",
      strokeWidth: 2,
      roundness: "soft",
      groupId: null,
      frameId: null,
      locked: false,
      zIndex: 3,
    });
    expect(createArrow(0, 0, DEFAULT_STYLE, 1)).toMatchObject({
      arrowType: "elbow",
      routing: "elbow",
      endArrowhead: "arrow",
      startBinding: null,
    });
    expect(createText(0, 0, DEFAULT_STYLE, 1, "Hi")).toMatchObject({
      fontFamily: "sketch",
      fillStyle: "none",
      autoResize: true,
    });
    expect(createNote(0, 0, DEFAULT_STYLE, 1, "")).toMatchObject({
      backgroundColor: "#fef08a",
      strokeColor: "#ca8a04",
      width: 220,
    });
  });

  it("makes url-safe ids and note dates", () => {
    expect(randomId()).toMatch(/^[\w-]{12}$/);
    expect(todayNoteDate(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("hit testing", () => {
  const box = rect({ id: "box", zIndex: 1 });
  const label = {
    ...createLabel(box, DEFAULT_STYLE, "Hi"),
    id: "label",
    x: 40,
    y: 15,
    width: 20,
    height: 20,
  };
  const line = {
    ...createArrow(0, 100, DEFAULT_STYLE, 2),
    id: "line",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
  };

  it("finds the topmost element and turns labels into their shape", () => {
    expect(hitTest([box, label, line], { x: 50, y: 25 }, 4)?.id).toBe("box");
    expect(hitTest([box, line], { x: 50, y: 103 }, 4)?.id).toBe("line");
    expect(hitTest([box, line], { x: 50, y: 80 }, 4)).toBeNull();
  });

  it("skips locked elements and respects rotation", () => {
    expect(hitTest([{ ...box, locked: true }], { x: 50, y: 25 }, 4)).toBeNull();
    const turned = rect({ rotation: Math.PI / 2 });
    // Turned upright: 50 wide, 100 tall around (50, 25).
    expect(hitTest([turned], { x: 50, y: -20 }, 2)).not.toBeNull();
    expect(hitTest([turned], { x: 95, y: 25 }, 2)).toBeNull();
  });

  it("selects whole groups", () => {
    const a = rect({ id: "a", groupId: "g" });
    const b = rect({ id: "b", groupId: "g" });
    expect(selectionFor([a, b, box], a)).toEqual(["a", "b"]);
    expect(selectionFor([a, b, box], box)).toEqual(["box"]);
  });
});

describe("transforms", () => {
  it("resizes from the opposite corner", () => {
    const box = { x: 0, y: 0, width: 100, height: 50, rotation: 0 };
    expect(resizeBox(box, "se", { x: 150, y: 80 })).toEqual({
      x: 0,
      y: 0,
      width: 150,
      height: 80,
      rotation: 0,
    });
    expect(resizeBox(box, "w", { x: 40, y: 999 })).toMatchObject({
      x: 40,
      width: 60,
      height: 50,
    });
  });

  it("stretches lines with their box", () => {
    const line = {
      ...createArrow(0, 0, DEFAULT_STYLE, 1),
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    };
    const from = { x: 0, y: 0, width: 10, height: 10, rotation: 0 };
    const to = { x: 0, y: 0, width: 20, height: 40, rotation: 0 };
    expect(fitElementToBox(line, from, to).points).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 40 },
    ]);
  });

  it("scales text with corner handles", () => {
    const text = {
      ...createText(0, 0, DEFAULT_STYLE, 1, "Hi"),
      width: 100,
      height: 20,
    };
    const from = { x: 0, y: 0, width: 100, height: 20, rotation: 0 };
    const to = { x: 0, y: 0, width: 200, height: 40, rotation: 0 };
    expect(fitElementToBox(text, from, to).fontSize).toBe(40);
  });

  it("rotates in 15 degree snaps and finds handles", () => {
    const box = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
    expect(rotationTo(box, { x: 151, y: 50 })).toBeCloseTo(Math.PI / 2, 6);
    expect(handleAt(box, 1, { x: 101, y: 99 }, 10, true)).toBe("se");
    expect(handleAt(box, 1, { x: 50, y: -27 }, 10, true)).toBe("rotate");
    expect(handleAt(box, 1, { x: 101, y: 99 }, 10, false)).toBeNull();
    const turned = rotateElement(rect(), { x: 50, y: 25 }, Math.PI);
    expect(turned).toMatchObject({ x: 0, y: 0, rotation: Math.PI });
  });

  it("boxes several elements together", () => {
    expect(selectionBox([rect(), moveElement(rect(), 200, 100)])).toEqual({
      x: 0,
      y: 0,
      width: 300,
      height: 150,
      rotation: 0,
    });
  });
});

describe("labels and connectors", () => {
  it("stops a connector end at the shape's outline", () => {
    const box = rect({ width: 200, height: 100 });
    const arrow = {
      ...createArrow(100, 50, DEFAULT_STYLE, 1),
      points: [
        { x: 0, y: 0 },
        { x: 300, y: 0 },
      ],
    };
    const trimmed = trimToOutline(arrow, box, "start");
    expect(trimmed.x).toBeCloseTo(200, 3);
    expect(trimmed.y).toBe(50);
    expect(trimmed.width).toBeCloseTo(200, 3);
    expect((trimmed.points as { x: number }[])[1]!.x).toBeCloseTo(200, 3);
    // An end already outside the shape is left alone.
    expect(trimToOutline(arrow, box, "end")).toBe(arrow);
  });

  it("centres a label in its shape", () => {
    const box = rect({ width: 200, height: 100 });
    const label = layoutLabel(
      box,
      createLabel(box, DEFAULT_STYLE, "Hello"),
      measure,
    );
    // "Hello" at 20px is 50px wide, plus a pixel.
    expect(label).toMatchObject({ width: 51, x: 74.5, height: 26, y: 37 });
  });

  it("puts arrow labels halfway along", () => {
    const arrow = {
      ...createArrow(0, 0, DEFAULT_STYLE, 1),
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
    };
    expect(pathMidpoint(arrow)).toEqual({ x: 100, y: 0 });
  });

  it("sizes free text to its content", () => {
    const text = fitTextBox(
      createText(0, 0, DEFAULT_STYLE, 1, "ab\nabcd"),
      measure,
    );
    expect(text).toMatchObject({ width: 41, height: 52 });
  });

  it("moves the bound end of an arrow", () => {
    const arrow = {
      ...createArrow(0, 0, DEFAULT_STYLE, 1),
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      endBinding: { elementId: "box", focus: 0 },
      arrowType: "sharp",
    };
    const box = rect({ id: "box", x: 100, y: -25, width: 50, height: 50 });
    const moved = followBindings(
      arrow,
      new Map([["box", { before: box, after: { ...box, y: 25 } }]]),
    );
    expect(moved?.points).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ]);
    // Resizing keeps the end at the same place on the shape's edge.
    const resized = followBindings(
      arrow,
      new Map([
        ["box", { before: box, after: { ...box, width: 100, height: 100 } }],
      ]),
    );
    expect(resized?.points).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 25 },
    ]);
    // An elbow arrow is routed afresh between its new ends.
    const elbow = followBindings(
      { ...arrow, arrowType: "elbow" },
      new Map([["box", { before: box, after: { ...box, y: 25 } }]]),
    );
    expect(elbow?.points).toEqual(elbowPoints(100, 50));
    expect(followBindings(arrow, new Map())).toBeNull();
  });

  it("draws new elbow arrows across, down, across", () => {
    expect(elbowPoints(100, 40)).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 40 },
      { x: 100, y: 40 },
    ]);
    expect(elbowPoints(100, 0)).toHaveLength(2);
  });
});

describe("editor store", () => {
  it("applies, undoes and redoes edits, telling the saver each time", () => {
    const saved: Record<string, CanvasElement | null>[] = [];
    const a = rect({ id: "a" });
    const store = createEditorStore([a], (after) => saved.push(after));
    const moved = moveElement(a, 10, 0);
    store.getState().select(["a"]);
    store.getState().commit({ before: { a }, after: { a: moved } });
    expect(store.getState().elements).toEqual([moved]);
    store.getState().undo();
    expect(store.getState().elements).toEqual([a]);
    store.getState().redo();
    expect(store.getState().elements).toEqual([moved]);
    expect(saved).toEqual([{ a: moved }, { a }, { a: moved }]);
    store.getState().commit({ before: { a: moved }, after: { a: null } });
    expect(store.getState().selection).toEqual([]);
    expect(store.getState().redoStack).toEqual([]);
  });

  it("skips edits that change nothing and shows drafts", () => {
    const a = rect({ id: "a" });
    const onEdit = jest.fn();
    const store = createEditorStore([a], onEdit);
    store.getState().commit({ before: { a }, after: { a } });
    expect(onEdit).not.toHaveBeenCalled();
    const b = rect({ id: "b" });
    store.getState().preview({ b });
    expect(visibleElements(store.getState())).toEqual([a, b]);
    expect(applyAfter([a, b], { a: null })).toEqual([b]);
  });
});

describe("saving", () => {
  const instant = () => Promise.resolve();
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  function setup(send: jest.Mock, reload = jest.fn()) {
    const statuses: SaveStatus["kind"][] = [];
    const rebased: CanvasElement[][] = [];
    const sync = new BoardSync({
      revision: 5,
      send,
      reload,
      onRebase: (elements) => rebased.push(elements),
      onStatus: (status) => statuses.push(status.kind),
      wait: instant,
    });
    return { sync, statuses, rebased };
  }

  it("sends edits in order and merges ones made meanwhile", async () => {
    const bodies: PatchBody[] = [];
    let release!: () => void;
    const send = jest.fn((body: PatchBody) => {
      bodies.push(body);
      return bodies.length === 1
        ? new Promise<{ revision: number }>((resolve) => {
            release = () => resolve({ revision: 6 });
          })
        : Promise.resolve({ revision: 7 });
    });
    const { sync, statuses } = setup(send);
    sync.push({ a: rect({ id: "a" }) });
    sync.push({ b: rect({ id: "b" }) });
    sync.push({ c: rect({ id: "c" }) });
    sync.push({ c: null });
    release();
    await flush();
    await flush();
    expect(bodies.map((b) => b.baseRevision)).toEqual([5, 6]);
    expect(bodies[1]!.upserts.map((e) => e.id)).toEqual(["b"]);
    expect(bodies[1]!.deletedIds).toEqual(["c"]);
    expect(bodies[0]!.clientOperationId).toMatch(/^mobile-[\w-]+$/);
    expect(sync.currentRevision).toBe(7);
    expect(statuses[statuses.length - 1]).toBe("saved");
  });

  it("reloads and replays on a conflict", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new ApiError("The board changed.", 409))
      .mockResolvedValueOnce({ revision: 9 });
    const theirs = rect({ id: "theirs" });
    const reload = jest
      .fn()
      .mockResolvedValue({ revision: 8, elements: [theirs] });
    const { sync, rebased } = setup(send, reload);
    const mine = rect({ id: "mine" });
    sync.push({ mine });
    await flush();
    await flush();
    expect(rebased).toEqual([[theirs, mine]]);
    expect(send.mock.calls[1][0].baseRevision).toBe(8);
    expect(send.mock.calls[1][0].clientOperationId).not.toBe(
      send.mock.calls[0][0].clientOperationId,
    );
    expect(sync.currentRevision).toBe(9);
  });

  it("retries the same request when offline", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new ApiError("offline", 0))
      .mockResolvedValueOnce({ revision: 6 });
    const { sync, statuses } = setup(send);
    sync.push({ a: rect({ id: "a" }) });
    await flush();
    await flush();
    expect(send.mock.calls[1][0].clientOperationId).toBe(
      send.mock.calls[0][0].clientOperationId,
    );
    expect(statuses).toEqual(["saving", "offline", "saving", "saved"]);
  });

  it("gives up on an edit the server refuses, and reloads", async () => {
    const send = jest
      .fn()
      .mockRejectedValue(
        new ApiError("This board is read-only on the Free plan.", 403),
      );
    const reload = jest.fn().mockResolvedValue({ revision: 5, elements: [] });
    const statuses: SaveStatus[] = [];
    const sync = new BoardSync({
      revision: 5,
      send,
      reload,
      onRebase: jest.fn(),
      onStatus: (status) => statuses.push(status),
      wait: instant,
    });
    sync.push({ a: rect({ id: "a" }) });
    await flush();
    await flush();
    expect(statuses[statuses.length - 1]).toEqual({
      kind: "failed",
      message: "This board is read-only on the Free plan.",
    });
    expect(reload).toHaveBeenCalled();
    expect(sync.hasPending).toBe(false);
  });
});
