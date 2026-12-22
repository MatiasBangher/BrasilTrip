---
name: story-review
description: Reviews a finished user story against its acceptance criteria as an independent second opinion. Use only when the user asks to review a story.
---

# Story review

1. Read `.claude/agents/story-reviewer.md` and follow its instructions. Ignore its frontmatter (`tools`, `model`, `effort`): it belongs to another tool.
2. Take the story file from the request, for example `docs/stories/02-example.md`. If none is given, ask for it.
3. If the working tree has no changes for that story, review its latest commit instead.
4. Do not edit, create or delete files, install packages, or commit. Report the findings in the chat, in the user's language, and stop.
