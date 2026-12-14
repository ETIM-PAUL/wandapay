/** Fits closing prices into an SVG polyline, oldest on the left, highest at the top. */
export function chartPoints(
  closes: number[],
  width: number,
  height: number,
  inset = 2,
): string | null {
  if (closes.length < 2 || width <= 0) return null;
  const low = Math.min(...closes);
  const span = Math.max(...closes) - low;
  const step = width / (closes.length - 1);
  return closes
    .map((close, index) => {
      // A price that never moved draws as a line through the middle.
      const share = span === 0 ? 0.5 : (close - low) / span;
      const y = inset + (1 - share) * (height - 2 * inset);
      return `${(index * step).toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
