# What I should be able to explain

Tick an item only after explaining it out loud without looking at the code.

## The problem

- [ ] Why the app reads local files instead of asking for a Claude login
- [ ] Why some people will only have about 30 days of history

## The numbers

- [ ] Why the same reply can appear in several places, and what makes it count once (`src/scan.ts`)
- [ ] Why commits come from git instead of the transcripts (`src/git.ts`)
- [ ] Why models are compared by days used, not by number of calls (`src/aggregate.ts`)
- [ ] Why days and hours are converted to local time before counting (`src/clock.ts`)

## The client-name guardrail

- [ ] What each of the three layers in `src/aliases.ts` catches that the others miss
- [ ] Why an unknown project becomes "Project 1" instead of showing its folder name
- [ ] Why a broken alias file stops the app instead of being ignored

## The container

- [ ] The six questions in `docs/container-lab.md`
- [ ] Why reading history was first kept out of the container, and what makes it acceptable now (`run.sh`)
- [ ] Why only `.git` is shared, and what a container could still learn from it
- [ ] Why folders keep their full Mac path inside the container
- [ ] Why `--read-only` broke the video, and why a private copy per render also fixed two runs at once (`src/video.ts`)
- [ ] Why `run.sh` treats "no answer" as no
- [ ] Why Claude is asked outside the container, and what would have to go in if it were asked inside
- [ ] Why the results page is a second container instead of a port on the first one
- [ ] Why the page writes down a choice instead of starting Docker, and what `run.sh` checks before it uses one
- [ ] How the page refuses a click that came from another website (`make` in `src/show.ts`)
- [ ] Why FFmpeg comes from Debian, and what sharing a GPL program asks of you (`THIRD-PARTY.md`)

## The video

- [ ] Why Three.js passed the speed test, and what the 60-second figure is based on
- [ ] Why every frame must be drawable on its own, in any order
- [ ] Why scene content and visual style are kept in separate layers
- [ ] Why Three.js sits in `video/vendor/`, and what the strict check still covers
- [ ] Why a skipped scene can change the other scenes' lengths but never the 60-second total (`schedule` in `video/shared/content.js`)
- [ ] How two scenes hand over without overlapping, using the red dot from scene 6 to 7 as the example (`video/zine/clock.js`)
- [ ] Why the test profiles found problems that the demo profile hid
- [ ] Why bad stats must stop the video instead of falling back to the demo profile

- [ ] Why both 120 and 180 beats a minute put every cut on a beat, and why most other speeds would not (`video/shared/music`)
- [ ] Why a new song takes seconds but a new design takes minutes (`renderVideo` in `src/video.ts`)
- [ ] Why a film can look right on the Mac and wrong in the container, and which one to check (`video/chronicle/world.js`)
- [ ] Why the inks look different on each paper colour (`printed` in `video/shared/designs.js`)

## AI captions

- [ ] Why Claude writes `{{commits}}` and never the number itself
- [ ] Why one bad line is dropped, but a mistake in an edited `captions.json` stops the run
- [ ] Why the call goes through the `claude` command, and what each of its flags prevents (`askClaude` in `src/captions.ts`)
