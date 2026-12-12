---
title: Open questions
status: living
owner: Project owner
last_updated: 2026-12-11
---

# Open questions

Things not yet decided. Each has a "decide by" point so it never blocks work by surprise. Closing a question means writing a decision in [DECISIONS.md](DECISIONS.md) and marking the row `Closed (DEC-nnnn)`. Never delete rows.

| ID | Question | Why it matters | Decide by | Who | Status |
|---|---|---|---|---|---|
| <a id="oq-01"></a>OQ-01 | Final name for the game, the species and the regions. (Repo is "kindred-light"; the design doc used "Flock".) | Store pages, PWA name, in-world naming, glossary | Before PH9 (game name); before PH6/PH8 (species and rings, working names are fine until then) | Owner | Open |
| <a id="oq-02"></a>OQ-02 | Who builds it: a developer working with an AI assistant, or an AI-led session that the owner reviews? | Review process, PR approval, pace estimates | Before PH0 | Owner | Open |
| <a id="oq-03"></a>OQ-03 | How it will make money, if at all: free, one-time purchase, or optional cosmetic support. Must avoid every refusal in [vision.md](vision.md#what-we-refuse-to-do). | Scope of EP-035, store choice, any purchase UI | Before PH9 | Owner | Open |
| <a id="oq-04"></a>OQ-04 | Music direction for PH8. | Audio design, possible composer | Start of PH8 | Owner | Open |
| <a id="oq-05"></a>OQ-05 | Which phone is the official test device for the performance budget? | Every gate's performance check | Before PH0 gate | Owner | Closed: iPhone 17 (DEC-0031) |
| <a id="oq-06"></a>OQ-06 | Which visual style: Nebula, Ember, Aurora, Abyss, or a combination? | The game's look from PH4 on | PH3 gate | Owner | Open |
| <a id="oq-07"></a>OQ-07 | Legal check that the trust web does not infringe the Nemesis patent. | Launch risk (RISK-07) | Before PH9 release | Owner | Open |
| <a id="oq-08"></a>OQ-08 | Hosting for preview and release builds (for example GitHub Pages, Cloudflare Pages, Netlify, Vercel). | PH0 preview deploys, release URL | PH0.4 | Lead developer (recommend), owner (approve) | Closed: GitHub Pages (DEC-0027) |
| <a id="oq-09"></a>OQ-09 | How to protect the save from browser storage eviction beyond PWA install and persistent storage: export/import only, or an optional cloud backup? | P4 depends on the save surviving | PH4 gate (measure), PH9 (decide) | Owner | Open |
| <a id="oq-10"></a>OQ-10 | Portrait only, or also landscape on phones? | Camera framing, Journal layout | PH1 | Owner | Closed: portrait only (DEC-0041) |
| <a id="oq-11"></a>OQ-11 | Code and asset license: private, source-available, or open source? | Contributors, mod support, store terms | Before any public repo or release | Owner | Open |
| <a id="oq-12"></a>OQ-12 | Where do playtesters come from, and how many per gate? | Gate quality from PH5 on | PH4 | Owner | Open |
| <a id="oq-13"></a>OQ-13 | Is opt-in crash/error reporting acceptable at release (EP-042)? | Fixing bugs on devices we don't own vs. NO-08 | PH9 | Owner | Open |
| <a id="oq-14"></a>OQ-14 | Which languages, if any, at or after release? | Strings table from PH4 on (CNT-05) | PH9 | Owner | Open |
| <a id="oq-15"></a>OQ-15 | Who is the lead developer role, and who reviews PRs? | STD-16 | Before PH0 | Owner | Open (review answered by DEC-0029: no PRs by default, the owner reviews each step on the `main` preview) |
| <a id="oq-16"></a>OQ-16 | Hold-before-drag now grabs more of the flock (FLK-41), and hold-then-drag on a resting rock is give/take (CTL-07). Is the proposed split right: a hold that starts on the rock is give/take, a hold that starts on sparks is a grab (CTL-11)? | Two gestures must never be confused; the settlement gestures are a core social action (P3) | Before PH6.2 | Owner | Closed: yes (DEC-0018) |
| <a id="oq-17"></a>OQ-17 | Sparks that leave the flock live their own stories (DEC-0019). How does the player learn what happened to them: Journal entries, unfinished-business marks on the map, an edge glint while they are near, or only by going to look? | Losing sparks you can't learn about feels unfair (PRG-06) | PH2 playtests | Owner | Closed: only by going to look (DEC-0021) |
| <a id="oq-18"></a>OQ-18 | Every rock now pulls (DEC-0017), which was ring 4's new rule. What is The Wells' new rule? Proposed: **deep wells**, rocks or empty points with a far stronger pull that can trap the flock in orbit until it slingshots out. | WLD-01 (one new rule per ring) | Before PH8 | Owner | Closed: deep wells (DEC-0022) |
| <a id="oq-19"></a>OQ-19 | Strays (DEC-0019): if they befriend a settlement, do they join it (lost to you, trust gained) or stay yours? If they settle an empty rock, is it your outpost? Can they ever come back on their own? | Outposts, trust and flock size must agree | Before PH6 | Owner | Closed: befrienders stay and raise trust; settlers make a small outpost (DEC-0021) |
| <a id="oq-20"></a>OQ-20 | What are sparks bound by an attack called (DEC-0020)? The owner's word was "slaves"; "Captured" already means sparks held by the Gloom. | Tone of the game (P3, P5) and the glossary | Before PH6 | Owner | Closed: Bound (DEC-0020) |
| <a id="oq-21"></a>OQ-21 | When a settlement joins willingly (DEC-0020), does everyone join and leave the rock to you? Do emptied rocks (joined or destroyed) get resettled over time? | Settlement count, outposts, kindness balance (SOC-40) | Before PH6 | Owner | Closed: all join, rock becomes yours; any empty rock can be resettled (DEC-0020) |
| <a id="oq-22"></a>OQ-22 | Do Bound sparks (from attacking a settlement) behave differently from willing ones: for example dimmer light, a chance to break free, or kin of the destroyed settlement hating them on sight? | Whether attacking is worth it, and P3 balance (SOC-40) | Before PH6 | Owner | Open |
| <a id="oq-23"></a>OQ-23 | **Fighting.** How does a fight work: do sparks engage on their own near an enemy, or do you send them at it? What does it cost? Proposed: send a group at a target, they fight on their own, each hit trades light (DEC-0034 B1). | Combat is a new system; losses must stay readable (PRG-06) | Before the combat phase is planned | Owner | Open |
| <a id="oq-24"></a>OQ-24 | **The Gloom as a species** (DEC-0034 B2). Do they move and hunt the flock? Can they ever be befriended, freed or won over? Do they still capture sparks that go out near them? | Rewrites gloom.md; affects P3 and the freeing moment | Before PH5 | Owner | Open |
| <a id="oq-25"></a>OQ-25 | **Light capacity** (DEC-0034 B3). Which factors set how much light each spark can hold: species, age, veteran status, upgrades, others? | Light is health; every LGT rule assumes 0 to 100 today | Before PH2 | Owner | Open |
| <a id="oq-26"></a>OQ-26 | **Upgrades** (DEC-0034 B4, B6). How are they earned, and are they per spark, per species or for the whole flock? Known so far: they raise Send's safe speed and help sparks avoid planets (DEC-0035), and may raise the leader's acceleration, its engine (DEC-0046). Must not reward time spent (NO-05). | Progression doc says knowledge matters more than upgrades; balance | Before PH6 | Owner | Open |
| <a id="oq-27"></a>OQ-27 | **Monsters and enemies** (DEC-0034 B5). Are monsters separate from species (wild, no trust)? Are some species hostile from the start, or do enemies come only from how you treat them? | P3 (kindness compounds), the trust web | Before the combat phase is planned | Owner | Open |
| <a id="oq-28"></a>OQ-28 | **Slow motion in Lead.** Keep time slowing while a finger is down in Lead, and how deep (8%, about 30%, none)? Tested in mockup UI-003. | Feel of flying (P1) | UI-003 approval | Owner | Closed: about 30% (DEC-0038); changed to none, time never slows (DEC-0046) |
| <a id="oq-29"></a>OQ-29 | **Ring encounters.** Each ring now adds one new encounter instead of a physics rule (DEC-0037). Which encounter for each ring, and which old ring rules (ice, springs, cracked rock, deep wells, currents, still zones) stay as hazards? | World plan for PH4 and PH8 (WLD-01) | Before PH4 | Owner | Open |
| <a id="oq-30"></a>OQ-30 | **When your own spark goes out** (DEC-0036). Options: your most trusted follower takes up your light and you fly on as them; you wake at home; or the session ends.  | The player is now a spark; must stay fair and never punish absence (NO-06) | Before PH2 | Owner | Open |
| <a id="oq-31"></a>OQ-31 | **Follower trust** (DEC-0036). How does a follower become trusted enough to lead a group: moments survived together, gifts, veteran status? How is it shown without numbers in play (NO-09)? | Leaders, veterans, NO-05 | Before PH7 | Owner | Open |
