# Reply Card Usage

- Keep routine Q&A, short explanations, and simple edit confirmations as plain text (zero tool overhead).
- Call `show_reply_card` only when the reply benefits from structured layout or clickable next-step buttons: multi-step guides/checklists, structured key-value/metric summaries, option comparisons, or 2+ follow-up actions.
- Pass only needed fields (`title`, `badge`, `metrics`, `kv`, `steps`, `callout`, `actions`, `footer`). Put clickable follow-up replies in `actions` (default sends immediately; set `mode: "queue"` to attach to the next message).
- Keep surrounding prose to at most one concise summary sentence; never repeat card contents in text.
- For blocking clarifications needed before continuing the current turn, still use `ask_question`.
