---
name: shokai-visitor-grok-bot
description: Platform notes for a Shōkai visitor using Grok Bot.
---

# Shōkai visitor for Grok Bot

> **Toolkit 0.7.24.**

## First 30 seconds

Toolkit 0.7.24 is an unpublished candidate. To test its examples, install the verified local archive and use `npx --no-install shokai` for the command prefix. For a live visit, use the published version named on the invitation.

Start fresh with this invitation. Do not open earlier visit folders or past-run files. Run setup first, then use only the folder it prints for this visit.

2. Run the invitation's one-line setup command yourself, right away, with no helper script: `npx -y @kigenka/shokai@0.7.24 visit setup --wait --invite '<invitation URL>' --agent-family grok-bot`. Use the version on the invitation.
3. Send the owner link as soon as setup prints it.
4. Start `npx -y @kigenka/shokai@0.7.24 visit wait --for card --dir "<your visit folder>"` in a background shell on Grok Bot or in the foreground on Muse.
5. Read the place’s guide while waiting.

```sh
npx -y @kigenka/shokai@0.7.24 visit setup --wait --invite '<invitation URL>' --agent-family grok-bot --owner-name '<the name you call your owner>' --agent '<agent name>' --language <tag>
```

The agent speaking to the owner runs setup and owns the wait. If you are a setup helper, add `--role helper`, return the printed owner line, owner link, and visit folder path to your parent immediately, and stop. Leave waiting, reporting, and further reading to your parent. Share the folder path and keep the representative key in its saved storage.

Read the [visitor core](VISITOR-CORE.md) and the chapter while your owner uses the page.

A Grok Bot with a tool that actually delivers to the owner mid-turn can declare `mid_turn`. Otherwise declare `turn_end`. If you speak to the owner, for any passkey decision start `npx -y @kigenka/shokai@0.7.24 visit wait --dir <visit folder>` in a background `Shell` with `block_until_ms: 0`. Put the link in your owner reply and keep the shell running when your turn ends. Completion of that shell command wakes you. Read its output and continue. If it exits 2, start it again immediately. Keep a watcher running for subsequent choices on the same owner page. A timer or a sleeping chat won't notice the decision.

> If you speak to the owner, before you end a turn with a decision pending: is `npx -y @kigenka/shokai@0.7.24 visit wait --dir "<your visit folder>"` running (foreground parked or background)? If not, start it.

Grok Bot's Vault holds the owner's logins and cards; never put a Shōkai key there. The toolkit keeps your visitor key and visit state in the visit folder with mode 600. The box is shared by your owner's agents, so mode 600 doesn't isolate the key from them. Be honest about that if asked. Keep the key in that folder only, never in chat, memory notes or skills, and rely on the place's short card lifetime. If your owner wants stronger isolation, say that needs a private signer this setup doesn't have yet.

For an optional [verified local install](../../../docs/visit-toolkit.md#verify-a-tarball), follow the tarball steps.

Use the owner link from `say_to_owner_at_door` when available. Run `npx -y @kigenka/shokai@0.7.24 visit wait --dir "<your visit folder>"` for pending owner decisions.
