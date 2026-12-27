<img src="assets/icon-256.png" alt="" width="96" />

# NEXUS: Beyond the Unknown

A multiplayer 3D mystery game set in a compact Hyderabad: Charminar, Laad Bazaar, Golconda Fort, Chowmahalla Palace, Hussain Sagar with its Buddha, the Durgam Cheruvu cable bridge, Cyber Towers, T-Hub and the hills and cricket stadium of Uppal. Distances are shortened and the models are simplified. The people and the story are invented. It runs in the browser.

## Start a match (Windows)

1. Download the zip from the [latest release](https://github.com/VinayKumarVangala/Nexus/releases/latest) and extract it.
2. Open **`NEXUS.exe`**. It sets up Docker and the game, then shows the links.
3. Send the **share** link to friends on the same Wi-Fi. Keep the **host** link to yourself.
4. In the host page, choose **New game**, **Continue** or **Load game**. Players wait at the gate until you do.

Windows may warn about an unknown publisher, because the program is not signed. Choose *More info*, then *Run anyway*, or open `start-nexus.bat`, which does the same. If you cloned the source, use `start-nexus.bat`.

Up to 16 people share a room; the next person starts a second one. To play while hosting, open `http://localhost:4173` in a second window. More in the [hosting guide](docs/HOSTING.md), including [what to do if friends cannot connect](docs/HOSTING.md#if-friends-cannot-connect).

## Run without Docker

Needs Node 24 or newer. The first time only, run `npm install`. Then use `npm start` to play on this computer, or `npm run host` to let your network in. Open http://localhost:4173 in Chrome or Edge.

**Use the RTX 3050:** Windows Settings > System > Display > Graphics, add your browser, choose High performance, then restart the browser.

## Controls

| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | Move or drive | V | Call a car or bike |
| Mouse | Look | C | Camera |
| Shift | Run | Tab | Case board |
| Space | Jump, or handbrake | L | Rankings |
| E | Use, read, talk | Enter | Chat |
| F | Get in or out, ride along | Esc | Menu: graphics, captions, voices, volume, music |
| M | Full map. Click a place to set a route | B | Emoji and quick phrases |
| 1 to 8 | Send an emoji, or pick an answer | H | Horn |
| O | Operation board: tasks, riddles, contribution | G | First person on foot |

X drops a parcel or abandons a race.

**Off the road:** Uppal Road leads east from the Ring Road to the stadium and a dirt trail over the hills. Orange arrows mark the way and some humps are high enough to jump. Off-road cars and bikes cope best there.

**Boats:** nine are tied up along the Hussain Sagar promenade. Stand by one and press F. Come back to the promenade to get out, and the boat returns to its place.

**Cars and bikes:** everyone has both. Each call brings one of three at random: an off-roader, an SUV or a sports car, or an off-road, sports or city bike. The sports ones are fastest, and the off-road ones hold the road best in rain. Paint and tuning apply to all three.

**Phone as a controller:** join on the computer, then open the same link on your phone. Enter the player code shown at the top right of the computer's screen. The phone has a stick, a look area, a Sprint button you tap to run, and buttons for everything, and becomes a pointer and keyboard when a window is open. Touches go through the game server on your own network, and the phone shows the delay.

**Gamepad:** plug one in and press a button. Left stick moves, right stick looks, triggers drive, A uses or selects, B jumps or closes, X gets in or out, Y calls a vehicle. Some browsers allow gamepads only on `localhost`.

**Dropped connection:** the game rejoins by itself. Your place is kept for 45 seconds.

**Another browser or computer:** enter your player code on the join screen to get your progress back. Anyone who knows your code can do the same, so share it only with your own phone.

**Voices:** characters murmur unless Windows has an Indian English voice. To add one: Windows Settings > Time & language > Speech > Add voices > English (India), then restart the browser. Speech uses only voices installed on your computer.

## The operation

Everyone in a room shares one operation. The finale opens when the group has done 7 of the 10 main tasks (70%) and 15 of the 24 side-job levels (60%). Anyone's work counts, alone or together. The host can choose a short match (5 and 8) or a long one (9 and 20), easy or hard puzzles, and two competing crews.

**Stuck?** Each part of a terminal has two hints. A hint costs a quarter of that part's points, nothing on easy, and more on hard. The ending can be saved as a picture.

- **Seven terminals** are used in first person. Each has three steps, and different people can do different steps.
- **Three team missions**: hold the plates on the cable bridge, carry six power cells to Charminar, charge the ring in the storm. The bridge needs as many people as are playing, up to three.
- **Nine fragments** are hidden behind riddles. The first person to find one earns more.
- **Ranking:** main work, side jobs, fragments and team work add up to your contribution. It decides your place and your share of the final reward.
- **Finale:** everyone meets at Hussain Sagar, tunes a dial each, then votes in secret. There are four endings, listed in `shared/operation.ts`. They depend on the vote, the fragments and how evenly the work was shared.

## Hosting

With Docker, hosting needs the private host link from the start window. Without Docker, only a browser on the PC that runs the game can host. The server refuses everyone else. The host has no body, is never listed and does not score. The join screen tells players that a host may be watching.

| Tool | What it does |
|---|---|
| Drone (1) | WASD to fly, E and Q for height, Shift for speed, drag to look |
| Ghost walk (2) | Walk at street level, through walls |
| Follow (3), Their eyes (4) | Watch one player. Tab moves to the next |
| Danger zones | Choose radius and drain, then click the map or place it under the camera. Players inside lose signal and wake up elsewhere at zero. Work done inside earns half as much again |
| Player cards | Place, activity, signal, points, idle time. Bring here, pause chat, kick for five minutes, ban for the match, switch crew |
| Everyone | Message, time of day, weather, bring all to the lake or camera |
| Match | Start a new operation with other settings, download a save file, end the match and choose whether to save |

## Work on it

| Command | What it does |
|---|---|
| `npm run dev` | Runs from source. Add `?hour=21&rain=1` to the address to fix time and weather |
| `npm test` | Tests the rules, the case, the money and whether every place can be reached |
| `npm run check` | Checks types |
| `npm run icons` | Redraws the icon files from `client/public/icon.svg` |
| `npm run pack` | Builds the release zip into `release/` |

- `shared/` map positions, prices, rewards and scoring
- `server/` the referee: `case007.ts` holds the case, `game.ts` the rules, `store.ts` the database
- `client/src/` the world: `layout.ts` where things stand, `city.ts` how they look, `stage.ts` light and weather, `main.ts` play, `landmarks.ts` the famous places, `talk.ts` everything people say, `jobs.ts` the side-job screens, `map.ts` the map, `audio.ts` sound
- `shared/quests.ts` the side jobs: how each puzzle is made and checked
- `shared/operation.ts`, `server/operation.ts`, `server/terminals.ts` the operation, host tools and terminal puzzles
- `client/src/term.ts` first-person terminals, `ops.ts` their models, `opui.ts` board and endings, `host.ts` the control room
- `client/src/uppal.ts` the hills, trail and stadium of Uppal; their heights are in `shared/world.ts`, so collisions, driving and drawing agree
- `client/src/vehicles.ts` the shapes of the cars, bikes and boats; their speed and grip are in `shared/rules.ts`
- `client/src/pad.ts` the phone controller, `input.ts` what phones and gamepads do in the game, `match.ts` starting and ending, `summary.ts` the picture
- `server/saves.ts` save files, `tools/` the launcher and release tools
- `data/` saved players and operations. Delete it to start over
- `Dockerfile`, `compose.yaml` the container. `start-nexus.bat`, `stop-nexus.bat` the Windows scripts
- `docs/NEXUS_PLAN.md` the plan, `docs/HOSTING.md` the hosting guide, `CHANGELOG.md` what changed
