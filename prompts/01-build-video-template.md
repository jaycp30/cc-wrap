# Prompt 1: build the video template

Used once, by the developer, in Claude Code. The result is a fixed template that every user's
stats are poured into. Users never run this prompt.

The approved storyboard in `video/STORYBOARD.md` replaces the scene table, length and safe areas below.

---

/hyperframes

Build a 60-second vertical video template called "cc-wrap", an unofficial year in review for
Claude Code. Use the general-video workflow, with hyperframes-animation for motion and dataviz for
the chart scenes. Show me the storyboard before you write any composition code.

## Story

Tell one person's year as a journey, starting from the month they began. The feeling is a friend
showing you your own highlights: warm, a little cheeky, proud of the work. Every scene shows one
idea with one big number or one picture. It must make sense with the sound off.

## Scenes (60 seconds, 30 fps, 1080x1920)

| # | Time | Scene | What we see |
|---|---|---|---|
| 1 | 0-4 | The start | "You started in {{start_month}}." A single cursor blinks, then the year opens up. |
| 2 | 4-10 | The journey | The months pass one by one, each growing with its active days. |
| 3 | 10-16 | Tokens | The Three.js scene. Particles gather into the output-token total. |
| 4 | 16-25 | Your models | A month-by-month relay. The most-used Claude model leads each month and hands over when it changes. A smaller "guest appearances" row shows models used in other tools. |
| 5 | 25-30 | Biggest day | The calendar zooms into the busiest date. |
| 6 | 30-36 | Your rhythm | A 24-hour dial shows when they work most. |
| 7 | 36-42 | Your tools | The top five tools race into order. |
| 8 | 42-48 | What you shipped | Commits and pull requests stack up. |
| 9 | 48-55 | Your coding personality | The archetype is revealed. |
| 10 | 55-60 | Share card | A clean summary that also works as a still image. |

## Data

- Read every value from HyperFrames variables. Never write a real statistic into the template.
- Declare defaults using the made-up profile in `fixtures/demo.json`.
- The root duration is fixed at 60 seconds. When a scene has no data, show its fallback design
  instead of removing it or showing zero.
- In the models scene, compare models by days used. It is the one measure every source supports;
  messages, threads and API calls are not comparable. If only Claude Code data exists, give the
  relay the full scene and leave out the guest row.
- Test with three profiles: very light use, typical use, and extreme use (huge numbers and long
  names). Text must fit in all three.

## Look

- Propose two distinct art directions with a still frame of each, and let me choose.
- Large type, strong contrast, and key content kept clear of the top and bottom 12% of the frame,
  where social apps place their buttons.
- Do not use the Claude or Anthropic logos, or copy Spotify's or Apple's designs.
- Small print on the last scene: "Unofficial. Not affiliated with Anthropic."

## Technical rules

- Everything must render with no network access. Bundle GSAP, Three.js, fonts and audio locally.
- All motion must be seekable and give the same result every time. No wall-clock time, no unseeded
  randomness, no infinite loops.
- Use Three.js in scene 3 only, driven by the `hf-seek` event. Also build a CSS 3D version of that
  scene, so we can swap it in if the container renders the Three.js one too slowly.
- Treat all text values as untrusted: insert them as text, never as HTML.

## Done means

- `hyperframes check` passes in strict mode.
- Snapshots of all ten scenes look right for all three test profiles.
- A draft render is 1080x1920, 30 fps and 60 seconds long, confirmed with ffprobe.
