# NEXUS: Beyond the Unknown – Master Plan

Version 0.6, 27 December 2026. Names of people, places and organisations are working names.

## 0. Current direction: a browser game first

Decided 27 December 2026: build with what we already have, without a heavy game engine. This section overrides anything below that mentions Unreal, Epic services, bought art, PostgreSQL or Go. Those sections stay as the option for a larger version later.

| Area | Now |
|---|---|
| Graphics | Three.js in the browser. All models, textures, signs and sound are generated in code |
| Server | One Node program with a built-in SQLite database. It decides money, items, positions and case answers |
| Multiplayer | Up to 16 players per room, on one computer or a local network |
| Sharing | One Docker container, started by a script. Saves live in a Docker volume |
| Setting | A compact Hyderabad with real landmarks and invented people. This replaces the fictional city of Meghapur below |
| Cost and installs | Nothing to buy. Everything lives in this folder on D: |

**Playable now:** the Metro District, HITEC City, the Old City and the off-road hills of Uppal, Case 007 from start to finish, a car and a bike in three random varieties each plus an auto, nine boats on Hussain Sagar, parcel deliveries, the ring road race, 12 hidden tickets, 13 landmark photographs, the garage (paint, tuning, ownership), riding with friends, chat, emoji, rankings, day and night, and rain. There are 17 people to talk to, with captions, a full map with routes, and 8 side jobs of 3 levels each.

**Side jobs and the idea beneath each one.** For the makers only. The game itself never names these.

| Side job | Person | Idea beneath it |
|---|---|---|
| The Untidy Shelf | Venkat | Sorting with the fewest swaps |
| The Matching Pearl | Zubeida | Binary search |
| Lights on the Lake | Yadgiri | Logic gates |
| The Quickest Way | Farhan | Shortest path in a graph |
| One Crate | Latha | The knapsack problem |
| The Obedient Cart | Nikhil | Programs and functions |
| The Lying Lamp | Basheer | Parity checks, then a Hamming code |
| Everybody Waits | Ananya | Breaking a deadlock |

**Before any public release:** check the rules on using the names and likenesses of real buildings, especially Cyber Towers and T-Hub.

**Next, in this order:**
1. Watch 3 to 5 new people play Case 007 and the side jobs, and fix wherever they get stuck.
2. Zone 02, the Neon District, with Case 008 and a clubs-and-business theme.
3. Trading between players, and a player-run cafe.
4. Internet hosting with accounts that work on more than one computer.
5. Event tools and seasons, then the five-key Community Mystery.

**Known limits:** a player's save belongs to one browser. Position checks stop teleporting, but not every kind of cheating. Characters and buildings are stylised, not photorealistic.

### The operation, host and endings (added in v0.4)

One room, one shared operation: ten main tasks, 24 side-job levels, nine fragments. The finale needs 70% of main tasks and 60% of side jobs. Ideas beneath the terminals, never named in the game:

| Task | What it is really about |
|---|---|
| Wake the Console | Command line, logs, service dependencies, ports, spotting an intruder |
| Share the Load | Bin packing, load balancing |
| The Last Timetable | Scheduling, one shared resource |
| Lamps in the Arch | Binary, character codes, XOR masks |
| Three Tanks | Systems of equations, feedback |
| The Changed Receipt | Queries, aggregates, data integrity |
| A Voice in the Static | Signals, frequency, phase, superposition |
| Many Hands | A barrier: nobody continues until all arrive |
| Light for the Old City | Dividing work between people |
| Into the Storm | Taking turns on a limited resource |

Endings: Nine Chairs, One Table (vote to open, all nine fragments, work shared fairly) · The Open City (vote to open) · The Quiet City (shut it down) · The Ninth Chair (keep it; names the top contributor). The top contributor's vote breaks a tie.

In Docker the host is trusted because they hold a private key. Without Docker, it is because they connect from the computer running the server. A public server would need real accounts and encryption first.

**Ideas for later, most useful first:** phone and gamepad controls · reconnect after a dropped connection · hints that cost contribution when a group is stuck · match settings for the host (length, difficulty, teams) · a match summary to save and share · proximity voice chat (needs HTTPS) · a ready-made image so nobody has to build · a Neon District with Case 008.

### Controllers, saves and releases (added in v0.6)

- **Player code.** Five characters, unique per player. It pairs a phone and restores progress in another browser.
- **Phone controller.** The phone sends touches to the server, which passes them straight to that player's computer. The computer still decides what happens, so the phone needs no game data. If the phone goes quiet for two seconds, everything held is let go.
- **Random varieties (v0.4.0 release).** The player's browser picks the variety and the server checks it, so everyone sees the same vehicle and its seat limit holds.
- **Uppal and boats (v0.5.0 release).** Ground height is one shared function, used for drawing, driving and walking. Boats belong to nobody: the server lets one player drive each, keeps them on the water, and returns a player to the promenade when they get out.
- **One input layer.** Phone and gamepad both turn into movement, looking and the keyboard's own keys. New screens work on them without extra code.
- **Matches.** On a network the city stays closed until the host starts. A stop closes it, a crash does not.
- **Save file.** Every database table, compressed, with a checksum. Loading replaces everything in one step, and money must match its history or the file is refused.
- **Rules** are fixed when an operation starts, so changing the settings never disturbs a running one.
- **Releases** carry the game as a ready-made Docker image. The program is not code-signed, which needs a paid certificate.

## 1. What we are building

NEXUS is a third-person, open-world multiplayer mystery game for Windows PC. It is set in **Meghapur**, a fictional Indian metropolis inspired by Hyderabad. Players explore, drive, solve cases, run businesses and compete. No quizzes and no lessons.

**The one-sentence test:** two friends drive across a rainy night bazaar, notice a symbol on a closed theatre, and an hour later open a door under the city that most players never find.

Every feature should support at least one of these:

1. **Noticing pays off.** Looking carefully at the world is the main skill.
2. **Other players matter.** They have clues, services and items you want.
3. **Your route is yours.** The main story never blocks free roaming.

### Decisions

| Question | Plan | Why |
|---|---|---|
| Camera | Third-person, with first-person only when inspecting objects | Suits driving and customisation; close-ups suit clues |
| Graphics | Realistic world and lighting, slightly simplified characters | Realistic faces are costly to make and to render |
| Platform | Windows PC only | One target until the game is proven fun |
| Setting | Fictional city | Freedom of design, no real-location or brand problems |
| Multiplayer | Shared sessions of up to 8 players, also playable solo | Achievable without an MMO backend |
| Emphasis | Balanced, with mystery as the lead | Mystery is what sets the game apart |
| Economy | Everything earned in play; player trading added in Phase 4 | No real-money features in this plan |
| Ambition | Polished vertical slice first, then expand | Proves the game before paying for scale |

### Changes from the original brief

| Original | Change | Reason |
|---|---|---|
| Multiplayer in Phase 4 | Networked from the first day; *online services* come later | Adding replication to finished single-player systems usually means rewriting them |
| Go + PostgreSQL + Redis + WebSockets | One Go service + PostgreSQL | Postgres can handle early leaderboards. Add the others when measurements call for them |
| 5% score for daily engagement | Weekly participation with a low cap | Daily scoring rewards logging in, not skill |
| "Marvel-inspired" collectibles | Original cosmic-science mythology, never described using the Marvel name | Avoids trademark and copyright trouble |
| Six business types | Garage first, then cafe | A garage needs other players and uses the vehicle systems |

## 2. The main constraint: hardware

Checked on this laptop (ASUS TUF A15) on 27 December 2026.

| Item | This machine | Epic's recommendation | Verdict |
|---|---|---|---|
| RAM | 16 GB in one slot, second slot free | 32 GB | Add one 16 GB DDR5-5600 laptop module |
| Video memory | 4 GB (RTX 3050, active) | 8 GB or more | Works only with strict budgets |
| CPU | 6 cores | 12–16 cores for compiling locally | Usable but slow |
| Free space on C: | **1 GB** | – | **Blocks everything; fix first** |
| Free space on D: | 129 GB | – | Enough for one engine version and a lean project |
| Installed | Git, Git LFS, Go, Node, Docker, .NET, GitHub CLI, Visual Studio 2026 Build Tools with C++ | – | Missing: Unreal Engine, Blender |

What follows from this:

- **Performance target:** 1080p with upscaling, at least 30 fps on this laptop, under about 3.2 GB of video memory. If it runs well here, it will run on most gaming PCs.
- **Look:** night, rain, neon and fog. It fits the setting, and it hides limited geometry and texture detail.
- **Do not install the full City Sample project.** It is too large for this disk. Take only selected buildings or vehicles from its separate packs.
- **No engine source build here.** Epic requires one for dedicated servers, so early versions use a player-hosted session instead.
- Unreal's caches must be moved to D:, because they default to C:.
- Unreal must be set to run on the RTX 3050, not the built-in Radeon graphics.
- Avoid running Docker and the Unreal editor together on 16 GB.

**If the hardware can't be improved:** Phase 0 measures whether Unreal is workable. If it isn't, choose between a smaller stylised game in Unreal and a lighter engine *before* building content.

## 3. Story and world

### Premise

In the 1980s a civic research institute, **Directorate Nine**, wired Meghapur with an underground network meant to predict the city's needs. It worked too well. One night the Directorate vanished, its sites were sealed, and the records were altered.

Its engineers left fail-safes: symbols, film reels, misprinted tickets and dead telephone lines. Together these are the **Discovery Protocol**. Someone is now switching the network back on.

The final question is whether to wake it, destroy it or open it to everyone. The player community answers it together.

### Territories

| Zone | Role | How players get in | Story layer |
|---|---|---|---|
| 01 Metro District | Start: bazaar, theatre, garage, cafe, metro line | Open | Something is hidden here |
| 02 Neon District | Wealth, clubs, high-end business, racing | Flyover opens through reputation *or* a case | Who profits from it |
| 03 Forgotten Sector | Sealed labs and tunnels | Found underground, never marked on the map | What was built |
| 04 Frontier Territory | Observatory, hills, research site | Long drive after Zone 03 | Why it was stopped |

### Vertical slice map

One district of about 400 × 400 m, dense rather than large:

- **Old Bazaar:** market lanes, posters, street food
- **Sri Vaikunta Talkies:** the closed theatre, with a full interior
- **Rafiq's Garage:** vehicle shop and first business
- **Irani cafe:** social hub and hint-giver
- **Metro pillars and station front:** numbered landmarks used in puzzles
- **Stepwell:** entrance to the underground archive
- **Ring road:** a loop for driving and time trials

## 4. How the game plays

- **Minute to minute:** move, notice, inspect, act.
- **Each session (30–60 min):** follow a lead or take a job, earn something, spend it, find a new lead.
- **Long term:** close cases, open territories, own a garage, climb a season.

### The Discovery Protocol

A case is a graph of clues, not a straight list. Clues can be found in any sensible order, and important conclusions have at least two routes to them.

| Part | Rule |
|---|---|
| Case board | Records what was found. Players link clues themselves; it never says "go here" |
| Hints | Three levels, given by characters in the world. Hints lower the ranking score, never the reward |
| Solo play | Every story case can be finished alone. Some co-op cases are clearly labelled |
| Fairness | Every answer must be available in the game world, with no outside knowledge needed |
| Spoilers | Codes vary per player or group, so a video shows the method and not the answer |

### Engineering ideas beneath the surface

Players experience these as mechanics. The game never names or explains them.

| In the game | Idea underneath |
|---|---|
| Restore power by switching breakers in a workable order | Dependency ordering |
| Reroute a signal around dead junctions | Graph routing |
| Spot the forged record in a chain of ledgers | Hash chains |
| Work out which corrupted digit is wrong | Error detection |
| Two levers that must not be pulled at the same moment | Race conditions |
| Vault opens with any three of five keys | Threshold secrets |

### Case 007: The Missing Reel

1. **Find the reel.** The shutter is locked, but a live cable leads to a side door. Restoring the breakers in the right order lights the projection booth, where the reel is hidden.
2. **Decode it.** The reel plays four scenes out of order. Cue marks give the true order. The spoken lines, shifted using the show times on a lobby poster, form a phrase.
3. **Find the place.** One scene shows a clock tower, a water tank and a numbered metro pillar. Only one spot in the district lines up all three: the stepwell.
4. **Open the archive.** The door needs the scene order, the symbol and the pillar number. Inside, two levers must be worked in turn; solo players get a slower route.

**Reward:** 2,500 XP, a vehicle skin, a rare ticket, archive access, and a photograph that starts the next case.

### Vehicles

- **Slice:** one car, one motorcycle and one auto-rickshaw, with accessible handling and passenger seats.
- **Customisation:** paint, wheels and simple performance parts.
- **Later:** more classes, and vehicles hidden behind mysteries.

### Activities

- **In the slice:** deliveries and time trials.
- **Next:** photography and mechanic jobs.
- **Later:** live races, treasure hunts and logistics.

### Economy

Currency: **Tokens**. The rules matter more than the numbers:

- Money enters through missions and jobs, and leaves through repairs, parts, rent and fees. Both sides are measured from the first build.
- Repeating the same activity on the same day pays 100%, 50%, 25%, then 10%.
- Businesses earn mainly from serving real players, with small NPC income so an empty session isn't useless.
- Trades use a two-sided confirmation, and the server swaps both items together.
- Rare collectibles have a serial number and ownership history.

### Leaderboard

| Category | Weight |
|---|---|
| Mystery and exploration | 25% |
| Missions, weighted by difficulty | 20% |
| Discovery and collectibles | 15% |
| Business | 15% |
| Collaboration | 10% |
| Competitive activities | 10% |
| Weekly participation, capped | 5% |

Each category is worth up to `100,000 × weight × raw / (raw + K)`. `K` is a typical player's raw score, fixed before the season starts. Early progress counts quickly, and grinding one category gives less and less.

Anti-abuse rules:

- Business score counts *different* customers and limits repeat trade between the same two players.
- Collaboration score requires a recorded contribution, not just being present.
- Ranked results come only from trusted servers or organiser-run events (section 5).

Global and seasonal boards come first, then friends, event and category boards.

## 5. Technical design

### Stack

| Area | Choice | Notes |
|---|---|---|
| Engine | Unreal Engine 5.9, version frozen | Current release and supports Visual Studio 2026. It is only weeks old: take its hotfixes, but skip 5.10+ unless something is needed. Fall back to 5.8 if Phase 0 finds serious bugs |
| Code | C++ for rules and systems, Blueprints for assembly and visuals | C++ is text, so it can be reviewed, compared and AI-assisted |
| Movement | Standard Character Movement component | The newer Mover plugin is still experimental |
| Vehicles | Chaos Vehicles | Network behaviour is tested in Phase 0 |
| Large world | World Partition | Set up in the slice map, really needed from Zone 02 |
| Sessions | Player-hosted, through Epic Online Services | Handles lobbies and connecting players behind home routers |
| Backend | One Go service + PostgreSQL | Accounts, inventory, ledger, case progress, rankings |
| Art tools | Blender, Fab assets | – |
| Source control | Private Git repository + Git LFS | Many asset licences forbid public redistribution |
| Automation | GitHub Actions for the backend and content checks | Unreal builds run locally at first |

Epic ships an **Unreal MCP server** that lets Claude work with the editor. It is experimental, so we will use it for convenience and never depend on it.

### Who is trusted

| Component | Decides |
|---|---|
| Player's game | Input and visuals only |
| Session host | Movement, vehicles, live world state |
| Go backend | Money, items, XP, case answers, rankings |

**Known weakness:** a player-hosted session can be cheated by its host. So:

- Case answers are checked by the backend and are never stored in the game files.
- Every reward is a named event with a unique key, so it can be paid only once.
- Rewards have rate limits and plausibility checks.
- Unranked play accepts the remaining risk. Ranked seasons wait for dedicated servers, which need a stronger build machine or a cloud build.
- Offline events can be ranked earlier, because the organiser runs the host machine.

### Backend essentials

- Money is stored as whole numbers in a double-entry ledger. Balances are never edited directly.
- A trade is one database transaction: everything moves or nothing does.
- Main tables: `players`, `items`, `ledger_entries`, `case_progress`, `reward_events`, `businesses`, `trades`, `season_scores`.

### Content as text

Cases, items, jobs, prices and dialogue live in versioned JSON files that are validated and then imported into Unreal. This makes them reviewable, testable and quick to write with AI help. An automatic check confirms that every case can be completed and that no clue is unreachable.

### Project layout

```
Nexus/
  docs/        plan, game design, decisions
  game/        Unreal project
    Source/NexusGame/      character, interaction, vehicles, UI
    Source/NexusMystery/   case logic, testable without a map
    Source/NexusOnline/    sessions and backend client
  content/     JSON for cases, items, jobs, economy
  backend/     Go service and database migrations
  tools/       validators and import scripts
```

### Testing

- Automated tests for case logic, the ledger, trading and scoring.
- Every gameplay feature is tested with two players and simulated lag before it counts as done.
- A fixed camera route through the district records frame rate and video memory for each milestone.

## 6. Roadmap

Each phase ends at a gate: something playable and a decision. I give no dates, because they depend on your weekly hours and on asset work. Phases 0 and 1 will give us a real pace to estimate from.

### Phase 0: Prove it is feasible
- Free up C:, install the engine on D:, confirm the installed C++ tools can build it, set up the repository.
- Test 1: a lit street scene within the performance target.
- Test 2: two networked players, one driving and one as passenger, with simulated lag.
- Test 3: two PCs on different networks joining through Epic Online Services.

**Gate:** all three work acceptably. If not, change the engine, hardware or scope now.

### Phase 1: Grey-box district
- The full map in plain blocks; character, camera, interaction, car, passenger seat, day/night.

**Gate:** two people enjoy roaming and driving for 15 minutes with no missions.

### Phase 2: The first mystery
- Case system, case board, inventory, hints, save/load, and Case 007 from start to finish.
- Answers are checked by the session host for now. They move to the backend in Phase 3, before any public build.

**Gate:** five people new to the game try it. At least four finish, with hints allowed, and at least three want another case.

### Phase 3: Vertical slice
- Final art, sound, rain and lighting for the district.
- Go backend, currency, XP, deliveries, time trials, garage, and the other two vehicles.

**Gate:** a polished 60–90 minute experience that meets the performance target. This is the showcase.

### Phase 4: Online alpha
- Accounts, friends, groups, trading, the player-run garage, a second and third case, one co-op case, reporting and blocking.

**Gate:** a closed test with 20–50 players, with no duplicated items or lost money.

### Phase 5: Competition and events
- Dedicated servers, ranked seasons, organiser tools, event leaderboards, and the first Community Mystery.

**Gate:** one real event runs from start to finish.

### Phase 6: Expansion
- Zone 02, then 03, then 04, each with its own cases, business type and activity. Start a zone only when players are finishing the previous one.

### Not before Phase 5
Consoles and mobile, voice chat, player housing, secret societies, large player counts, premium currency, crowds with complex AI, and real-money features of any kind.

## 7. Who does what

| Claude | You | Bought or commissioned |
|---|---|---|
| C++ systems, backend, tests, tools | Final say on fun, look and story | Buildings, props, vehicles |
| Case design drafts, dialogue, balancing | Playing builds and reporting how they feel | Character models and animations |
| Editor scripts and grey-box layouts | Editor work that needs eyes and hands | Music, sound, voice acting |
| Performance analysis | Accounts, purchases, licences, recruiting testers | Hero location: the theatre |

The biggest gap is **art**. Code won't make the city look cinematic. Plan to buy a coherent asset set and spend custom work on the theatre, the garage and the vehicles.

Likely spending, in order: RAM upgrade, asset packs, a small backend server (Phase 4), a build machine and game servers (Phase 5). Read the Unreal Engine licence before any commercial release; press coverage says the terms changed with 5.9.

## 8. Main risks

| Risk | Early sign | Response |
|---|---|---|
| Scope grows faster than the game | New features before a gate passes | Park the idea in a backlog until the gate |
| Laptop is too weak | Phase 0 tests miss the target | Add RAM, cut visual features, or change engine |
| Networked driving feels bad | Jitter in Test 2 | Simplify handling, let the driver's PC lead, and check it on the host |
| Art looks mismatched | Assets from many sources | One main asset family, shared materials and lighting |
| Puzzles are too hard or obscure | Testers stop or search online | Redundant clues, better hints, earlier tests |
| Cheating damages rankings | Impossible scores | Rank only trusted servers and events |
| Empty multiplayer world | Few players online together | Solo-complete content, invited sessions, scheduled events |
| Copyright or trademark claims | Recognisable names, lines or logos | Original content only; check the "NEXUS" name before going public |

## 9. Next steps

1. **You:** free at least 20 GB on C:. The largest candidates found:
   - Docker data, 7.9 GB: move it to D: in Docker Desktop's settings
   - Hibernation file, 6.1 GB: goes away if you turn hibernation off
   - Gradle cache, 4.5 GB: can be moved to D:, or cleared and downloaded again
   - Android files, 3.9 GB, and Flutter, 2.4 GB: only if you no longer use them, or move them to D:
   Then add the 16 GB memory module if you can.
2. **You:** create an Epic Games account and install Unreal Engine 5.9 on D:, leaving out mobile and console platforms.
3. **Claude:** set up the repository, layout and Unreal C++ project, with caches moved to D:.
4. **Together:** run the three Phase 0 tests and record the results.
5. **Claude:** write the detailed Case 007 design and the grey-box layout while the engine installs.

## Sources

- [Unreal Engine hardware and software specifications](https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-and-software-specifications-for-unreal-engine)
- [Unreal Engine 5.9 release notes](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes)
- [Setting up dedicated servers](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-dedicated-servers-in-unreal-engine)
- [Epic Online Services multiplayer](https://onlineservices.epicgames.com/multiplayer)
- [City Sample project](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)
- [UE 5.9 licence change, press report](https://www.3dart.it/en/unreal-engine-5-9-ai-agents-canvas-web-new-eula/)
