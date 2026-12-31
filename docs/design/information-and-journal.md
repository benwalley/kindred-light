---
title: Seeing information and the Journal
status: approved
owner: Project owner
last_updated: 2026-12-31
decisions: [DEC-0035, DEC-0114, DEC-0125, DEC-0126, DEC-0127, DEC-0129, DEC-0134, DEC-0147, DEC-0148, DEC-0154]
---

# Seeing information

Play shows no numbers or panels. Information comes in three layers, each deeper than the last: a long press for a quick look, zoom all the way out for the map, and open the Journal for every detail down to a single spark.

## Gestures for information

| Gesture | What you see |
|---|---|
| Long press on a group or spark | Time nearly freezes and the group spreads out. Species show as shapes, light as brightness, veterans show their names. Tap a spark for its page. |
| Long press on a planet | A small glowing card: who lives there, how they feel about you, hearth brightness, what they need, and one line of your history with them. |
| Pinch zoom all the way out | The map: lit regions, outposts and light lines, each settlement's mood, rivals, and unfinished business. Tap anything for its card. Zooming is smooth, so the map is just the world seen from far away (CTL-17). Only where you have been shows; the rest is dark (WLD-14, DEC-0114). The map keeps the world's own look, and marks carry a short word (Home, You, a group's name, Half full, Waiting); there is no map button, only the pinch (UI-020, DEC-0125). **Built in PH4.6** (DEC-0126): marks for home, your groups, lit beacons, beacons started ("Half full") and sparks waiting; a tap opens a card in words with Show, Send here (in Send), Select (a group) or Back to you; Back to you also sits top right on the map. Rivals, joiners and veterans get marks as their phases build them. |

> **Changed:** pinching in used to open these views. Pinch is now zoom, and the quick looks moved to a long press (DEC-0035).

## The Journal button

One small, faint glyph sits in the top corner at about 40% opacity, with a 44 px touch area. It glows softly when something new is worth seeing (a new species met, a veteran's new story), never with a number badge. Tapping it pauses the game: the world freezes and dims behind a glass panel. Here, and only here, numbers appear. The Journal opens as a glass sheet from the bottom with a row of tabs, on the page you last used; only pages that are built show, the rest arrive with their phases (UI-020, DEC-0125). Built in PH4.6 (DEC-0126); until species and veterans bring their own news, the glyph glows when a beacon is lit or home is settled.

| Page | What it shows | Built in |
|---|---|---|
| World | How far you have come: time played, sparks, groups, the farthest ring, home, beacons lit, a beacon half full, motes gathered, each place with "Show on map". | PH4 |
| Flock | Total followers, split by species as a row of colored dots; total and average light; how many sparks your home can support; your veterans; how many are hurt and how badly. Tap a species to list all its members. | PH7 |
| A single spark | Every spark has a generated name. Its page shows species, light, toughness, how long it has been with you, where it joined, and counts of notable moments. Veterans add their written history. Actions: mark as a favorite (its trail glows so you can spot it in play) or make it an outpost keeper. | PH7 |
| Colonies | Every settlement and outpost you know, sortable by distance, mood or need. | PH6 |
| A single colony | Species, population, hearth light, trust shown as a word (Grateful, Friendly, Wary, Afraid, Rival) with its warmth glyph, its kin, what it needs, and a timeline of everything you did there (freed, gifts, takes). Outposts add growth, keeper and Gloom pressure. "Show on map" jumps to it. | PH6 (outposts PH7) |
| Species | Every species you have met: traits, toughness, where they live, and your reputation with their kin. Species you haven't met show as silhouettes. | PH6 |
| Memory | The memory sky as a list: lost veterans, when and where they went out, and their stories. | PH7 |
| Settings | Feel settings, quality, sound, and accessibility options. As built in PH4.6 (DEC-0126): **Graphics** (Auto, or a tier held on this phone), **Motion** (as my phone, Less, Full) and **Your world** (when it was last saved, the home screen hint, Hold to start a new world, the old one kept as a backup). | PH4 (grows each phase) |

## Rules

| ID | Rule |
|---|---|
| INF-01 | The Journal is HTML and CSS over the paused canvas, so it costs nothing while you play. |
| INF-02 | Play itself never shows numbers; the Journal is where you go to study (NO-09). |
| INF-03 | Every row in the Journal links to the thing itself: a spark to its page, a colony to the map. |
| INF-04 | The Journal glyph never shows a count badge, only a soft glow. When the Gloom comes for a planet you hold it turns red and beats like a heart until you open it, and stays red until the attack is over; the World page says what is happening (GLM-37, DEC-0147, DEC-0148). *Built PH5.5 (DEC-0154)*, as UI-026 rev 3: the World page starts with Now, "Shades are in Home's light" or "The Gloom is attacking Home" with Go there, how many are on it and guarding it, and what to do; after, Lately says "Home held against the Gloom" or "The Gloom took Home" with Show, and the glyph glows gold. A taken home shows as "Home, taken" in Places. Other planets you hold are "your planet". |
| INF-05 | Opening the Journal pauses the simulation completely. |
| INF-06 | The Journal is fully usable with screen readers and system text size (see [accessibility.md](accessibility.md)). |
| INF-08 | A **Stores** page (DEC-0127, PH4.7) lists the crystals you hold, where each one is set, and what your swarm has from them; it appears once glowing rocks are built (DEC-0125). *Built PH4.7 (DEC-0129)*: In your stores, Set in Home, What your swarm has (each value without crystals → with them) and Home's limit and budding. A crystal found makes the glyph glow (INF-04). |
| INF-07 | The map shows "unfinished business" markers: a Gloom planet you passed, a half-full beacon, a rival you could win back, joiners waiting, a veteran one moment from a new story line. |

## Future extensions

Photo mode from the close look at a group ([EP-014](../roadmap/backlog.md)), memory sky constellations ([EP-018](../roadmap/backlog.md)), Journal milestones ([EP-027](../roadmap/backlog.md)).
