# SÂN PHỦI · Version history

## v0.38.0 · The goalkeeper keeps closing down a loose dribble

- A dribble that rolls loose is no longer read as a shot. The blue and red keepers keep closing it down instead of waiting on their line for a strike that never came.
- The keeper now starts closing down a carrier when the ball is within 3 units in front of him instead of 4.2, then comes up to 2.5 units off the line instead of 2.05.
- A player who never shoots and only runs the ball in wins less: over 340 simulated matches per level, 3v3 about 72% to 62% on Dễ, 48% to 36% on Vừa and 19% to 21% (no real change) on Khó; 2v2 Vừa 98% to 70%. It still wins too often.
- Saves against struck balls are unchanged.

## v0.37.1 · New share picture and clear end cards

Rules, physics, AI, camera and controls are unchanged.

- The share picture shows the anime street: red 10 shooting at goal under the SÂN PHỦI title. Its address carries the version, so chat apps fetch it again, and it has an image description.
- The page title names the afternoon match.
- With a mouse and keyboard, the challenge and full-time cards no longer cover the mode bar or the score. On windows up to 500 px tall they put the result and the buttons side by side. Touch screens are unchanged.

## v0.37.0 · Lower camera and a worn, sunny pitch

Rules, physics, AI, controls and match results are unchanged.

- The camera sits lower and closer (height 5.4 m, 15.8 m back, fov 42), so players are bigger and faces show. It follows further towards the near side, so a ball on that touchline stays above the radar and key help, and stops 1 m towards the far side, so near players never stand against the lens. In matches it also stops 10.5 m towards either goal line, so the side yards stay small.
- The pitch is worn like a loved neighbourhood one: sandy patches in the goal mouths, at the centre spot and along the busy paths, grass tufts, and larger sun and shade patches.
- Lower houses and one gap open the sky, with big warm clouds behind. Leaves of near-side trees frame the top of the picture.
- A row of hand-painted boards with neighbourhood lines stands at the foot of the far fence, and grass tufts and wild flowers grow along the near edge.
- The two near floodlight towers stand further out, clear of the closer camera at the corners.

## v0.36.0 · Sports-anime players

- Players are redrawn in a sports-anime style: about five heads tall, slim long legs, a real neck, loose sleeves, wide shorts and slim boots.
- New faces with sharp lash lines, tall layered eyes, slanted brows and a pointed chin, in seven expressions.
- Every named player has a new hairstyle of a few large locks with one band of light: swept spikes with a crimson streak (red 10), a high knot and tail with a silver streak (blue 10), bowl, side sweep, crop in a headband, bob, curls and a shaggy cut with teal tips.
- Characters have one crisp step of shadow and a finer ink line. New ready stance, sprint, kick and three goal celebrations. Kick and tackle timing is unchanged.
- The neighbours share the new faces, about four heads tall.
- Keeper saves are unchanged: the joints that drive the contact zones did not move.

## v0.35.0 · Notebook panels and comic effects

Fourth step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI, camera, wording and keys are unchanged.

- Panels look like school things drawn in the street's ink: a wooden chalkboard for the score and radar, torn squared notebook paper for menus and messages, brush-stroke buttons, and end cards marked like a school test with the score circled in red.
- Lettering is Grandstander. Big messages are slanted on a torn brush strip in the team colour. Key help is round dark keys with outlined words.
- The goal splash slams in with speed lines at the screen edge. A goal against droops in blue under gloom lines.
- Shot effects are flat and ink-edged. Hard shots, saves, the post and won tackles throw sharp strokes, and slides raise dust. Reduced motion shows none of them.
- Before kickoff on a wide screen the mode and difficulty bar sits in the top row, clear of the street's banner and signs.

## v0.34.0 · Goalkeeper dives that reach the corner

- Goalkeepers now use an explicit save state machine with preparation, committed low/high dives, landing, ground recovery, holding and distribution. A committed save locks locomotion and always finishes landing and recovery before the next action.
- Dives are posed through the pelvis, spine, arms, legs and head while the root stays upright; the torso capsule follows the animated spine and the glove, forearm, leg, boot and chest proxies follow the same skeleton.
- Shot reading now predicts interception with gravity, bounces, scripted curve, angular spin and Coulomb ground friction in keeper-local coordinates. Standing, low, jump, spread, parry and low/high dive saves are chosen from timed reach, height and ball speed rules.
- Tunable save settings live in `KeeperConfig.ts` and derive from character scale, character height, goal dimensions and ball physics. The `?keeperDebug` overlay shows states, clips, progress, decisions, rejected actions, trajectory, interception and collider volumes, and logs state transitions only when they change.
- Extended the seeded keeper arena to 14 scenarios covering low/high corners both sides, central chest and ground shots, close-range 1v1, parry, unreachable and wide shots, rebounds, repositioning, late contacts and outside-area blocks.

## v0.33.0 · Reading the shot

- Both keepers read shooting angles, cover and loose balls, with difficulty-dependent reactions and committed saves.
- Added bone-driven contact zones, low and high saves, spread blocks, handling outcomes and recovery. Proximity alone no longer takes possession.
- Added outlet selection, animated distribution, a development overlay and a seeded goalkeeper test arena.

## v0.32.0 · Goalkeeper movement and power shots

- Both keepers close down attackers, crouch for low balls, jump for high shots and gather manageable glove contacts. Hard rebounds stay live.
- Keepers carry the ball forward before releasing it. Aim with the arrows and use S for a pass or D for a longer throw.
- Shots charged to at least 65% trigger a shock ring and team-coloured speed lines. Reduced motion suppresses the extra burst.
- The goal net absorbs the ball and stretches around the impact. A team-coloured banner shows the scorer's team and updated score on desktop and touch screens.

## v0.31.0 · A painted neighbourhood

Third step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- The houses are painted in code: yellow and pastel plaster with stains and worn patches, green louvred shutters, folding iron gates, flower grilles, breeze-block vents, house numbers and meters. Balconies, washing, bougainvillea, awnings, old tiled and tin roofs keep their shape.
- A bánh mì cart and a pavement café with low stools, and hand-lettered signs with invented shop names, one big line each.
- Rounded, outlined stools, tables and benches around the pitch, and a near pavement with painted joints, stains and fallen leaves.
- Trees, potted plants, banana plants and areca palms are painted leaf cut-outs.
- Eighteen neighbours in the players' style stand and sit behind the fence. They idle, and hop with raised arms after either side scores.
- A 5v5 kickoff went from about 104 draw calls and 196,000 triangles to about 93 and 180,000.

## v0.30.0 · Players with faces

Second step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- New semi-chibi players: big heads, chunky boots and gloves, seven hairstyles, four skin tones and an ink outline, which the ball has too. A player always looks the same for their team and number.
- Faces follow the match: focused, straining, joy, dismay, pain and blinking.
- Livelier movement: a wind-up and follow-through on kicks and passes, a low slide, a bouncy run, three goal celebrations and a slumped pose for the team that conceded. Action timing is unchanged.
- Each player is one skinned mesh: a 5v5 kickoff went from about 345 draw calls and 227,000 triangles to about 104 and 196,000.

## v0.29.0 · A cartoon afternoon

First step of the visual redesign ([art direction](docs/art-direction.md)). Rules, physics, AI and input are unchanged.

- The night match is now a late afternoon: a warm sun, violet shade and a painted sky with clouds.
- Cel shading for the scenery, players, crowd and ball. The floodlight towers stay, switched off.
- Painted turf with mowing stripes and leaf shade that sways slightly. With reduced motion it stays still.
- Rounder tree crowns, and the crowd wears pastels so the shirts stand out.
- The camera is lower, at the touchline (18 degrees down instead of about 27). It stops short of the near side, so the pitch keeps filling the screen, and the near fence is a low rail.
- Static scenery is merged after loading: a 5v5 kickoff went from 1,579 to about 345 draw calls. Triangles went from 194,000 to about 227,000.

## v0.28.1 · The blue keeper holds a dribbled ball

- In 2v2 to 5v5, the blue keeper now takes a low ball within 0.75 m, whether you are dribbling it or it is rolling slowly, then throws it out. A struck ball is still saved only by contact.
- A sprint with the ball no longer makes the blue keeper dive early. The dive starts once the ball is struck.
- Before, a player who never shot and only ran the ball in won 93, 100 and 87% of 3v3 matches on Dễ, Vừa and Khó. In the same test it now wins about 53, 20 and 9%.
- Some goals of the scripted shooting player were run-ins too, so it now wins less in places: 4v4 Khó about 5% instead of 12%.
- Shooting practice, 1v1, the challenge and the red keeper are unchanged.
- Measured with `check-balance.mjs`. Nobody has played this by hand.

## v0.28.0 · 3v3 matches by touch

- On a touch device, `Đá trận 3v3` in the pause menu or on the challenge end card starts a match. `Chơi 5 cú sút` in the pause menu goes back.
- A stick on the left moves and aims: a light push keeps the ball close, a full push sprints, and up or down aims the shot. Buttons are `Chuyền`, `SÚT`, `Xoạc / Bổng` and `Đổi người`.
- Pausing, full time, a hidden page and a rotated screen let go of the stick and buttons. A hidden page also pauses the match.
- On narrow screens the match camera zooms out to keep more of the pitch in view.
- Portrait works; the first kickoff suggests turning the phone.
- Out of scope for touch: 1v1, 2v2, 4v4, 5v5, shooting practice, through balls, curl and low shots.
- No real phone has been tested. Speed and feel are unknown until one is.

## v0.27.5 · A Khó level that can be won

- Khó in 3v3, 4v4 and 5v5 now closes down the ball with one player instead of two. In 5v5, including the cup final, blue also pushes the ball further ahead when dribbling.
- Blue on Khó runs, reads, shoots and keeps goal as before. Dễ, Vừa, 1v1 and 2v2 are unchanged.
- Tuned with a scripted player in `check-balance.mjs`. Nobody has played these levels by hand.

## v0.27.4 · Pause and messages with a keyboard or a screen reader

- On a computer, opening the pause screen focuses `Tiếp tục`, so Enter resumes. The buttons behind the dialog cannot be reached.
- Choosing a level in the pause screen keeps the focus on it.
- The message area is for goals, restarts and results. The restart seconds, key hints and power bar are no longer part of it.
- Desktop buttons show an outline when focused from the keyboard.
- Touch screens are unchanged.

## v0.27.3 · Whole matches in the tests

Apart from the fix below, the game plays as it did.

- The ball rules (goals, restarts, touches, the red keeper’s hold and the missed-shot timer) moved from the `Football` component to `src/game/systems/BallStep.ts`, unchanged.
- `match-sim.mjs` plays whole matches without a browser, with goal posts, both keepers and their gloves, a scripted red player and a fixed seed.
- `check-duel.mjs` now plays every team size at every level to full time, and checks kickoffs, late restarts, the keeper’s hold and the challenge through the real ball rules.
- Fixed: after switching between the cup and 5v5, a teammate could be taken for you, and your kickoff was whistled as a second touch.

## v0.27.2 · Passes reach the ringed teammate

- A high pass (A) in open play is weighted to the ringed teammate, who runs to where it comes down. Before, it always flew about 12 m.
- On a red kick-in or corner, the arrows choose who is ringed, and S, A and W pass to that teammate. D still follows the arrows.
- A short high pass is slower than before, so blue can cut it out more easily.
- 1v1, 2v2, the challenge and blue's passes are unchanged.

## v0.27.1 · No model rebuilds during play

- A player model is built once per team and shirt number. Switching to a teammate no longer rebuilds two models in the middle of play.
- Face parts, hair locks, elbows and knees use coarser spheres: a player has at most 7,366 triangles, down from 14,710.
- Players look the same at the camera distance of the game.

## v0.27.0 · The neighbourhood cup

- `Giải khu phố` is a run of three 5v5 matches against Hẻm 47 FC (easy), Cà Phê Cóc FC (normal) and Xưởng Gỗ FC (hard). A win moves on, a loss repeats the match, and winning all three makes you champion.
- A cup match that is level at 0:00 goes on until the next goal. Ordinary matches still end as draws.
- The next match is saved in the browser at full time, so a reload keeps your wins.
- The cup sets the opponent's level and leaves your own difficulty choice unchanged.
- The cup needs a keyboard, so touch devices do not offer it.

## v0.26.0 · Small goals in 1v1

- 1v1 is now `1v1 gôn tôm`, with goals 1.6 m wide and 1.2 m high.
- In 1v1 the shot goes where the player faces. Nothing corrects the aim, and keys 1, 2 and 3 do not matter there.
- Blue aims at the small posts.
- Kicking off with D in 1v1 is a short tap, because the goal is empty.
- Other modes are unchanged.

## v0.25.0 · Challenge a friend

- After a perfect 10 the five-shot challenge goes on until the first shot that misses the marked corner. The keeper gets better with each bonus shot.
- On a touch screen, the good power range on the bar is narrower during bonus shots.
- `THÁCH BẠN BÈ` on the end card shares a link with your score. If the browser cannot share, the link is copied, or shown so you can copy it by hand.
- A friend's link opens the challenge with their score as the target. The end card says who won, and `Thử lại` keeps the target.
- The challenge now uses normal shots only and the same keeper at every difficulty level, so scores can be compared. Curl (Z + D) and low shots (D twice) still work in matches and shooting practice.
- The best score can go above 10. It is saved during the bonus run too.
- Links to the game show a title, a description and a picture.

## v0.24.0 · The five-shot challenge by touch

- On a touch device the game opens in the five-shot challenge. Tap `Trái`, `Giữa` or `Phải` to aim, then hold `SÚT` and release to shoot.
- The touch screen marks the corner to aim for, shows the good power range and says when a shot was too soft or too hard. The end card announces a new record.
- If the phone interrupts a touch or hides the page, the shot is dropped and the attempt is not used.
- On narrow screens the challenge camera zooms out until the player, the ball and both posts fit.
- The page shows `Đang vào sân…` until the pitch is drawn. If the game cannot load, the browser has no 3D or the graphics stop, it says so and offers a reload.
- Sound resumes after a phone call or another interruption.
- Add `?fps` to the address to show the median and 95th percentile frame time.
- Matches and shooting practice still need a keyboard. Touch was not tested on real phones for this entry.

## v0.23.0 · Three real difficulty levels

- Blue is faster at every level and runs to where the ball is going. Before, a sprinting player could simply outrun it.
- **Dễ** forgives mistakes, **Vừa** is a contest, and on **Khó** two blue players close down the ball together.
- Blue is harder to read: it varies when it shoots, which corner it picks, who it passes to and when it dribbles. Every level now looks for open space.
- In 1v1, blue chases faster and shoots from further out, because there is no goalkeeper.
- Red teammates also run faster. They play the same at every level.
- After you win a tackle, no other player can take the ball for 0.8 seconds. Before, a second opponent could take it at once.
- The blue keeper no longer throws to a teammate inside its own area, which could be retaken for ever.

## v0.22.0 · Defending restarts and match presentation

- Move with the arrow keys while the opposition prepares a kickoff, kick-in or corner. The player stays outside the required distance.
- Hold S, A or W on kick-ins and corners to charge a pass. Release the key to play the ball. The HUD shows the power and highlights a teammate.
- Smoothed diagonal acceleration, turns and transitions between running animations. The camera looks ahead on passes.
- Added a pitch radar, a marker above the selected player, turf texture, new player details and animated spectators.
- Added a five-shot challenge with alternating targets, two points for a goal on the correct side, one for other goals and a local best score.
- Added a post impact sound, net movement and team celebrations after goals.
- Enabled mode and difficulty selection from the pause screen and after the final whistle.
- Aligned the centre circle and penalty markings with the match rules.

## v0.21.0 · Shot power, through balls and set pieces

- Hold E to sprint. Press W to play a through ball ahead of a teammate.
- Shots automatically target the opposing goal. Hold D to control power and height. Hold Z with D for curl or tap D twice for a low drive.
- Ground passes travel faster. Hold S to adjust the strength of a kick-in or corner while teammates run into space and defenders mark them.
- The whole ball must clear the outer edge of the line. A rebound off the post stays in play, and contact with the home keeper's body no longer triggers a throw.

## v0.20.0 · Arrow controls, charged passes and shot assistance

- Move and aim with the arrow keys. Press Q without the ball to switch to the teammate marked by the white ring.
- Hold S to charge a ground pass and release to play it. Hold D and release to shoot. The HUD shows the power of the selected action.
- Press A to loft a pass when in possession or slide tackle when defending.
- Aim near the goal to get assistance based on the space between the posts. Use 1, 2 or 3 to target the left side, centre or right side. Shots away from goal keep their chosen direction.
- Added Vercel configuration for the static Vite build.

## v0.19.2 · Project roadmap

- Added a Vietnamese [roadmap](ROADMAP.md) with priorities, reproduction steps and acceptance criteria for pitch markings, match rules, controls and browser performance.
- Linked the roadmap and local startup instructions from the README. This release updates documentation and version metadata.

## v0.19.1 · Continuous integration

- GitHub now runs lint, the build and `check-duel.mjs` on every pull request.

## v0.19.0 · Full-time summary

- The full-time card shows shots and possession for both teams, and how many tackles red won.

## v0.18.0 · Accident protection

- Leaving the game window pauses the match.
- Changing the mode during a match asks first, because it starts again from 0 – 0.
- Pressing R in open play gives the kickoff to blue. Before, red always got it, so R could rescue a lost ball.

## v0.17.0 · Whistle reasons

- When the referee stops play, the message now says why: over 4 seconds, a second touch, a goal that does not count, or a throw touched inside the area.
- Restart hints offer a shot only where a direct goal counts, and mention passing only when there is a teammate to pass to.
- The controls list hides Q and X where they do nothing.

## v0.16.0 · Teammate marker

- With the ball, a blue ring shows which teammate E will pass to. Without it, a white ring shows which teammate X will switch to.

## v0.15.0 · Smarter blue team

- On Normal, blue now dribbles around red players and passes through open gaps, as it already did on Hard.
- On Normal and Hard, a blue defender under pressure clears the ball up the wing instead of losing it in front of goal.
- At every level, a spare blue player stands between the ball and the goal when red attacks.
- In simulated 5v5 matches on Normal, a simple scripted player now wins by about 6 goals instead of 15.

## v0.14.1 · Match fixes

- A ball wedged on top of players now bounces clear. Before, nobody could reach it and the match stood still while the clock ran.
- In 2v2, a restart is a short tap and the taker may play on, as in 1v1. Before, every restart gave the ball away.
- Bots no longer foul themselves by touching their own restart twice.
- Pressing X repeatedly no longer stops blue from playing.
- The controlled player keeps its running animation after a switch.
- A kickoff that brushes its own taker is no longer a foul, and hiding the browser tab no longer uses up the 4-second limit.
- Space can press a focused button.

## v0.14.0 · Pause and how to play

- Press P or Escape, or use the button in the bottom right corner, to pause. The match resumes exactly where it stopped.
- The pause screen lists every control and the house rules in Vietnamese.
- Keys pressed while paused are ignored on return. There is nothing to pause after full time.

## v0.13.0 · Manual player switching

- Press X without the ball to control the teammate nearest the ball. The player you leave becomes a bot in the same place.
- X does nothing while you control the ball, during a restart, or in the middle of a tackle or shot.

## v0.12.0 · Difficulty levels

- Choose Easy, Normal or Hard next to the mode buttons. The change takes effect at once and keeps the score.
- Difficulty changes only the blue team: running speed, stealing distance, shooting and the keeper. Normal plays as before.
- On Hard, blue also dribbles around red players and passes through open gaps.
- `Squad.ts` is split: `SquadRestarts.ts` handles restarts and `Squad.ts` keeps the AI.

## v0.11.1 · Keeper throws and 1v1 restarts

- Keepers now throw over nearby players. Before, running at the blue keeper blocked every throw, and the throw was retaken for ever.
- The blue keeper aims at the teammate with the most space instead of straight down the middle.
- In 1v1, a restart is a short tap and the taker may play the ball again. Before, every restart gave the ball to the opponent.

## v0.11.0 · Sound

- Kicks, saves, goals, restarts and full time now have sound. The cheer for a red goal differs from the groan for a blue goal.
- A sound button in the bottom right corner turns sound off and on. The browser remembers the choice.
- All sounds are synthesised, so there are no audio files. The match emits events and `Sound.ts` listens to them.

## v0.10.0 · Working tackle

- Press Q to slide in the direction you face. A slide that reaches a low ball in front of you wins it, and nearby opponents cannot take it back for 0.8 seconds.
- A missed tackle leaves you on the ground for the rest of its 0.85 seconds. You cannot steer or cancel a slide.
- Q does nothing while you control the ball.
- Player, ball, AI and match rules now run in one fixed order each frame, and every kick, pass, restart and tackle goes through one function.

## v0.9.0 · Match clock, full time and rematch

- Matches from 1v1 to 5v5 last 3 minutes. The clock runs only while the ball is in play and stops for restarts and goal celebrations.
- At full time, play stops and the HUD shows the final score and the winner, or a draw. Press R or the rematch button to start again from 0–0.
- During a match, R still restarts play from the centre and keeps the score and the clock.
- Shooting practice has no clock.

## v0.8.1 · Separate match rules

- Match state, the score and restarts now live in `src/game/systems/Match.ts`, which replaces `Duel.ts`. Gameplay is unchanged.
- Added the architecture document at `docs/architecture.md`.
- `check-duel.mjs` now also checks the transitions between match phases.
- Translated the changelog and code comments into English. In-game text stays in Vietnamese.

## v0.8.0 · Centre kickoffs and ball trails

- From 1v1 to 5v5, the Red team kicks off from the centre spot at the start of a match. After a goal, the team that conceded kicks off. Opponents stand at least 3 m from the centre. Under a house rule, press E to pass back towards your own half by default, WASD to change direction or Space to shoot. A kickoff can score directly.
- Passes leave a short blue trail and shots a longer yellow-orange one. The effect follows the ball's path and does not change the physics.
- Shooting practice keeps its original starting point.

## v0.7.0 · Kick-ins, receiving and shot assistance

- In a match, a ball that fully crosses a sideline is placed where it went out, for the team that did not touch it last. The goal lines have corners and goal clearances. Aim with WASD, then press E or Space to put the ball in play.
- Following the [1998 VFF five-a-side rules](https://vff.org.vn/luat-van-ban/luat-bong-da-5-nguoi-do-uy-ban-the-duc-the-thao-ban-hanh/), a team that takes longer than 4 seconds over a kick-in loses it, and opponents must stay 5 m away. A direct kick-in does not count as a goal. A corner can score directly. A second touch before another player touches the ball gives away an indirect free kick.
- Control switches automatically when a red teammate receives the ball. The HUD shows the shirt number. When the home goalkeeper holds the ball, you choose where to release it.
- Light aim assistance applies within 20° of the direction of the goal. Sideways and backward shots remain free.

## v0.6.0 · Team sizes and matches against AI

- Choose 1v1, 2v2, 3v3, 4v4 or 5v5 on the pitch. Changing mode resets the score. Shooting practice keeps the goalkeeper drill from v0.5.0.
- 1v1 has two outfield players. From 2v2 up, each side has one goalkeeper and the rest are outfield players.
- You control red number 10 and attack to the right. Teammates make runs and receive passes with E. The blue team presses, passes and shoots at the left goal.
- Goals count at both ends. In a match, a rebound off the goalkeeper stays in play.

## v0.5.0 · Dribbling, free shooting and a ball-following camera

### Changes since v0.4.0

- **Dribbling** — The ball stays closer to the feet on turns and slows down when you release the keys. Hold **Z** for close control or **Shift** to push the ball further ahead while sprinting.
- **Free shooting** — The ball follows the WASD direction at the moment you release **Space**, or the direction the player faces when standing still. Previously, shots always went towards the opponent's goal. Keys **1 / 2 / 3** now adjust the shot 6° left, straight or 6° right of the shot direction. A yellow arrow shows the ball's direction before the shot.
- **Ball-following camera** — The view is closer and keeps the horizon steady. The camera zooms in by almost 10% when the player and goalkeeper both close in on the ball, and zooms out by 12% when a pass travels at least 3.5 m and by 17% on a shot. Speed limits and hold times reduce constant changes of framing.
- **Visibility** — The part of the ball hidden behind players or scenery appears as a faded ball.
- **Ends of the pitch** — Added walkways, planters, wooden benches and tea tables with parasols outside the fence. Static details share one mesh and one material.

### Testing

Run `node check-duel.mjs` to check 9 goalkeeper duels, 8 shot directions, 12 dribbling cases and camera motion at a simulated 20, 30, 60 and 120 FPS.

This version is still a 1-on-1 practice mode against a goalkeeper.
