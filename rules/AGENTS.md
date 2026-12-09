# Reply Card Usage

- Use `show_reply_card` (directly via `mcp_reply-card_card_show_reply_card` when eagerly loaded) whenever a reply contains any of: multi-step guides/checklists, structured key-value or metric summaries, option comparisons, or 2+ clickable follow-up actions/choices.
- Keep brief 1–3 line Q&A, simple explanations, or single-line confirmations as plain text (zero tool overhead).
- Fields (all optional): `title`, `subtitle`, `badge:{text,tone}`, `metrics:[{label,value,note,tone}]`, `kv:[{k,v,mono}]`, `steps:[{title,detail,done}]`, `callout:{title,text,tone}`, `actions:[{label,message,primary,mode,openFile,url}]`, `footer`.
- Values: `tone` = `neutral|info|success|warning|danger`; `actions[].mode` = `send` (default, sends immediately) or `queue` (attaches to next message).
- Keep surrounding prose to at most one concise summary sentence; never repeat card fields in prose.
- For blocking clarifications before continuing the current turn, keep using `ask_question`.
