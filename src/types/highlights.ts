export type HighlightKind = "search" | "answer" | "user";

export type NormalizedRect = {
  // values are 0..1 relative to the page container (scale independent)
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PageHighlight = {
  page: number;            // 1-based
  kind: HighlightKind;
  color?: string;          // tailwind color token or hex (optional)
  rects: NormalizedRect[]; // one or more boxes for a phrase/selection
  text?: string;           // optional note/debug
};