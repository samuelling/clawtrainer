# MEGAclaw

A 3D claw-machine simulator for practising, and for seeing how payout logic really works.

Live: https://linglab.org/clawtrainer

- **Physics:** Rapier. The claw head hangs from the gantry on a one-sided "string", so it goes slack on landing. Prongs are jointed and driven by a coil torque ∝ V², and share a plunger linkage. Plush can't deform in a rigid-body engine, so fabric grip is modelled as extra Coulomb friction. It applies only while two or more prongs are pressing (nonzero solver impulse) with the prize's centre of mass between them, re-checked every step, and is capped at μ × squeeze. The fur bed lets prong tips dig 1.5 cm under prizes.
- **VR and stereo:** WebXR immersive-vr (life-size cabinet, stick or pinch-drag, trigger), side-by-side and cross-eyed modes with optional gyro look, and a 3D-glasses (anaglyph) mode: red-cyan colour (Dubois matrices), half-colour or grey, red-blue, green-magenta; adjustable depth, a screen plane at the claw, the pile or the glass, and eye swap.
- **Payout engines:** fair, every-Nth, random-within-cycle, independent draws, profit accumulator, random + guarantee, and adaptive (auto claw power). Counters can reset on the strong play or only when a prize is detected.
- **Sound:** all synthesised with WebAudio: genre music per machine (arcade chiptune, kawaii J-pop, carnival calliope, C-pop, Euro-dance, Vegas lounge, 8-bit gacha, ragtime, dark synthwave; original melodies generated from style rules), voltage-dependent coil hum, motors, chute, arcade ambience, optional announcer; positional in VR.
- **Invisible Hands:** another app, the IH console or MEGA·CV can steer the joystick, insert coins, drop the claw, bump the cabinet, swing the camera and turn the coil volts (or force a payout play); outputs are claw position and depth, coil voltage, payout play, wins and prizes left. Panel in the Machines tab; `?room=<code>` joins a room.
- **Skill × Chance intro:** a first-visit card explaining that most claw machines layer a game of chance (the operator's grip schedule) on top of a game of skill.
- **Back-wall decor and mirror mode:** the neon centrepiece and scattered shapes change with each machine's theme (hearts for kawaii, a starburst for carnival, dice for the casino, a fin for the shark, a UFO, planets and a black hole for the spaceman) and vary every visit. **Mirror** turns the centre circle into a mirror from your camera, face-tracked (the browser's FaceDetector, else MediaPipe's face detector) so your face stays centred; video never leaves the page.
- **Size references:** soda vending machines either side of the cabinet (183 × 99 × 86 cm, invented brands), a 1.8 m spaceman standing beside the cabinet, an arcade stool with a 65 cm seat in front of each cabinet, a 355 ml can on the panel, and the cabinet's dimensions in the Machines tab (toggle).
- **Ranked runs:** ten plays on a machine exactly as it ships (factory settings, operator's fill). Stock and payout luck are seeded from the UTC day and the machine, so everyone gets the same pile and the same strong plays that day. Score is prizes won; ties go to the faster run. Changing the machine, its fill or settings, sending in strangers, or a remote hand touching the coil, gantry or cabinet ends the run unscored. Your best per machine stays in this browser (shown on the machine cards); three-letter initials go on a worldwide board, today and all time.
- **Fill level:** sparse, half, full (one layer) or stuffed (piled), or any level from Tune; the count follows the cabinet's floor area and the prizes' footprint.
- **Placement:** alone, or flush against neighbouring cabinets on the left, right or both sides, which limits how far you can lean and clutters the side view.
- **Cabinet formats:** standard crane; mini crane bank (squat windows stacked two high, thin wire 3-finger claw; neighbours stack too); jumbo crane (giant claw, big but light prizes); UFO bridge (*hashiwatashi*: a box on two bars over a pit, won by nudging, not lifting). Each has its own cabinet size, hole layout and claw scale.
- **Giants:** a walk-in crane (2.1 × 1.8 × 2.3 m) with inflatable beach balls bigger than a child, and the **Human Claw**: a Garden of Delight spaceman strapped face-down on the line, hugging prizes with his own arms. No payout schedule there; his grip tires the longer he holds and a little across back-to-back plays.
- **Prize categories:** plush; keychains (plush on a ball chain and split ring, acrylic charms, rubber ducks); balls and capsules (2-inch and large gacha capsules, bouncy balls, puffer balls, vinyl balls); packs and boxes (trading-card booster packs, blind boxes, boxed figures, the bridge box); lifestyle (candy bags, water bottles). Sizes S to J. Prize art and brands are invented, drawn procedurally in three.js.
- **Machines:** thirteen presets, from an honest crane to "The Shark", including Mini Bank, Card Pack Crane, Jumbo Crane and UFO Bridge, plus a service-menu Tune tab for every knob (cabinet format, claw size, coil strength, prize mix).
- **Odds lab:** a Monte Carlo of the current payout logic. It plots the hazard curve, the gaps between strong plays, and the cost per prize when you wait k plays before stepping in.
- **Explainer:** how the boards decide, with links to the operator manuals.

No build step. `index.html` and `js/` are plain ES modules; three.js and Rapier load from jsDelivr (pinned versions).

## Files
- `js/sim.js`: cabinet, claw, prize spawning, grab sequence, grip model
- `js/payout.js`: payout engines, machine presets, Monte Carlo
- `js/specs.js`: prize shapes (shared by colliders and meshes)
- `js/render.js`: three.js scene
- `js/main.js`: UI, input, stats, lab, ranked runs
- `js/rng.js`: where the luck comes from (Math.random, or two seeded streams during a ranked run)
- `leaderboard/`: the worldwide board, a Cloudflare Worker with one SQLite Durable Object at `megaclaw-board.samuelling.workers.dev`. `rules.js` says what a valid run is (started by the Worker, 10 plays that add up, at least 4 s a play, no longer than the run has existed). Deployed by `.github/workflows/deploy-board.yml` when it changes; needs the `CLOUDFLARE_API_TOKEN` repository secret. Test with `node leaderboard/test.mjs` (add a URL to test a running board; `?board=http://localhost:8787` points the page at a local `wrangler dev`).
