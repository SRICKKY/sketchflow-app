import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";

import {
  type BoardSnapshot,
  patchBoardElements,
  getBoardSnapshot,
} from "@/api";
import type { CanvasInput, SelectionOverlay } from "@/canvas/BoardCanvas";
import type { FontCache } from "@/canvas/fonts";
import type { CanvasElement, Measure } from "@/canvas/scene";

import {
  createArrow,
  createFreehand,
  createLabel,
  createLine,
  createNote,
  createShape,
  createText,
  type DrawStyle,
  type ShapeType,
} from "./elements";
import {
  type Box,
  elbowPoints,
  elementBox,
  fitElementToBox,
  fitTextBox,
  followBindings,
  handleAt,
  type Handle,
  handlePositions,
  hitTest,
  isBoundText,
  isLinear,
  layoutLabel,
  moveElement,
  num,
  type Point,
  resizeBox,
  rotateElement,
  rotationTo,
  selectionBox,
  selectionFor,
  type ShapeChange,
  trimToOutline,
} from "./geometry";
import {
  type Change,
  createEditorStore,
  type EditorState,
  type Tool,
  visibleElements,
} from "./store";
import { BoardSync, type SaveStatus } from "./sync";

/** Touch slop and handle reach, in screen points. */
const TOUCH_SLOP = 10;
const HANDLE_REACH = 24;
/** A tap with a shape tool places a shape this size. */
const TAP_SHAPE = { width: 160, height: 100 };
/** Pen points closer than this (screen points) are skipped. */
const PEN_STEP = 2;

const fallbackMeasure: Measure = (text, font) => text.length * font.size * 0.55;

type Session =
  | {
      kind: "move";
      start: Point;
      /** Everything that moves: the selection, frame contents, labels. */
      originals: CanvasElement[];
    }
  | {
      kind: "resize";
      handle: Exclude<Handle, "rotate">;
      box: Box;
      originals: CanvasElement[];
      single: boolean;
    }
  | { kind: "rotate"; box: Box; originals: CanvasElement[] }
  | { kind: "create"; start: Point; element: CanvasElement; type: Tool }
  | { kind: "pen"; element: CanvasElement; points: Point[] }
  | { kind: "erase"; erased: Set<string> };

export interface TextEdit {
  title: string;
  initialValue: string;
  confirmLabel: string;
  submit: (text: string) => void;
}

export interface BoardEditor {
  state: EditorState;
  visible: CanvasElement[];
  status: SaveStatus;
  input: CanvasInput;
  overlay: SelectionOverlay | null;
  textEdit: TextEdit | null;
  closeTextEdit: () => void;
  setTool: (tool: Tool) => void;
  undo: () => void;
  redo: () => void;
  deleteSelection: () => void;
  /** Changes the style of new elements and of the selection. */
  applyStyle: (style: Partial<DrawStyle>) => void;
  /** Saves edits still waiting, e.g. before leaving. */
  hasUnsaved: () => boolean;
}

function idOf(element: CanvasElement): string {
  return element.id as string;
}

function maxZ(elements: CanvasElement[]): number {
  let max = 0;
  for (const element of elements) max = Math.max(max, num(element, "zIndex"));
  return max;
}

/**
 * The elements that change along with `changed`: labels laid out again in
 * their moved or resized containers, and connected arrow ends that follow.
 */
function withDependents(
  all: CanvasElement[],
  changed: Map<string, CanvasElement>,
  measure: Measure,
): Map<string, CanvasElement> {
  const byId = new Map(all.map((e) => [idOf(e), e]));
  const out = new Map(changed);
  const shapes = new Map<string, ShapeChange>();
  for (const [id, after] of changed) {
    const before = byId.get(id);
    if (before && after && !isLinear(after)) shapes.set(id, { before, after });
  }
  for (const element of all) {
    const id = idOf(element);
    if (out.has(id)) continue;
    if (element.type === "arrow" || element.type === "line") {
      const moved = followBindings(element, shapes);
      if (moved) out.set(id, moved);
    }
  }
  for (const element of all) {
    if (!isBoundText(element)) continue;
    const container = out.get(element.containerId as string);
    if (container) {
      out.set(
        idOf(element),
        layoutLabel(container, out.get(idOf(element)) ?? element, measure),
      );
    }
  }
  return out;
}

function changeFrom(
  committed: CanvasElement[],
  after: Record<string, CanvasElement | null>,
): Change {
  const byId = new Map(committed.map((e) => [idOf(e), e]));
  const before: Record<string, CanvasElement | null> = {};
  for (const id of Object.keys(after)) before[id] = byId.get(id) ?? null;
  return { before, after };
}

/** Labels bound to any of `ids`. */
function labelsOf(all: CanvasElement[], ids: Set<string>): CanvasElement[] {
  return all.filter((e) => isBoundText(e) && ids.has(e.containerId as string));
}

export function useBoardEditor({
  boardId,
  snapshot,
  fonts,
}: {
  boardId: string;
  snapshot: BoardSnapshot;
  fonts: FontCache | null;
}): BoardEditor {
  const measure = fonts?.measure ?? fallbackMeasure;
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  // The store hands every edit to the saver; the saver puts the server's
  // board back into the store after a conflict.
  const [{ store, sync }] = useState(() => {
    const holder: { sync: BoardSync | null } = { sync: null };
    const editorStore = createEditorStore(
      snapshot.elements as CanvasElement[],
      (after) => holder.sync?.push(after),
    );
    holder.sync = new BoardSync({
      revision: snapshot.revision,
      send: (body) => patchBoardElements(boardId, body),
      reload: async () => {
        const fresh = await getBoardSnapshot(boardId);
        return { revision: fresh.revision, elements: fresh.elements };
      },
      onRebase: (elements) => editorStore.getState().replaceElements(elements),
      onStatus: setStatus,
    });
    return { store: editorStore, sync: holder.sync };
  });
  useEffect(() => {
    sync.start();
    return () => sync.stop();
  }, [sync]);

  const state = useStore(store);
  const visible = useMemo(() => visibleElements(state), [state]);
  const session = useRef<Session | null>(null);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);

  const selected = useMemo(() => {
    const ids = new Set(state.selection);
    return visible.filter((e) => ids.has(idOf(e)));
  }, [visible, state.selection]);
  const box = useMemo(() => selectionBox(selected), [selected]);

  const overlay = useMemo((): SelectionOverlay | null => {
    if (!box || state.tool !== "select") return null;
    // Use a scale of 1 for the corners; the rotate handle's distance is
    // added on screen by the canvas.
    const positions = handlePositions(box, 1);
    const corners = ["nw", "ne", "se", "sw"].map(
      (h) => positions.find((p) => p.handle === h)!.point,
    );
    const top = positions.find((p) => p.handle === "n")!.point;
    const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const length = Math.hypot(top.x - c.x, top.y - c.y) || 1;
    const direction =
      box.height > 0
        ? { x: (top.x - c.x) / length, y: (top.y - c.y) / length }
        : { x: Math.sin(box.rotation), y: -Math.cos(box.rotation) };
    const resizable = !(
      selected.length === 1 &&
      isLinear(selected[0]!) &&
      box.width * box.height === 0
    );
    return {
      corners,
      handles: resizable
        ? positions.filter((p) => p.handle !== "rotate").map((p) => p.point)
        : [],
      rotate: { from: top, direction },
    };
  }, [box, state.tool, selected]);

  const commitDraft = useCallback(
    (after: Record<string, CanvasElement | null>) => {
      store.getState().commit(changeFrom(store.getState().elements, after));
    },
    [store],
  );

  const preview = useCallback(
    (changed: Map<string, CanvasElement>) => {
      const all = store.getState().elements;
      store
        .getState()
        .preview(Object.fromEntries(withDependents(all, changed, measure)));
    },
    [store, measure],
  );

  // Text -----------------------------------------------------------------

  const closeTextEdit = useCallback(() => setTextEdit(null), []);

  const editText = useCallback(
    (target: CanvasElement) => {
      const all = store.getState().elements;
      const style = store.getState().style;
      if (target.type === "text" || target.type === "note") {
        setTextEdit({
          title: target.type === "note" ? "Edit note" : "Edit text",
          initialValue: typeof target.text === "string" ? target.text : "",
          confirmLabel: "Done",
          submit: (text) => {
            if (target.type === "text" && text.trim().length === 0) {
              commitDraft({ [idOf(target)]: null });
              return;
            }
            let next: CanvasElement = { ...target, text };
            if (target.type === "text") {
              const container = all.find((e) => e.id === target.containerId);
              next = container
                ? layoutLabel(container, next, measure)
                : fitTextBox(next, measure);
            }
            commitDraft({ [idOf(target)]: next });
          },
        });
        return;
      }
      // A shape or connector: edit its label, adding one if needed.
      const existing = labelsOf(all, new Set([idOf(target)]))[0];
      setTextEdit({
        title: existing ? "Edit label" : "Add a label",
        initialValue: typeof existing?.text === "string" ? existing.text : "",
        confirmLabel: "Done",
        submit: (text) => {
          if (text.trim().length === 0) {
            if (existing) commitDraft({ [idOf(existing)]: null });
            return;
          }
          const label = existing
            ? { ...existing, text }
            : createLabel(target, style, text);
          commitDraft({
            [idOf(label)]: layoutLabel(target, label, measure),
          });
        },
      });
    },
    [store, commitDraft, measure],
  );

  // Touches ----------------------------------------------------------------

  const eraseAt = useCallback(
    (point: Point, scale: number, erased: Set<string>) => {
      const all = visibleElements(store.getState());
      const hit = hitTest(all, point, TOUCH_SLOP / scale);
      if (!hit || erased.has(idOf(hit))) return false;
      erased.add(idOf(hit));
      for (const label of labelsOf(all, new Set([idOf(hit)]))) {
        erased.add(idOf(label));
      }
      return true;
    },
    [store],
  );

  const input = useMemo((): CanvasInput => {
    const style = () => store.getState().style;
    const tool = () => store.getState().tool;
    return {
      onDragStart: (point, scale) => {
        const current = store.getState();
        const all = current.elements;
        switch (tool()) {
          case "hand":
          case "text":
          case "note":
            return false;
          case "select": {
            const sel = selectionBox(
              all.filter((e) => current.selection.includes(idOf(e))),
            );
            if (sel) {
              const single = current.selection.length === 1;
              const only = single
                ? all.find((e) => idOf(e) === current.selection[0])
                : undefined;
              const canResize = !(
                only &&
                isLinear(only) &&
                sel.width * sel.height === 0
              );
              const handle = handleAt(
                sel,
                scale,
                point,
                HANDLE_REACH / scale,
                canResize,
              );
              const chosen = all.filter((e) =>
                current.selection.includes(idOf(e)),
              );
              if (handle === "rotate") {
                session.current = {
                  kind: "rotate",
                  box: sel,
                  originals: chosen,
                };
                return true;
              }
              if (handle) {
                session.current = {
                  kind: "resize",
                  handle,
                  box: sel,
                  originals: chosen,
                  single,
                };
                return true;
              }
            }
            const hit = hitTest(all, point, TOUCH_SLOP / scale);
            if (!hit) return false;
            let ids = current.selection;
            if (!ids.includes(idOf(hit))) {
              ids = selectionFor(all, hit);
              current.select(ids);
            }
            const moving = new Set(ids);
            // A frame takes what's inside it along.
            for (const e of all) {
              if (typeof e.frameId === "string" && moving.has(e.frameId)) {
                moving.add(idOf(e));
              }
            }
            session.current = {
              kind: "move",
              start: point,
              originals: all.filter((e) => moving.has(idOf(e))),
            };
            return true;
          }
          case "eraser": {
            const erased = new Set<string>();
            eraseAt(point, scale, erased);
            session.current = { kind: "erase", erased };
            current.preview(
              Object.fromEntries([...erased].map((id) => [id, null])),
            );
            return true;
          }
          case "pen": {
            const element = createFreehand(
              point.x,
              point.y,
              style(),
              maxZ(all) + 1,
            );
            session.current = {
              kind: "pen",
              element,
              points: [{ x: 0, y: 0 }],
            };
            return true;
          }
          default: {
            const z = maxZ(all) + 1;
            const t = tool();
            const element =
              t === "arrow"
                ? createArrow(point.x, point.y, style(), z)
                : t === "line"
                  ? createLine(point.x, point.y, style(), z)
                  : createShape(t as ShapeType, point.x, point.y, style(), z);
            session.current = {
              kind: "create",
              start: point,
              element,
              type: t,
            };
            return true;
          }
        }
      },

      onDragMove: (point, scale) => {
        const s = session.current;
        if (!s) return;
        switch (s.kind) {
          case "move": {
            const dx = point.x - s.start.x;
            const dy = point.y - s.start.y;
            preview(
              new Map(
                s.originals.map((e) => [idOf(e), moveElement(e, dx, dy)]),
              ),
            );
            return;
          }
          case "resize": {
            const next = resizeBox(s.box, s.handle, point);
            preview(
              new Map(
                s.originals.map((e) => [
                  idOf(e),
                  fitElementToBox(e, s.single ? elementBox(e) : s.box, next),
                ]),
              ),
            );
            return;
          }
          case "rotate": {
            const by = rotationTo(s.box, point) - s.box.rotation;
            const pivot = {
              x: s.box.x + s.box.width / 2,
              y: s.box.y + s.box.height / 2,
            };
            preview(
              new Map(
                s.originals.map((e) => [idOf(e), rotateElement(e, pivot, by)]),
              ),
            );
            return;
          }
          case "create": {
            const dx = point.x - s.start.x;
            const dy = point.y - s.start.y;
            let next: CanvasElement;
            if (s.type === "arrow" || s.type === "line") {
              const pts =
                s.type === "arrow" && s.element.arrowType === "elbow"
                  ? elbowPoints(dx, dy)
                  : [
                      { x: 0, y: 0 },
                      { x: dx, y: dy },
                    ];
              next = {
                ...s.element,
                points: pts,
                width: Math.abs(dx),
                height: Math.abs(dy),
              };
            } else {
              next = {
                ...s.element,
                x: Math.min(s.start.x, point.x),
                y: Math.min(s.start.y, point.y),
                width: Math.abs(dx),
                height: Math.abs(dy),
              };
            }
            s.element = next;
            store.getState().preview({ [idOf(next)]: next });
            return;
          }
          case "pen": {
            const local = {
              x: point.x - num(s.element, "x"),
              y: point.y - num(s.element, "y"),
            };
            const last = s.points[s.points.length - 1]!;
            if (
              Math.hypot(local.x - last.x, local.y - last.y) <
              PEN_STEP / scale
            ) {
              return;
            }
            s.points.push(local);
            const xs = s.points.map((p) => p.x);
            const ys = s.points.map((p) => p.y);
            s.element = {
              ...s.element,
              points: [...s.points],
              width: Math.max(...xs) - Math.min(...xs),
              height: Math.max(...ys) - Math.min(...ys),
            };
            store.getState().preview({ [idOf(s.element)]: s.element });
            return;
          }
          case "erase": {
            if (eraseAt(point, scale, s.erased)) {
              store
                .getState()
                .preview(
                  Object.fromEntries([...s.erased].map((id) => [id, null])),
                );
            }
            return;
          }
        }
      },

      onDragEnd: (point, scale) => {
        const s = session.current;
        session.current = null;
        const current = store.getState();
        if (!s) return;
        if (s.kind === "create") {
          const tiny =
            num(s.element, "width") < 4 / scale &&
            num(s.element, "height") < 4 / scale;
          if (tiny) {
            current.cancelPreview();
            return;
          }
          let element = s.element;
          if (element.type === "arrow" || element.type === "line") {
            // Connect each end to the shape it was drawn from or to.
            const others = current.elements.filter(
              (e) => !isLinear(e) && !isBoundText(e) && e.type !== "frame",
            );
            const startHit = hitTest(others, s.start, TOUCH_SLOP / scale);
            const endHit = hitTest(others, point, TOUCH_SLOP / scale);
            element = {
              ...element,
              startBinding: startHit
                ? { elementId: startHit.id, focus: 0 }
                : null,
              endBinding:
                endHit && endHit !== startHit
                  ? { elementId: endHit.id, focus: 0 }
                  : null,
            };
            if (startHit) element = trimToOutline(element, startHit, "start");
            if (endHit && endHit !== startHit) {
              element = trimToOutline(element, endHit, "end");
            }
          }
          commitDraft({ [idOf(element)]: element });
          current.setTool("select");
          store.getState().select([idOf(element)]);
          return;
        }
        if (s.kind === "pen") {
          commitDraft({ [idOf(s.element)]: s.element });
          return;
        }
        const draft = current.draft;
        if (!draft) return;
        commitDraft(draft);
      },

      onTap: (point, scale) => {
        const current = store.getState();
        const all = current.elements;
        const t = current.tool;
        if (t === "select") {
          const hit = hitTest(all, point, TOUCH_SLOP / scale);
          current.select(hit ? selectionFor(all, hit) : []);
          return;
        }
        if (t === "eraser") {
          const erased = new Set<string>();
          if (eraseAt(point, scale, erased)) {
            commitDraft(
              Object.fromEntries([...erased].map((id) => [id, null])),
            );
          }
          return;
        }
        if (t === "text") {
          setTextEdit({
            title: "Add text",
            initialValue: "",
            confirmLabel: "Add",
            submit: (text) => {
              if (text.trim().length === 0) return;
              const element = fitTextBox(
                createText(
                  point.x,
                  point.y,
                  current.style,
                  maxZ(all) + 1,
                  text,
                ),
                measure,
              );
              commitDraft({ [idOf(element)]: element });
              store.getState().setTool("select");
              store.getState().select([idOf(element)]);
            },
          });
          return;
        }
        if (t === "note") {
          setTextEdit({
            title: "Add a note",
            initialValue: "",
            confirmLabel: "Add",
            submit: (text) => {
              const element = createNote(
                point.x - 110,
                point.y - 90,
                current.style,
                maxZ(all) + 1,
                text,
              );
              commitDraft({ [idOf(element)]: element });
              store.getState().setTool("select");
              store.getState().select([idOf(element)]);
            },
          });
          return;
        }
        if (t === "rectangle" || t === "ellipse" || t === "diamond") {
          const element = {
            ...createShape(
              t,
              point.x - TAP_SHAPE.width / 2,
              point.y - TAP_SHAPE.height / 2,
              current.style,
              maxZ(all) + 1,
            ),
            ...TAP_SHAPE,
          };
          commitDraft({ [idOf(element)]: element });
          current.setTool("select");
          store.getState().select([idOf(element)]);
        }
      },

      onDoubleTap: (point, scale) => {
        const current = store.getState();
        if (current.tool !== "select") return false;
        const hit = hitTest(current.elements, point, TOUCH_SLOP / scale);
        if (!hit) return false;
        if (
          hit.type === "image" ||
          hit.type === "svg" ||
          hit.type === "embed" ||
          hit.type === "frame" ||
          hit.type === "freehand"
        ) {
          return false;
        }
        current.select(selectionFor(current.elements, hit));
        editText(hit);
        return true;
      },
    };
  }, [store, preview, commitDraft, eraseAt, editText, measure]);

  // Commands ---------------------------------------------------------------

  const setTool = useCallback(
    (tool: Tool) => store.getState().setTool(tool),
    [store],
  );
  const undo = useCallback(() => store.getState().undo(), [store]);
  const redo = useCallback(() => store.getState().redo(), [store]);

  const deleteSelection = useCallback(() => {
    const current = store.getState();
    const ids = new Set(current.selection);
    if (ids.size === 0) return;
    for (const label of labelsOf(current.elements, ids)) ids.add(idOf(label));
    commitDraft(Object.fromEntries([...ids].map((id) => [id, null])));
  }, [store, commitDraft]);

  const applyStyle = useCallback(
    (style: Partial<DrawStyle>) => {
      const current = store.getState();
      current.setStyle(style);
      if (current.selection.length === 0) return;
      const ids = new Set(current.selection);
      const targets = current.elements.filter((e) => ids.has(idOf(e)));
      const labels = labelsOf(current.elements, ids);
      const after = new Map<string, CanvasElement>();
      for (const element of targets) {
        let next: CanvasElement = { ...element };
        const isText = element.type === "text" || element.type === "note";
        if (style.strokeColor !== undefined)
          next.strokeColor = style.strokeColor;
        if (style.backgroundColor !== undefined && element.type !== "text") {
          next.backgroundColor = style.backgroundColor;
          if (
            next.fillStyle === "none" &&
            style.backgroundColor !== "transparent"
          ) {
            next.fillStyle = "solid";
          }
        }
        if (style.fillStyle !== undefined && element.type !== "text") {
          next.fillStyle = style.fillStyle;
        }
        if (!isText) {
          if (style.strokeWidth !== undefined)
            next.strokeWidth = style.strokeWidth;
          if (style.strokeStyle !== undefined)
            next.strokeStyle = style.strokeStyle;
          if (style.roughness !== undefined) next.roughness = style.roughness;
        }
        if (isText) {
          if (style.fontSize !== undefined) next.fontSize = style.fontSize;
          if (style.fontFamily !== undefined)
            next.fontFamily = style.fontFamily;
          if (element.type === "text" && !isBoundText(element)) {
            next = fitTextBox(next, measure);
          }
        }
        after.set(idOf(element), next);
      }
      // A shape's label takes its text settings and colour.
      for (const label of labels) {
        const container = after.get(label.containerId as string);
        if (!container) continue;
        const next: CanvasElement = { ...label };
        if (style.fontSize !== undefined) next.fontSize = style.fontSize;
        if (style.fontFamily !== undefined) next.fontFamily = style.fontFamily;
        if (style.strokeColor !== undefined)
          next.strokeColor = style.strokeColor;
        after.set(idOf(label), layoutLabel(container, next, measure));
      }
      commitDraft(Object.fromEntries(after));
    },
    [store, commitDraft, measure],
  );

  const hasUnsaved = useCallback(() => sync.hasPending, [sync]);

  return {
    state,
    visible,
    status,
    input,
    overlay,
    textEdit,
    closeTextEdit,
    setTool,
    undo,
    redo,
    deleteSelection,
    applyStyle,
    hasUnsaved,
  };
}
