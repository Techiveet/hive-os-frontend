"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { Move, RotateCw, Scaling } from "lucide-react";
import { cn } from "@/lib/utils";

export type ArtworkPosition = { x: number; y: number };

export type LetterArtworkSettings = {
  include_seal: boolean;
  seal_anchor?: "signer" | null;
  seal_image: string | null;
  seal_size_mm: number | null;
  seal_position_x: number | null;
  seal_position_y: number | null;
  seal_rotation_deg: number | null;
  watermark_image?: string | null;
  watermark_opacity?: number | null;
  watermark_size?: number | null;
  watermark_position_x?: number | null;
  watermark_position_y?: number | null;
  watermark_rotation_deg?: number | null;
  watermark_text?: string | null;
};

export function artworkStyle(position: ArtworkPosition, size: number) {
  return { left: `${position.x}%`, top: `${position.y}%`, width: `${size}%` };
}

type Props = {
  name: string;
  position: ArtworkPosition;
  size: number;
  rotation: number;
  onMove: (position: ArtworkPosition) => void;
  onResize: (size: number) => void;
  onRotate: (rotation: number) => void;
  onMoveEnd?: (bounds: DOMRect) => void;
  children?: ReactNode;
};

const handles = [
  { action: "move", Icon: Move },
  { action: "resize", Icon: Scaling },
  { action: "rotate", Icon: RotateCw },
] as const;

export function LetterArtwork({ name, position, size, rotation, onMove, onResize, onRotate, onMoveEnd, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    action: typeof handles[number]["action"];
    start: ArtworkPosition;
    center: ArtworkPosition;
    position: ArtworkPosition;
    size: number;
    rotation: number;
  } | null>(null);

  const start = (event: PointerEvent<HTMLElement>, action: typeof handles[number]["action"]) => {
    const page = box.current?.parentElement?.getBoundingClientRect();
    const bounds = box.current?.getBoundingClientRect();
    if (!page?.width || !page.height || !bounds || !event.isPrimary || event.button !== 0) return;

    gesture.current = {
      id: event.pointerId,
      action,
      start: { x: event.clientX - page.left, y: event.clientY - page.top },
      center: { x: bounds.left + bounds.width / 2 - page.left, y: bounds.top + bounds.height / 2 - page.top },
      position,
      size,
      rotation,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const drag = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    const page = box.current?.parentElement?.getBoundingClientRect();
    if (!current || current.id !== event.pointerId || !page?.width || !page.height) return;

    const x = event.clientX - page.left;
    const y = event.clientY - page.top;
    if (current.action === "move") {
      onMove({
        x: current.position.x + (x - current.start.x) / page.width * 100,
        y: current.position.y + (y - current.start.y) / page.height * 100,
      });
    } else if (current.action === "resize") {
      onResize(current.size + (x - current.start.x) / page.width * 100);
    } else {
      const previous = Math.atan2(current.start.y - current.center.y, current.start.x - current.center.x);
      const next = Math.atan2(y - current.center.y, x - current.center.x);
      const degrees = current.rotation + (next - previous) * 180 / Math.PI;
      onRotate(event.shiftKey ? Math.round(degrees / 15) * 15 : degrees);
    }
  };

  const finishMove = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    const bounds = box.current?.getBoundingClientRect();
    if (bounds && current?.id === event.pointerId && current.action === "move"
      && (position.x !== current.position.x || position.y !== current.position.y)) {
      onMoveEnd?.(bounds);
    }
  };

  return (
    <div
      ref={box}
      data-letter-artwork={name}
      className="group pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 focus-within:z-10"
      style={artworkStyle(position, size)}
    >
      {children && (
        <div
          className="pointer-events-auto absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
          title={`Drag to move the ${name}`}
          onPointerDown={(event) => start(event, "move")}
          onPointerMove={drag}
          onPointerUp={finishMove}
          onLostPointerCapture={() => { gesture.current = null; }}
        >
          {children}
        </div>
      )}
      <div className={cn(
        "pointer-events-auto absolute z-10 flex gap-1",
        name === "watermark" ? "top-1/2 -translate-y-1/2" : position.y < 25 ? "top-full" : "bottom-full",
        position.x < 25 ? "left-0" : position.x > 75 ? "right-0" : "left-1/2 -translate-x-1/2",
      )}>
        {handles.map(({ action, Icon }) => (
          <button
            key={action}
            type="button"
            aria-label={`${action[0].toUpperCase()}${action.slice(1)} ${name}`}
            title={`Drag to ${action} the ${name}, or use the arrow keys`}
            className={cn(
              "flex size-11 touch-none select-none items-center justify-center rounded-lg border-2 border-white bg-cyan-900 text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-900",
              action === "resize" ? "cursor-ew-resize" : "cursor-grab active:cursor-grabbing",
            )}
            onPointerDown={(event) => start(event, action)}
            onPointerMove={drag}
            onPointerUp={finishMove}
            onLostPointerCapture={() => { gesture.current = null; }}
            onKeyDown={(event) => {
              const x = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
              const y = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
              if (!x && !y) return;

              const step = event.shiftKey ? 5 : 1;
              event.preventDefault();
              if (action === "move") onMove({ x: position.x + x * step, y: position.y + y * step });
              if (action === "resize") onResize(size + (x - y) * step);
              if (action === "rotate") onRotate(rotation + (x - y) * step);
            }}
          >
            <Icon aria-hidden="true" className="size-5" />
          </button>
        ))}
      </div>
    </div>
  );
}
