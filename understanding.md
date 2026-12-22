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
- [ ] Why reading history happens on the Mac and drawing happens in the container
