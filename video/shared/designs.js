// Two inks on paper. "both" is where the inks overlap. A design with a "film" has its own folder and scenes,
// and uses these colours only on the page.
export const DESIGNS = {
  pink: { name: "Pink and blue", paper: "#f9d5df", dark: "#1F35B8", bright: "#FF5A3C", both: "#1a1440", dots: "round" },
  arcade: { name: "Arcade", paper: "#def2fb", dark: "#4a1fa8", bright: "#ff5fa8", both: "#200a4a", dots: "square" },
  flyer: { name: "Punk flyer", paper: "#f4efe4", dark: "#1a1a1a", bright: "#ff3b2a", both: "#140605", dots: "lines" },
  mint: { name: "Mint", paper: "#dff6ea", dark: "#0e5a52", bright: "#ff7a4a", both: "#0a2b26", dots: "round" },
  sunny: { name: "Sunny", paper: "#ffe28a", dark: "#5a1f7a", bright: "#ff5a4a", both: "#33102b", dots: "round" },
  cinematic: { name: "Cinematic 3D", paper: "#ffe6cc", dark: "#16244d", bright: "#ff7a45", both: "#060a18", film: "cinema" },
  anime: { name: "Anime", paper: "#ffeccf", dark: "#22527c", bright: "#e0704a", both: "#2a1b2d", film: "anime" },
  chronicle: { name: "Chronicle", paper: "#f4ecd8", dark: "#34506a", bright: "#d9805a", both: "#24160e", film: "chronicle" },
};

const parts = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const print = (ink, paper) => `#${parts(ink).map((v, i) => Math.round((v * parts(paper)[i]) / 255).toString(16).padStart(2, "0")).join("")}`;

// Canvas inks blend with the paper. HTML can't, so these are the blended colours.
export const printed = ({ paper, dark, bright, both }) => ({ paper, blue: print(dark, paper), red: print(bright, paper), overlap: both });
