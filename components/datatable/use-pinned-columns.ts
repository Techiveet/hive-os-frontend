import * as React from "react";

type Pin = { side: "left" | "right"; offset: number; edge: boolean };

// The browser can expand a column beyond its declared width for translations,
// action buttons, or a different tenant font. Measure the actual header grid.
export function usePinnedColumns(
  container: React.RefObject<HTMLDivElement | null>,
  headerKey: string,
) {
  const [pins, setPins] = React.useState<Map<string, Pin>>(new Map());
  const [edges, setEdges] = React.useState({ left: false, right: false });

  const updateEdges = React.useCallback((viewport: HTMLDivElement) => {
    const left = viewport.scrollLeft > 1;
    const right = viewport.scrollWidth - viewport.clientWidth - viewport.scrollLeft > 1;
    viewport.toggleAttribute("data-scroll-left", left);
    viewport.toggleAttribute("data-scroll-right", right);
    setEdges((prev) => prev.left === left && prev.right === right ? prev : { left, right });
  }, []);

  React.useLayoutEffect(() => {
    const viewport = container.current;
    const table = viewport?.querySelector(":scope > table");
    const head = table?.querySelector<HTMLTableSectionElement>(":scope > thead");
    if (!viewport || !table || !head) return;

    const cells = Array.from(head.querySelectorAll<HTMLElement>("th[data-pin-side]"));
    // Opening animations can scale getBoundingClientRect() without a resize.
    // Sticky offsets must use the untransformed border box, including fractions.
    const widths = new Map<Element, number>();
    const measure = (entries: ResizeObserverEntry[] = []) => {
      for (const entry of entries) {
        const box = entry.borderBoxSize?.[0];
        if (box) widths.set(entry.target, box.inlineSize);
      }
      const next = new Map<string, Pin>();
      const width = viewport.clientWidth;
      // Keep room for the next column, even on a phone or in a split panel.
      let budget = Math.max(0, Math.min(width * 0.55, width - Math.min(300, width * 0.8)));
      const offsets = { left: 0, right: 0 };
      for (const side of ["left", "right"] as const) {
        const group = cells.filter((cell) => cell.dataset.pinSide === side);
        if (side === "right") group.reverse();
        let last: Pin | undefined;
        for (const cell of group) {
          const size = widths.get(cell) ?? cell.offsetWidth;
          if (size > budget || !size) break;
          last = { side, offset: offsets[side], edge: false };
          next.set(cell.dataset.columnId!, last);
          offsets[side] += size;
          budget -= size;
        }
        if (last) last.edge = true;
      }

      viewport.style.scrollPaddingLeft = offsets.left + "px";
      viewport.style.scrollPaddingRight = offsets.right + "px";
      viewport.style.scrollPaddingTop = head.offsetHeight + "px";
      updateEdges(viewport);
      setPins((prev) => {
        if (prev.size !== next.size) return next;
        for (const [id, pin] of next) {
          const old = prev.get(id);
          if (old?.offset !== pin.offset || old.side !== pin.side || old.edge !== pin.edge) return next;
        }
        return prev;
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [viewport, table, head, ...cells]) {
      observer.observe(element, { box: "border-box" });
    }
    return () => observer.disconnect();
  }, [container, headerKey, updateEdges]);

  function scrollColumns(direction: -1 | 1) {
    const viewport = container.current;
    if (!viewport) return;
    const freeWidth = viewport.clientWidth
      - parseFloat(viewport.style.scrollPaddingLeft)
      - parseFloat(viewport.style.scrollPaddingRight);
    viewport.scrollBy({
      left: direction * Math.round(freeWidth * 0.85),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return {
    pins,
    edges,
    scrollColumns,
    onScroll: (event: React.UIEvent<HTMLDivElement>) => updateEdges(event.currentTarget),
  };
}
