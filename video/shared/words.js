// Fits a headline: one line if it fits at 72% of the size or more, otherwise two lines of even length.
window.fitLines = (text, size, width, most, textWidth) => {
  const words = text.split(" "), wide = (row) => textWidth(row, 1);
  const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  // A break after a sentence may be a little less even.
  const uneven = (rows) => Math.max(...rows.map(wide)) * (/[.!?]$/.test(rows[0]) ? 0.8 : 1);
  halves.sort((a, b) => uneven(a) - uneven(b));
  const fits = (rows) => Math.min(size, width / Math.max(...rows.map(wide)));
  const rows = most > 1 && halves.length && fits([text]) < size * 0.72 ? halves[0] : [text];
  return { rows, fitted: Math.floor(fits(rows)) };
};
