import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "video");

export interface Mix { design: string; music: string }
export const DEFAULT_MIX: Mix = { design: "pink", music: "punk-10" };

const load = (file: string) => import(pathToFileURL(join(VIDEO_DIR, "shared", file)).href);

export async function mixes() {
  const { DESIGNS, printed } = await load("designs.js");
  const { SONGS, isSong, songName, randomSong, compose } = await load("music/index.js");
  const { toWav } = await load("music/sound.js");
  return {
    designs: Object.entries<any>(DESIGNS).map(([id, design]) => ({ id, name: design.name as string, film: Boolean(design.film), ...(printed(design) as { paper: string; blue: string }) })),
    songs: (SONGS as string[]).map((id) => ({ id, name: songName(id) as string })),
    songName: songName as (id: string) => string,
    /** The films take longer to draw than the printed designs. */
    isFilm: (design: string) => Boolean(DESIGNS[design]?.film),
    wav: (music: string, schedule: unknown): Buffer => toWav(compose(music, schedule)),
    /** Checks both names and turns "random" into a song that can be asked for again. */
    pick({ design, music }: Mix): Mix {
      if (typeof design !== "string" || typeof music !== "string") throw new Error("A mix needs the name of a design and a song.");
      if (!Object.hasOwn(DESIGNS, design)) throw new Error(`"${design}" is not a design. Choose ${Object.keys(DESIGNS).join(", ")}.`);
      if (music === "random") return { design, music: randomSong() };
      if (!isSong(music)) throw new Error(`"${music}" is not a song. Choose original, random, or a style and number such as punk-10, 8bit-8, techno-7, pop-2 or march-1.`);
      return { design, music };
    },
  };
}
