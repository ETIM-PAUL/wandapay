import createQr from 'qrcode-generator';

/** The dark and light squares of a QR code for `value`, row by row. */
export function qrMatrix(value: string): boolean[][] {
  // Type 0 picks the smallest code that fits; "M" survives a scuffed screen or sticker.
  const code = createQr(0, 'M');
  code.addData(value);
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => code.isDark(row, col)),
  );
}

/** One SVG path drawing every dark square, on a grid where each square is 1 wide. */
export function qrPath(matrix: boolean[][]): string {
  const parts: string[] = [];
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) parts.push(`M${x} ${y}h1v1h-1z`);
    }),
  );
  return parts.join('');
}
