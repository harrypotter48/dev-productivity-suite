// 004: RF-13.H1, RF-15.H1 — values of an `.env`-style example file, with the line of each one.
export interface ExampleValue {
  value: string;
  line: number;
}

export function exampleValues(text: string): Map<string, ExampleValue> {
  const result = new Map<string, ExampleValue>();
  text.split(/\r?\n/).forEach((line, index) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (!match) return;
    let value = match[2].trim();
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0];
      let end = 1;
      while (
        end < value.length &&
        !(value[end] === quote && value[end - 1] !== "\\")
      )
        end++;
      value = value.slice(1, end);
    } else {
      // Linear scan (no regex) so a hostile line of spaces cannot cost quadratic time.
      for (let i = 1; i < value.length; i++) {
        if (value[i] === "#" && /\s/.test(value[i - 1])) {
          value = value.slice(0, i);
          break;
        }
      }
      value = value.trim();
    }
    result.set(match[1], { value, line: index + 1 });
  });
  return result;
}
