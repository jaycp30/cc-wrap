// Where the month dots sit. The journey scene lands them and the tokens scene blows them apart,
// so both must use the same places.
(() => {
  const CENTER_X = 450, CAPTION_BOTTOM = 478, LABEL_RADIUS = 44;

  window.monthDots = (months) => {
    const n = months.length;
    const columns = n === 1 ? 1 : n <= 4 ? 2 : 3;
    const rows = Math.ceil(n / columns);
    // Labels must stay above y 1248, so four rows sit closer together than three.
    const pitch = Math.min(300, 660 / columns, 740 / rows);
    const most = Math.max(...months.map((m) => m.days));
    const biggest = pitch * 0.555;
    // The first row starts just below the caption, however many rows there are.
    const center = { x: CENTER_X, y: CAPTION_BOTTOM + biggest + ((rows - 1) / 2) * pitch };
    const spots = months.map((m, i) => ({
      x: center.x + ((i % columns) - (columns - 1) / 2) * pitch,
      y: center.y + (Math.floor(i / columns) - (rows - 1) / 2) * pitch,
      // Area, not width, follows the number of days. Small months stay big enough for a label.
      r: Math.max(LABEL_RADIUS, Math.sqrt(m.days / most) * biggest),
    }));
    return { spots, center };
  };
})();
