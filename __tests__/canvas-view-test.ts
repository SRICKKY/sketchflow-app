import { fitSvg } from "@/canvas/svg";
import { fitView, MAX_ZOOM, MIN_ZOOM } from "@/canvas/view";

describe("fitView", () => {
  it("centres the board with padding", () => {
    const view = fitView({ x: 0, y: 0, width: 336, height: 100 }, 400, 800);
    expect(view.scale).toBeCloseTo(1, 6);
    expect(view.x).toBeCloseTo(32, 6);
    expect(view.y).toBeCloseTo(350, 6);
  });

  it("does not blow up small boards", () => {
    expect(fitView({ x: 0, y: 0, width: 10, height: 10 }, 400, 800).scale).toBe(
      2,
    );
  });

  it("handles an empty board and an unmeasured screen", () => {
    expect(fitView(null, 400, 800)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(fitView({ x: 0, y: 0, width: 10, height: 10 }, 0, 0)).toEqual({
      scale: 1,
      x: 0,
      y: 0,
    });
  });

  it("zooms within sensible limits", () => {
    expect(MIN_ZOOM).toBeLessThan(1);
    expect(MAX_ZOOM).toBeGreaterThan(1);
  });
});

describe("fitSvg", () => {
  it("drops the root size so the icon fills its box", () => {
    expect(
      fitSvg('<svg width="24" height="24" viewBox="0 0 24 24"><path/></svg>'),
    ).toBe('<svg viewBox="0 0 24 24"><path/></svg>');
  });

  it("adds a viewBox from the size when there is none", () => {
    expect(
      fitSvg('<svg width="48px" height="32"><rect width="5"/></svg>'),
    ).toBe('<svg viewBox="0 0 48 32"><rect width="5"/></svg>');
  });

  it("leaves other markup alone", () => {
    expect(fitSvg("not svg")).toBe("not svg");
  });
});
