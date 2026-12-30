import { createStore } from "zustand/vanilla";

import type { CanvasElement } from "@/canvas/scene";

import { DEFAULT_STYLE, type DrawStyle } from "./elements";

export type Tool =
  | "select"
  | "hand"
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "arrow"
  | "line"
  | "pen"
  | "text"
  | "note"
  | "eraser";

/** What an edit did: each element before and after it (null = not there). */
export interface Change {
  before: Record<string, CanvasElement | null>;
  after: Record<string, CanvasElement | null>;
}

const MAX_HISTORY = 100;

export interface EditorState {
  elements: CanvasElement[];
  selection: string[];
  tool: Tool;
  style: DrawStyle;
  undoStack: Change[];
  redoStack: Change[];
  /** Elements as a gesture in progress shows them, before it is committed. */
  draft: Record<string, CanvasElement | null> | null;

  setTool: (tool: Tool) => void;
  setStyle: (style: Partial<DrawStyle>) => void;
  select: (ids: string[]) => void;
  preview: (draft: Record<string, CanvasElement | null>) => void;
  cancelPreview: () => void;
  /** Applies an edit, records it for undo and hands it to `onEdit`. */
  commit: (change: Change) => void;
  undo: () => void;
  redo: () => void;
  /** Replaces the elements with the server's (after a conflict), keeping history. */
  replaceElements: (elements: CanvasElement[]) => void;
}

/** `elements` with `after` applied: null removes, an element replaces or adds. */
export function applyAfter(
  elements: CanvasElement[],
  after: Record<string, CanvasElement | null>,
): CanvasElement[] {
  const remaining = new Map(Object.entries(after));
  const out: CanvasElement[] = [];
  for (const element of elements) {
    const id = element.id as string;
    if (!remaining.has(id)) {
      out.push(element);
      continue;
    }
    const next = remaining.get(id);
    remaining.delete(id);
    if (next) out.push(next);
  }
  for (const next of remaining.values()) {
    if (next) out.push(next);
  }
  return out;
}

/** Leaves out entries that change nothing, so an empty change is skipped. */
function isEmpty(change: Change): boolean {
  return Object.keys(change.after).every(
    (id) => change.before[id] === change.after[id],
  );
}

export function createEditorStore(
  elements: CanvasElement[],
  onEdit: (after: Record<string, CanvasElement | null>) => void,
) {
  return createStore<EditorState>()((set, get) => {
    const apply = (after: Record<string, CanvasElement | null>) => {
      const next = applyAfter(get().elements, after);
      const present = new Set(next.map((e) => e.id as string));
      set({
        elements: next,
        draft: null,
        selection: get().selection.filter((id) => present.has(id)),
      });
      onEdit(after);
    };
    return {
      elements,
      selection: [],
      tool: "select",
      style: DEFAULT_STYLE,
      undoStack: [],
      redoStack: [],
      draft: null,

      setTool: (tool) =>
        set({ tool, selection: tool === "select" ? get().selection : [] }),
      setStyle: (style) => set({ style: { ...get().style, ...style } }),
      select: (selection) => set({ selection }),
      preview: (draft) => set({ draft }),
      cancelPreview: () => set({ draft: null }),
      commit: (change) => {
        if (isEmpty(change)) {
          set({ draft: null });
          return;
        }
        set({
          undoStack: [...get().undoStack, change].slice(-MAX_HISTORY),
          redoStack: [],
        });
        apply(change.after);
      },
      undo: () => {
        const stack = get().undoStack;
        const change = stack[stack.length - 1];
        if (!change) return;
        set({
          undoStack: stack.slice(0, -1),
          redoStack: [...get().redoStack, change],
        });
        apply(change.before);
      },
      redo: () => {
        const stack = get().redoStack;
        const change = stack[stack.length - 1];
        if (!change) return;
        set({
          redoStack: stack.slice(0, -1),
          undoStack: [...get().undoStack, change],
        });
        apply(change.after);
      },
      replaceElements: (next) => {
        const present = new Set(next.map((e) => e.id as string));
        set({
          elements: next,
          draft: null,
          selection: get().selection.filter((id) => present.has(id)),
        });
      },
    };
  });
}

export type EditorStore = ReturnType<typeof createEditorStore>;

/** The elements as drawn right now: committed ones with the draft on top. */
export function visibleElements(state: EditorState): CanvasElement[] {
  return state.draft ? applyAfter(state.elements, state.draft) : state.elements;
}
