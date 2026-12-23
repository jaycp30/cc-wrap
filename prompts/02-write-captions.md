# Prompt 2: write the personal captions

Used only when someone says yes in `run.sh`, or runs cc-wrap with `--ai-captions`. The prompt itself lives in `src/captions.ts`, next to the
checks that go with it, so there is one copy to maintain. This page records the decisions behind it.

- **Who is asked:** Claude, through the user's own Claude Code login (`claude -p`). Everyone who has a year to review
  already has it, so there is no API key to set up. The call gets no tools and is not saved as a session.
- **What is sent:** the built-in lines, and short facts such as "212 commits". Never transcripts, prompts, code, paths
  or real names. Hidden names ("Private skill 1") are left out too.
- **What may change:** one line in each scene that has room for it, ten at most. Headlines and labels state facts, so
  they stay as they are.
- **Numbers:** Claude writes a placeholder such as `{{commits}}` and the app fills it in. A line with a number of its
  own is refused.
- **Tone:** the user picks warm, dry or hype. Users never write prompts.

## Checks on every line

1. Placeholders are on the list, and there are no other numbers.
2. It fits and can be read in time: each scene has a limit on characters and on words, set in `video/shared/content.js`.
3. Only characters the fonts can draw, which also rules out HTML, emoji and hashtags. No links.
4. No protected name from the alias file.

A line that fails is replaced by the built-in one. If the call fails, all built-in lines are used.
