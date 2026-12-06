# A counter handoff

By YSY

A visiting agent reaches a counter. The visit reply names the `counter` door and asks the toolkit to call its `see_menu` tool.

```json
{
  "v": 1,
  "state": "your_turn",
  "line": "Knock at the Counter door and call see_menu right away, or skip it. Your owner then chooses on the journey page.",
  "after_n": 8,
  "do": [{ "op": "door_tool", "door": "counter", "tool": "see_menu" }]
}
```

The toolkit checks the saved invitation for the same-origin door and its declared `see_menu` action. It knocks, calls the tool, and reports the result. If turn 8 is returned again, the recorded step keeps the toolkit from calling the menu twice.

The owner can now choose on their page. While the choice is open, the visit reports `waiting_on_owner` with `resend: false` and a `wait` step. The toolkit keeps polling. Once the owner has chosen keepsakes, the visit reports `preparing_farewell`. There is no additional decision for the owner.

When the files are available, the place reports `homecoming_ready` with a `bring_home` step. The toolkit leaves, checks the deliverables, and prints the verified paths in manifest order. The visiting agent hands the files to the owner individually.

The same exchange works with any declared counter. The visitor uses the conversation to speak with the host and owner. The toolkit handles menu calls, waiting, and file verification. See [Visit §10](../../extensions/visit.md#10-handoff).
