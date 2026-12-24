import * as chip from "./chip.js";
import * as march from "./march.js";
import * as original from "./original.js";
import * as pop from "./pop.js";
import * as punk from "./punk.js";
import * as techno from "./techno.js";

const STYLES = {
  punk: { name: "Pop-punk", compose: punk.compose }, "8bit": { name: "8-bit", compose: chip.compose }, techno: { name: "Tokyo techno", compose: techno.compose }, pop: { name: "Anime pop", compose: pop.compose }, march: { name: "Fantasy march", compose: march.compose },
};

export const SONGS = ["punk-10", "punk-8", "punk-4", "8bit-8", "8bit-1", "8bit-4", "techno-7", "techno-4", "techno-9", "pop-2", "pop-3", "march-1", "march-3", "original"];

function parse(id) {
  const [, style, song] = /^(punk|8bit|techno|pop|march)-([1-9]\d{0,3})$/.exec(id) ?? [];
  return style && { ...STYLES[style], song: Number(song) };
}

export const isSong = (id) => id === "original" || Boolean(parse(id));

export function songName(id) {
  if (id === "original") return "The original";
  const { name, song } = parse(id);
  return `${name}, song ${song}`;
}

export function randomSong() {
  const styles = Object.keys(STYLES);
  return `${styles[Math.floor(Math.random() * styles.length)]}-${1 + Math.floor(Math.random() * 9999)}`;
}

export function compose(id, schedule) {
  if (id === "original") return original.compose(schedule);
  const { compose, song } = parse(id);
  return compose(schedule, song);
}
