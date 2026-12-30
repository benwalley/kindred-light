---
title: Vision and design pillars
status: approved
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0001, DEC-0005, DEC-0007, DEC-0009, DEC-0016, DEC-0034, DEC-0035, DEC-0036, DEC-0037, DEC-0038, DEC-0064, DEC-0067, DEC-0107, DEC-0110, DEC-0119, DEC-0131]
---

# Vision and design pillars

## The pitch

Kindred Light is a single-player mobile web game. You lead a flock of tiny lights through an endless universe, one group at a time, without being any one of them (DEC-0131). You fly a group yourself with swipes, or send groups across space with a tap. You meet the species who live out there and make friends and enemies, fight what hunts you, free settlements from the Gloom (a species that eats light), and the ones who trust you join you (DEC-0034). You begin by settling an empty planet that makes new sparks, mine glowing rocks for upgrades, and meet planets of other sparks: talk your way in, or take them (DEC-0110). The planets you hold make new sparks, and you push back the Gloom's own dark swarm planet by planet (DEC-0064). There is one continuous world and no levels: you can play for two minutes or for months, and everything you do stays done.

**One line:** lead a swarm of living lights across the dark, and carve a home out of it by being kind.

**Where the idea came from:** Auralux, a minimalist strategy game where planets make glowing units, you feed units into planets to upgrade them, and swarms wipe each other out where they meet (DEC-0064). Kindred Light takes those mechanics into one long-running world that you play for months instead of in quick matches, and adds flying, the people you meet and the sparks you come to know. It keeps its own look, names and sound.

## Who it is for

| Player | What they want | What we give them |
|---|---|---|
| The two-minute player (commute, queue) | Something calm and beautiful to touch, with a clear next step | Gentle near-home play, unfinished business on the map, nothing lost by stopping |
| The skill player | Flying that rewards nerve | Lead mode: the faster you dare to fly through planets and danger, the more you get done, and the more you can lose |
| The long-haul player | A world that remembers them | Trust, veterans, outposts and a memory sky that become their own story over months |

**Platform:** mobile browsers first (iPhone and Android, portrait), installable as a PWA, fully offline. Desktop and tablet must work but do not drive design. See [DEC-0001](DECISIONS.md).

## The five pillars

Every feature must serve at least one pillar, and none may break any. Changing a pillar requires the owner's explicit approval and a decision record.

| ID | Pillar | Meaning |
|---|---|---|
| **P1** | **Easy to lead, risky to rush.** | Moving the flock is one tap (Send) or one swipe (Lead), and flying stays fun: each swipe makes you faster or turns you. Sparks avoid danger on their own at a safe speed; rushing is your choice and your risk. All other depth comes from the world and the people in it, not from controls: Lead has only gestures, save a tap on the planet you orbit that opens its card (DEC-0119), and Send adds only small cards that open from what you tap (DEC-0067), never permanent buttons or menus (DEC-0035). |
| **P2** | **The flock is the character, and you guide it.** | You are not any one spark: you lead them all, a group at a time. Every spark is a small life you are responsible for, and its light is its health (DEC-0131; was "you fly with it, one spark among them", DEC-0036). |
| **P3** | **Kindness compounds, taking is quick.** | Helping others pays off slowly and grows; taking pays off now and costs you later. The world itself enforces this, with no lectures. |
| **P4** | **One world that never ends.** | A single save, generated outward from home. Each new region adds one new kind of encounter (DEC-0037). |
| **P5** | **Beautiful to touch.** | An ethereal, glowing space look that is a pleasure to play with on its own, and still runs smoothly on a mid-range phone. |

### Using the pillars

- Every feature spec ([template](templates/feature-spec.md)) and backlog epic lists which pillars it serves and confirms it breaks none.
- When two pillars pull against each other (for example a beautiful effect that costs frame time), P5's own "runs smoothly" clause wins: the effect gets a cheaper fallback.
- "It would be cool" is not a reason. "It deepens P1 without adding a control" is.

## What makes it fun

Players keep coming back when a game meets three needs: choice, getting better, and connection. Kindred Light is built so that each need grows the longer you play.

| Finding | Source | What it means for us |
|---|---|---|
| Feeling free to choose (autonomy), feeling skilled (competence) and feeling connected (relatedness) each predict enjoyment and whether people keep playing. Intuitive controls feed the feeling of competence. | [Ryan, Rigby and Przybylski 2006](https://www.rochester.edu/warner/lida/wp-content/uploads/2022/11/02bfe513dd59366750000000.pdf) | Open world with no set path (choice). Flying fast without crashing (getting better). Species who know you and kin who hear about you (connection). |
| Connection in single-player games is under-studied; it does not have to come from other players. | [Eudaimonic gaming study, 2025](https://arxiv.org/pdf/2507.18084) | The social web with species is our source of connection, so it must feel personal: species remember you and react. |
| Players bond with units that share hardship with them and that they can lose for good. Small squads strengthen the bond, and players invent stories for their units. | [Game Developer on XCOM attachment](https://www.gamedeveloper.com/design/why-do-we-get-so-attached-to-our-soldiers-in-xcom-), [Kotaku on XCOM squads](https://kotaku.com/remembering-the-fallen-and-the-decisions-for-which-the-5916627) | Sparks can truly go out. Long-lived sparks become recognizable (named, marked, remembered). Your core flock stays small enough to know. |
| XCOM's lead designer argued permanent death only works when players blame themselves, not the AI. | [PCGamesN interview with Jake Solomon](https://pcgamesn.com/xcom-2/xcom-jake-solomon-interview) | The game is real time, so every loss must be readable and clearly caused by your choice to rush. At the safe speed sparks always avoid danger; above it, speed is visible, impacts telegraphed, and danger never hidden (DEC-0035). |
| Fragile followers create a constant pull between making progress and keeping them safe. | [AV Club, Pikmin 3 review](https://www.avclub.com/pikmin-3-review-wii-u) | Pushing deeper with a dim flock is the core push-your-luck choice. |
| Enemies that remember you create personal stories. | [PC Gamer on the Nemesis system](https://www.pcgamer.com/why-hasnt-anyone-copied-shadow-of-mordors-nemesis-system) | Species remember what you did. Warner Bros. holds a patent on its Nemesis system, so our trust web must stay its own mechanism (species-level trust and kin gossip, no copied hierarchy). Not legal advice; check before launch. See [DEC-0007](DECISIONS.md). |
| Knowledge can be the progression: the player gets better, not just the character. | [Game Developer, Outer Wilds analysis](https://gamedeveloper.com/design/outer-wilds-critical-analysis) | Each region brings a new kind of encounter to understand (DEC-0037). Understanding and relationships open the world; upgrades help, but don't replace them ([OQ-26](open-questions.md)). |
| Depth should come from situations, not rule count; complexity is a cost. | [Justin Gary on elegance](https://justingarydesign.substack.com/p/designing-for-elegance), [PC Gamer, Riot's Morello](https://www.pcgamer.com/au/lols-morello-design-for-depth-first-accessibility-later) | New regions change the situation around the same two controls instead of adding controls. |
| Emergent systems are cheap to code but need heavy playtesting. | [Chemeketa game design reader](https://computerscience.chemeketa.edu/cis125greader/MechanicsDynamics/Emergence.html) | Playtesting and tuning are built into every phase of the plan ([playtesting](process/playtesting.md)). |
| A big payoff needs build-up, a peak and a release, and fails if it is smaller than the wait. | [Yu-kai Chou, anticipation](https://yukaichou.com/advanced-gamification/anticipation-parade-gamification-design-technique/) | Freeing a big Gloom rock and lighting a region must feel bigger than the effort spent. |
| Over-the-top celebration (slow motion, music, light) can be the most-loved feature. | [Peggle development history](https://new.tcrf.net/Prerelease:Peggle_Deluxe_(Windows,_Mac_OS_X)) | Spend real effort on the moment a rock is freed. |
| Games that punish absence make players afraid to return. | [MetaFilter on Animal Crossing](https://metafilter.com/185548/But-youre-back-to-stay-right-At-least-for-one-more-day) | The world never runs or decays while you are away. |

## What we refuse to do

These trade lasting fun for short-term pressure. They are out of scope permanently unless a decision record overturns one with owner approval. See [DEC-0005](DECISIONS.md).

| ID | Refusal |
|---|---|
| NO-01 | Energy timers or any limit on how long you may play. |
| NO-02 | Daily login streaks or rewards for showing up on a schedule. |
| NO-03 | Loot boxes or any paid randomness. |
| NO-04 | Limited-time events that punish missing them (fear of missing out). |
| NO-05 | Rewards that come from time spent rather than from skill, choice or discovery. Planets that fill up to a limit while the game is open are allowed, because the limit comes from your choices (which planets you hold, free and feed); production with no limit is not (DEC-0064). |
| NO-06 | Anything that runs, decays or expires while the app is closed. |
| NO-07 | Paywalls on progress. |
| NO-08 | Analytics or tracking without the owner's explicit approval ([DEC-0008](DECISIONS.md)). |
| NO-09 | Showing trust or health as numbers during play (numbers live only in the Journal). |
| NO-10 | Copying the Nemesis system's specific mechanics. |

## Success, in the player's words

These are the qualitative targets the phase gates test for.

- "I just wanted to see where the flock would go." (P1, P5)
- "I lost Wren in the second ring and I'm still annoyed at myself." (P2, fair loss)
- "The Clingers love me now. I used to take from them." (P3)
- "My map is mine. I built that line of outposts." (P4)
- "I opened it for two minutes and freed a rock." (no pressure, clear next step)
