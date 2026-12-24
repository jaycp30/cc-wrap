/// <reference lib="dom" />
import type { Mix } from "./mixes.ts";

export interface Picker {
  designs: { id: string; name: string; film: boolean; paper: string; blue: string }[];
  songs: { id: string; name: string; hasClip: boolean }[];
  mix: Mix;
}

const style = `
    /* Without the video packages these fonts are missing, and the page uses the ones after them. */
    @font-face { font-family: "Bowlby One"; src: url("/heading.ttf"); }
    @font-face { font-family: "Courier Prime"; font-weight: 700; src: url("/text.ttf"); }
    :root { --paper: #f9d5df; --blue: #1e2ca1; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body { margin: 0 auto; max-width: 1120px; padding: 40px 24px; background: var(--paper); color: var(--blue); font: 700 18px/1.5 "Courier Prime", monospace; }
    h1, h2, legend { font-family: "Bowlby One", sans-serif; font-weight: 400; letter-spacing: -0.02em; }
    h1 { margin: 0 0 4px; font-size: clamp(32px, 6vw, 56px); line-height: 1.1; }
    h2 { margin: 0 0 16px; font-size: 32px; line-height: 1.2; }
    p { margin: 0; }
    main { display: grid; gap: 56px; margin: 40px 0; }
    #results { display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; }
    figure { flex: 1 1 280px; max-width: 420px; margin: 0; }
    video, figure img { display: block; width: 100%; height: auto; background: var(--blue); }
    figure a, .make { display: inline-block; margin-top: 16px; padding: 12px 20px; border: 0; background: var(--blue); color: var(--paper); font: inherit; text-decoration: none; cursor: pointer; }
    figure a:hover, .make:hover:enabled { text-decoration: underline; }
    a:focus-visible, button:focus-visible, input:focus-visible + label { outline: 3px solid var(--blue); outline-offset: 3px; }`;

const pickerStyle = `
    fieldset { margin: 0 0 32px; padding: 0; border: 0; }
    legend { margin-bottom: 12px; padding: 0; font-size: 22px; line-height: 1.2; }
    .options { position: relative; display: grid; gap: 12px; }
    .designs { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .songs { grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); }
    .option { position: relative; display: flex; }
    input { position: absolute; opacity: 0; }
    label { flex: 1; border: 3px solid var(--blue); cursor: pointer; }
    .designs img { display: block; width: 100%; aspect-ratio: 1; }
    .designs span { display: block; padding: 8px 12px; border-top: 3px solid var(--blue); }
    .songs label { display: flex; align-items: center; min-height: 56px; padding: 8px 12px; }
    input:checked + label { background: var(--blue); color: var(--paper); }
    .play { min-width: 84px; border: 3px solid var(--blue); border-left: 0; background: transparent; color: var(--blue); font: inherit; cursor: pointer; }
    .play:hover, .play[aria-pressed="true"] { background: var(--blue); color: var(--paper); }
    .make { margin: 0; padding: 16px 28px; font: 400 22px/1.2 "Bowlby One", sans-serif; }
    .make:disabled { background: transparent; color: var(--blue); box-shadow: inset 0 0 0 3px var(--blue); cursor: default; }
    #status { min-height: 27px; margin-top: 12px; }`;

// Runs in the browser. It gets everything it needs as arguments.
const script = (picker: Picker) => {
  const $ = <T = any>(selector: string) => document.querySelector(selector) as T;
  const form = $("form"), button = $(".make"), status = $("#status"), video = $("video"), clip = new Audio();
  const made = new Set<string>();
  let now: any = { state: "choosing" }, waiting = 0, first = true;

  const chosen = () => ({ design: form.elements.design.value, music: form.elements.music.value });
  const quiet = () => { clip.pause(); for (const play of document.querySelectorAll<any>(".play")) { play.ariaPressed = "false"; play.textContent = "Play"; } };

  function draw() {
    const { design, music } = chosen(), look = picker.designs.find((d) => d.id === design)!;
    document.documentElement.style.setProperty("--paper", look.paper);
    document.documentElement.style.setProperty("--blue", look.blue);
    const same = now.state === "ready" && now.design === design && now.music === music;
    button.disabled = now.state === "making" || same;
    button.textContent = now.state === "making" ? "Making your video..." : same ? "This is your video" : now.state === "ready" ? "Make this mix" : "Make my video";
  }

  function show(next: any) {
    const fresh = next.state !== now.state || next.design !== now.design || next.music !== now.music;
    now = next;
    if (first && now.design) {
      form.elements.design.value = now.design;
      const song = document.getElementById(`music-${now.music}`) as any;
      (song ?? form.elements["music-random"]).checked = true;
    }
    first = false;
    if (now.state === "making") {
      status.textContent = made.has(now.design) ? `Changing the music to ${now.name}. This takes a few seconds.` : `Your music is ${now.name}. This takes ${picker.designs.find((d) => d.id === now.design)?.film ? "4 to 8 minutes, because every frame is a detailed picture" : "a few minutes"}. Keep Terminal open.`;
    } else if (now.state === "failed") {
      status.textContent = "The video could not be made. Terminal says why. You can try again.";
    } else if (now.state === "ready") {
      made.add(now.design);
      status.textContent = `Your video is ready, with ${now.name}.`;
      if (fresh) {
        $("#video").hidden = false;
        video.src = `/video.mp4?${Date.now()}`;
        $("#pick").textContent = "Try another mix";
        $("main").prepend($("#results"));
        $("#results").scrollIntoView();
      }
    }
    draw();
    clearTimeout(waiting);
    if (now.state === "making") waiting = window.setTimeout(ask, 1500);
  }

  async function ask() {
    try {
      show(await (await fetch("/status")).json());
    } catch {
      status.textContent = "This page lost its connection. If you closed the app in Terminal, run it again.";
    }
  }

  form.addEventListener("change", draw);
  form.addEventListener("submit", async (event: Event) => {
    event.preventDefault();
    quiet();
    button.disabled = true;
    try {
      const answer = await fetch("/make", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(chosen()) });
      if (!answer.ok) throw new Error();
    } catch {
      status.textContent = "That didn't reach the app. Check that it is still running in Terminal.";
      button.disabled = false;
      return;
    }
    ask();
  });
  form.addEventListener("click", ({ target }: any) => {
    if (!target.matches(".play")) return;
    const playing = target.ariaPressed === "true";
    quiet();
    if (playing) return;
    video.pause();
    clip.src = `/previews/${target.value}.m4a`;
    clip.play().catch(quiet);
    target.ariaPressed = "true";
    target.textContent = "Stop";
  });
  clip.addEventListener("ended", quiet);
  video.addEventListener("play", quiet);
  draw();
  ask();
};

const option = (group: string, id: string, chosen: string, label: string, extra = "") => `
          <div class="option">
            <input type="radio" name="${group}" id="${group}-${id}" value="${id}"${id === chosen ? " checked" : ""}>
            <label for="${group}-${id}">${label}</label>${extra}
          </div>`;

function form({ designs, songs, mix }: Picker): string {
  return `<form>
      <h2 id="pick">Make your video</h2>
      <fieldset>
        <legend>Pick a design</legend>
        <div class="options designs">${designs.map(({ id, name }) => option("design", id, mix.design, `<img src="/stills/${id}.jpg" alt=""><span>${name}</span>`)).join("")}
        </div>
      </fieldset>
      <fieldset>
        <legend>Pick your music</legend>
        <div class="options songs">${songs.map(({ id, name, hasClip }) => option("music", id, mix.music, name, hasClip ? `
            <button class="play" type="button" value="${id}" aria-pressed="false" aria-label="Play ${name}">Play</button>` : "")).join("")}${option("music", "random", mix.music, "Surprise me with a new song")}
        </div>
      </fieldset>
      <button class="make">Make my video</button>
      <p id="status" role="status"></p>
    </form>`;
}

export const page = (hasVideo: boolean, picker?: Picker) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your year in Claude Code</title>
  <style>${style}${picker ? pickerStyle : ""}
  </style>
</head>
<body>
  <h1>Your year in Claude Code</h1>
  <p>Only this computer can open this page.</p>
  <main>
    ${picker ? form(picker) : ""}
    <div id="results">
      ${hasVideo || picker ? `<figure id="video"${picker ? " hidden" : ""}>
        <video${picker ? "" : ' src="/video.mp4"'} controls playsinline preload="metadata" width="1080" height="1920" aria-label="Your 60-second video"></video>
        <a href="/video.mp4" download="my-year-in-claude-code.mp4">Save the video</a>
      </figure>` : ""}
      <figure>
        <img src="/card.png" alt="Your share card, with your totals for the year">
        <a href="/card.png" download="my-year-in-claude-code.png">Save the card</a>
      </figure>
    </div>
  </main>
  <p>When you're done, press Ctrl+C in Terminal to close this page. Your files stay where they are.</p>${picker ? `
  <script>(${script})(${JSON.stringify(picker).replaceAll("<", "\\u003c")})</script>` : ""}
</body>
</html>`;
