
/**
 * Converts a zero-based UTF-16 offset into a one-based line and column.
 * The offset is clamped to the source bounds. Each line feed starts a new
 * line, and columns count UTF-16 code units within that line.
 */
export function lineAndColumn(
  input: string,
  offset: number,
): {
  line: number;
  column: number
} {
  const end = Math.max(0, Math.min(offset, input.length));
  let line = 1;
  let lineStart = 0;
  for (
    let newline = input.indexOf("\n");
    newline !== -1 && newline < end;
    newline = input.indexOf("\n", lineStart)
  ) {
    line++;
    lineStart = newline + 1;
  }
  return {
    line,
    column: end - lineStart + 1
  };
}

/**
 * Returns a quoted excerpt with up to 20 UTF-16 code units on either side
 * of the offset. Carriage returns, line feeds, and tabs are escaped for
 * display in diagnostic messages.
 */
export function sourceSnippet(input: string, offset: number): string {
  const start = Math.max(0, offset - 20);
  const end = Math.min(input.length, offset + 20);
  const text = input
    .slice(start, end)
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t");
  return '"' + text + '"';
}
