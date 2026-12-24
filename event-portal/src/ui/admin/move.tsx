"use client";

import { Glyph } from "../glyphs";

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function MoveButtons({ name, index, count, onMove }: { name: string; index: number; count: number; onMove: (to: number) => void }) {
  return (
    <span className="move">
      <button type="button" className="icon-btn" aria-label={`${name}を上へ`} disabled={index === 0} onClick={() => onMove(index - 1)}><Glyph name="up" /></button>
      <button type="button" className="icon-btn" aria-label={`${name}を下へ`} disabled={index === count - 1} onClick={() => onMove(index + 1)}><Glyph name="down" /></button>
    </span>
  );
}
