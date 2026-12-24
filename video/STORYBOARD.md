---
format: 1080x1920
duration: 60s
message: "Look how much you and Claude made together this year"
arc: Start → Growth → Scale → Who helped → Peak → Habits → Output → Identity → Share
audience: one Claude Code user, then the friends they send it to
mode: collaborative
style: two-ink-zine
sound: written in code by shared/music, with a beat on every cut; the story must still work on mute
---

The thread is a command prompt, `> _`. It blinks in frame 1 and becomes the winking face in frame 12.
A red ink dot carries the eye between scenes: it starts as the full stop in "April." and ends as the face.

Every number below comes from `fixtures/demo.json`. In the template they are variables.

## Frame 1 — The start

- scene: "It started in April." above a blinking prompt
- duration: 3s
- transition_in: cut
- status: animated
- src: zine/01-start.html

The prompt blinks twice, the headline stamps on, then the red full stop grows to fill the frame.
If the year began in January, the line is "This was your 2026."

## Frame 2 — The journey

- scene: One ink dot per month, sized by active days
- duration: 4s
- transition_in: the red full stop splits into months
- status: animated
- src: zine/02-journey.html

Dots land in order. The biggest month lands last and hardest. Fits 1 to 12 months.

## Frame 3 — Tokens

- scene: Loose dots gather into 23.3 million
- duration: 5s
- transition_in: the month dots scatter
- status: animated
- src: zine/03-tokens.html

The Three.js scene. If there are no token counts, the dots spell the number of active days.

## Frame 4 — Claude models

- scene: A stack of blocks, one per model that led a month, as tall as the days it led
- duration: 6s
- transition_in: the first block lands on the number and drives it out of the frame
- status: animated
- src: zine/04-models.html

Blocks drop in order of use, so the stack reads as a relay from the bottom up, with the current model on top.
More than six models: the smallest are grouped as "3 other models" and form the base.

## Frame 5 — Other models

- scene: Models from other companies, as visitor badges
- duration: 4s
- transition_in: the stack slides up and badges are slapped on
- status: animated
- src: zine/05-guests.html

Badges appear in order of days used, up to six, then "and 4 more". Claude used in another tool is not a guest.
If no other models were used, the scene is skipped. See "Skipped scenes" below.

## Frame 6 — Biggest day

- scene: The date in the red dot, then its square in the month's calendar
- duration: 4s
- transition_in: the stack slides away and the red dot rolls in
- status: animated
- src: zine/06-biggest-day.html

If no busiest day is known, show the longest streak instead.

## Frame 7 — Your rhythm

- scene: A 24-hour clock of bars, with the busiest three hours in red
- duration: 4s
- transition_in: the red dot becomes the clock face
- status: animated
- src: zine/07-rhythm.html

Bars grow clockwise from midnight. If there is no hourly detail, show the busiest month.

## Frame 8 — Your tools

- scene: Five bars race to a chequered finish
- duration: 4s
- transition_in: clock bars straighten into lanes
- status: animated
- src: zine/08-tools.html

Lanes swap places before settling into the true order. Fewer than five tools means fewer lanes, and none means the scene is skipped.

## Frame 9 — Top 10 skills

- scene: Ten strips of label tape, counting down to the favourite
- duration: 6s
- transition_in: the chequered floor peels away
- status: animated
- src: zine/09-skills.html

Counts skills typed as /name and skills Claude chose. Strips print from 10 up to 1, and number 1 is the largest.
Fewer than ten skills means fewer strips, and none means the scene is skipped.
The line under the headline, "Top slash commands. Pure skill.", says what the list is and can't be replaced.

## Frame 10 — Top 10 MCP servers

- scene: Ten cables plug in, thicker for more calls
- duration: 6s
- transition_in: the winning label tape is pulled thin and becomes the first cable
- status: animated
- src: zine/10-mcp.html

The top server plugs in first and the rest follow in order. Then current runs up the cables.
Here the fixed line is "Top MCP servers. No tip needed."
Servers that Claude's own apps start by themselves are left out. Same rules as skills when there are fewer or none.

Names in this scene and the last one: well-known public names are shown. Any other appears as "Private skill 1" or
"Private MCP 1" until the user adds it to `showNames`.

## Frame 11 — What you shipped

- scene: 212 commits, printed as 212 lines on a stack of paper
- duration: 4s
- transition_in: the cables are pulled out, and the first sheet slides in
- status: animated
- src: zine/11-shipped.html

One line per commit, up to 400. No commits: lead with pull requests, then projects, then sessions.

## Frame 12 — Your coding personality

- scene: The prompt from frame 1 turns out to be a winking face
- duration: 6s
- transition_in: hard cut to the blinking prompt
- status: animated
- src: zine/12-personality.html

Hold on the bare prompt for a second, then the red dot rises behind it and the smile appears.

The name has two parts, chosen by the first rule that fits:

| Part | Rule |
|---|---|
| Morning, Afternoon, Evening, Late-Night | the window with the largest share of replies (5-11, 12-17, 18-22, 23-4) |
| Builder | at least one Claude commit per active day |
| Marathoner | a streak of 14 days or more |
| Explorer | 10 or more projects |
| Tinkerer | everyone else |

Fewer than five active days: "The Fresh Start".

## Frame 13 — Share card

- scene: The year on one page, with the face
- duration: 4s
- transition_in: the face shrinks into the corner
- status: animated
- src: zine/13-card.html

Everything is in place within one second, then holds still so a pause gives a clean image.
Small print: "Unofficial. Not affiliated with Anthropic."

## Skipped scenes

Scenes 5, 8, 9 and 10 are left out when there is nothing to show. Their seconds are dealt out one at a time to
the scenes from 4 on, so the video is always 60 seconds. Giving all the time to one neighbour would have left a new
user, who has no skills or MCP servers, looking at the tools scene for 16 seconds.

## Planned later: more styles

Users will be able to choose a style. To keep that cheap, this build separates two layers:

- **Scene content**, shared by every style: the scene ids, timings, captions, numbers, fallbacks and personality rules.
- **Style**: colours, fonts, drawings and transitions. Each style lives in its own folder.

Two-Ink Zine ships first. The cinematic design is the second style, drawn as one 3D shot in `cinema/`. The anime design is the third, painted in `anime/`. The chronicle design is the fourth, a tiled map on old paper in `chronicle/`. All of them use the same scenes, captions and timing.
