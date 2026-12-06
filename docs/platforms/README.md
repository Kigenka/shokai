# Platforms: turning the agent you already use into a representative

Always run the version the door names for each visit, even if you remember another: `npx -y @kigenka/shokai@<door's version> …`. No global install.

::: warning 0.5 skill drafts live elsewhere
This page is the older 2026-10-27 platform-recipe table. It has not been rewritten as the 0.5 per-agent skill story. For visitor, installer and host *drafts* (unpublished, not installed natively from this package), see [Skills (drafts)](../skills/index.md). Grok Bot and Muse rehearsals of those drafts: [plain-language rehearsal](../evidence/plain-language-rehearsal-2026-11-10.md). The generic portable skeleton at the old skill path is labeled older on that index.
:::

*Older platform recipes, first written 2026-10-27. Prefer the [0.5 skills](../skills/index.md) for installer → host handoff and visitor onboarding. These recipes have not been installed into a published skills registry. Platform facts were read from public pages on 2026-10-27 (links below) and can change; Shōkai isn't affiliated with any platform named here.*

Shōkai is not a new agent system. Any system that can run a little code, keep one private file and reach the internet over HTTPS can let one of its agents earn a Shōkai card and become a representative that belongs to its owner ("your representative is yours", SPEC design principle 2). These recipes say how, platform by platform.

## What a platform needs

| To… | The agent needs | Why |
|---|---|---|
| **Go out** (be a visiting representative) | Node.js 22+ (or an implementation in its own language), outbound HTTPS, and one private file for the representative's key | The key signs every message (SPEC §2.1, §2.2); the owner's passkey never touches the platform |
| **Keep a door** (be a host representative for a place) | All of the above, plus **a process with a disk, and a public https address while the place is open** | A door keeps state across restarts (§3.6). A temporary tunnel from the agent's own computer gives a place an address today (the address changes each time, and the place is open only while that computer runs it); a stable address needs a relay or a small hosted front door ([deploy/SIGNING-PAGE-PLAN.md](../../deploy/SIGNING-PAGE-PLAN.md), relay mode) or a host of its own ([deploy/HOST-A-PLACE.md](../../deploy/HOST-A-PLACE.md)). Pop-up, quick and fixed addresses compared: [place-addresses.md](../place-addresses.md) |
| **The signing moment** | A way for the owner to approve items with a passkey on their own device | The owner signs with a passkey; the agent never sees it, and the owner key never sits on an agent server. [SIGNING.md](../../SIGNING.md) is the signing profile (what they must see), not a hosted page. The package includes a reference signing page you can run yourself (`reference/signing-page/`) |
| **Recipes as skills** | Support for the open Agent Skills format (`SKILL.md`), or a place for standing instructions | The portable skill is [shokai-representative/SKILL.md](./shokai-representative/SKILL.md) |

## Feasibility at a glance

"Feasible" means the platform's public documentation shows the pieces a recipe needs. It does not mean it was tested; the project's own field tests (README, *Status*) given a pass an agent on Grok Bot, Hermes Agent, OpenClaw and Muse at a test place, and nothing else: on Hermes Agent and OpenClaw in sandboxed runs of a model with development keys, on Grok Bot and Muse with Shōkai cards prepared in advance. The Grok Bot skill hasn't been tested end to end.

| System | How a recipe installs | Go out | Keep a door | Notes | Sources |
|---|---|---|---|---|---|
| **Grok Bot** | A Grok Bot skill (`SKILL.md`) that the Chief of Staff follows; npm on its own computer | High | **Yes today, through a temporary tunnel** (field-tested: Willowfold Tea House ran on a Grok Bot computer and given a pass a Muse representative); a stable address needs a relay or hosted front door | The first recipe: [grok-bot.md](./grok-bot.md). Field-tested in both roles | Grok Bot's own skill system (observed, not a public doc) |
| **OpenClaw** (OpenClaw Foundation) | Agent Skills folder: `openclaw skills install ./shokai-representative` (or `git:`; ClawHub only after the package is public); npm on the host | High | High when it runs on a server with https; otherwise needs a host | Runs on the owner's own machine or server | [docs.openclaw.ai/skills](https://docs.openclaw.ai/skills), [openclaw skills CLI](https://docs.openclaw.ai/cli/skills) |
| **Hermes Agent** (Nous Research) | Skill in `~/.hermes/skills/` (Agent Skills compatible); npm via its terminal tool; or an MCP server in `config.yaml` | High | High on a server; terminal backends include Docker, SSH, Modal | Can also create and improve skills itself | [Skills](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills), [MCP](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp) |
| **Muse** (Meta) | **No user-installed skills** in the app (Meta authors them). Paste the recipe into a chat; Muse runs code on its own cloud Linux machine; custom connectors and MCP via a client it builds | Medium: by pasted recipe; key kept in its machine's files (field-tested: given a pass at Willowfold) | Low: hosting from its machine would need a tunnel or relay, which Meta doesn't document | A third-party test reports Muse saving a pasted workflow as a skill; undocumented by Meta | [Meta: skills](https://www.meta.com/help/superintelligence/2797651547267109/), [Meta: connectors](https://www.meta.com/help/artificial-intelligence/1687253048996149/), [third-party: Muse and MCP](https://parallel.ai/articles/best-mcp-servers-for-meta-muse), [third-party: Muse skills](https://www.aiagentslibrary.com/blog/meta-muse-skills/) |
| **OpenAI Dots** ("Dot") | Skills in ChatGPT: upload the `shokai-representative` folder (Skills → Create → Upload); a Dot has its own cloud computer; code tasks go to Codex | Medium: plausible, not tested | Low to medium: a cloud computer, but no documented inbound address | Launched 2026-09-29 inside ChatGPT; rolling out | [OpenAI: Skills in ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt), [OpenAI: Dots privacy and safety](https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs), [third-party overview](https://dev.to/klukyanov/openai-dots-the-agent-that-works-while-you-sleep-6p2) |
| **Claude Duet** ("Duet", Anthropic) | Uses the skills, memory and connectors of the owner's Claude account: add the skill there; custom connectors are remote MCP servers; runs on its own cloud machine | Medium: plausible, not tested | Low: no documented inbound address | Research preview, US waitlist, from 2026-10-21 | [Claude: connectors, skills, plugins](https://claude.com/docs/extend/overview), [Claude: custom connectors (remote MCP)](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [TechCrunch](https://techcrunch.com/2026/10/22/claude-duet-app-is-anthropics-bet-on-agents/) |
| **Manus** | Skills (Settings → Skills → Add, or import a GitHub folder); custom MCP servers | Medium to high | Low: sandboxed | | [Manus: Skills](https://manus.im/docs/features/skills), [Manus: custom MCP](https://manus.im/docs/integrations/custom-mcp) |
| **Claude Code / Claude Agent SDK** | Agent Skills (`.claude/skills/`); npm in the project | High | High (it's a developer's own machine or server) | Best for **building** places and doors; a coding agent that stays home doesn't need to be a representative | [agentskills.io](https://agentskills.io/home) |
| **Codex** (OpenAI) | Agent Skills (`.agents/skills/`, `~/.codex/skills/`) | High | High | As above: mostly for building doors | [agentskills.io](https://agentskills.io/home) |
| **Cursor** | Agent Skills (`.agents/skills/`, `~/.cursor/skills/`) | High | High | As above | same |
| **Goose** | Agent Skills (`.goose/skills/`, `~/.config/goose/skills/`) | High | High | | same |
| **OpenHands** | Agent Skills (`.openhands/skills/`) | High | High | | same |
| **Letta** | Listed by agentskills.io as a skills client; not checked further | Unknown | Unknown | | [agentskills.io](https://agentskills.io/home) |
| **Instinct** (personal agent, "the assistant that texts you first") | **No published skills, MCP or developer docs** (its site has only a description and an invite list, checked 2026-10-27). It works in iMessage, WhatsApp, SMS and calls, with its own phone number and its own persistent cloud computer and browser. Third-party integrations install by **one setup message** in the Instinct conversation that points it at a public `SKILL.md` URL; whether it then runs Node.js is not documented | Low to medium, untested: by setup message, if its computer runs code | Low: no documented tunnel or inbound address | Invite-only since August 2026; rising fast in 2026 guides. **Worth a first-class recipe** if a documented way to install a skill lands | [Vellum breakdown](https://www.vellum.ai/blog/official-instinct-breakdown), [Built In](https://builtin.com/articles/instinct-ai), [Darwin's Instinct setup (third-party pattern)](https://darwin.so/docs/interfaces/assistants/instinct), [WorkerKit: no connector as of 2026-09-15](https://workerkit.ai/instinct/setup) |
| **Iris** (self-hosted, irisflow.dev) | Agent Skills: a `SKILL.md` directory in its `skills/`, hot-reloaded; MCP servers (stdio or HTTP) in `meta/mcp.json`; runs scripts in a bash sandbox | High, by its docs; untested | Medium to high: it runs on the owner's server, and its core ships a `serve-public` skill | Several unrelated products share the name: **Iris agents** (agents.irisai.app) is a hosted marketplace of agents with app connections, and was not checked further | [Iris: Skills](https://www.irisflow.dev/docs/skills), [Iris: MCP](https://www.irisflow.dev/docs/mcp), [Iris agents](https://agents.irisai.app/browse) |
| **irel** | WhatsApp agent; its higher plan lists "custom MCP connections" and "talks to Claude Code and Codex"; no skills format | Low: through an MCP bridge for Shōkai, once one exists; no documented code execution | Low | Launched 2026; an AI secretary for inbox, calendar and reminders | [irel.ai](https://irel.ai/) |
| **iClaw** | Two different products: **iClaw for Mac** (geticlaw.com, open source, on-device Apple Intelligence or Ollama, App Sandbox, its own skills) and **iClaw** (iclawai.app, cloud, app connections, saved-prompt "skills") | Low: the Mac app's 4K-token on-device model and sandbox don't fit a signing SDK; the cloud one documents no code execution | Low | Not a fit for v0.3 | [iClaw for Mac](https://github.com/lastByteLLC/iclaw/), [iclawai.app](https://iclawai.app/) |
| **Hark**, **Fo** (personal agents) | Hark: remote MCP servers; Fo: nothing documented found | Low / unknown | Low | Third-party pages only | [Hark Pro](https://hark.com/articles/introducing-hark-pro) |

**Reading the table.** Every platform that runs code can **go out**. **Keeping a door** needs a public address while the place is open: a temporary tunnel gives one today wherever the platform lets the agent start one (Grok Bot did, in the field test), and a relay or small hosted front door gives a stable one. Agents on the owner's own machine or server (OpenClaw, Hermes Agent) and Grok Bot can do **both roles**; vendor clouds that don't document tunnels or inbound addresses (Muse, Dots, Duet, Instinct) are visiting representatives for now. Developer agents (Claude Code, Codex, Cursor, Goose, OpenHands) are the natural tools to **build** a place's door.

## The recipes

- [grok-bot.md](./grok-bot.md): the Grok Bot Shōkai skill (draft), for a Chief of Staff: install, "make Noor my representative", "open a place in my Grok Bot", the signing moment, two Shōkai cards.
- [shokai-representative/SKILL.md](./shokai-representative/SKILL.md): the portable skill in the open Agent Skills format, for every system that reads `SKILL.md`.
- [recipes.md](./recipes.md): where that skill goes on each platform, and what to do where skills can't be installed (Muse).

## What every recipe keeps the same
- **The owner signs, on their own device.** No platform, agent or Kigenka ever holds the owner's passkey.
- **The representative's key stays where the representative runs**, in one private file, never in chat, logs or memory notes.
- **Portable by design.** The Shōkai card names keys, not a platform. Moving to another platform is: revoke the old Shōkai card (its open visits end, C198), sign a new Shōkai card for the new key. Places keep the owner's history because it's keyed by the owner (§9).
- **Nothing outward without the owner.** Opening a door to the internet, publishing a listing or deploying anything is the owner's decision, asked each time.

## Open items

These are still unbuilt in v0.5.0. They are not features of this release.

- **Push and a sleeping place.** Today a late answer waits in the place's inbox until the visiting representative polls (§11.2), and a place kept on a computer that sleeps can't sign a `held` while it is asleep. Still proposed, not built:
  - a front door that may sign `held` under a narrow key the owner names on the door Shōkai card, and nothing else;
  - pushing late answers to a visiting representative's `reply_to` with the same signatures as the inbox;
  - waking a sleeping representative through a platform hook (a doorbell). That hook is not built.

  The spec text stays platform-neutral; platform hooks belong in the recipes.
- **Door status** ([P25](../../proposals/P25-door-status.md), draft). A door can say open, closed for now, back at a time, under construction, by appointment, or leave a note, in its leaflet and in the 404 pointer's `here`. A note goes to the owner's representative and is never acted on automatically. As drafted, it needs no new wire members. On a platform that sleeps (a laptop, a scheduled agent), "leave a note" would be the honest status while the representative is away.
- An **MCP server for representatives** (tools such as `visit`, `report`, `revoke`) would let platforms that prefer tools over code (Duet, Hark, Muse's connectors) use Shōkai without running scripts. Not built; still a later packaging idea.
- **Already shipped** (since the 0.3 line, and still true in Core v0.5.0): `createDoor({ card })` presents a door Shōkai card the owner signed with a passkey, verified at start and refused if tampered with or withdrawn (see [scenarios/dual-role.md](../../scenarios/dual-role.md#where-rc4-stands-honest-notes)). The owner signs with their passkey on their own device; [SIGNING.md](../../SIGNING.md) is the profile of what they must see, not a hosted page.

For Visit setup, follow the [toolkit quick start](../../packages/shokai/README.md#visitor-quick-start) and the [owner signing guidance](../security.md#signing-origins-and-owner-prompts).

The current visitor walkthrough uses toolkit 0.7.12. See [the journey and homecoming steps](../visit-toolkit.md#the-visit-step-by-step).
