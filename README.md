# ClawTrainer

A 3D claw-machine simulator for practising, and for seeing how payout logic really works.

Live: https://linglab.org/clawtrainer

- **Physics:** Rapier. The claw head hangs from the gantry on a one-sided "string", so it goes slack on landing. Prongs are jointed and driven by a coil torque ∝ V², and share a plunger linkage. Plush can't deform in a rigid-body engine, so fabric grip is modelled as extra Coulomb friction. It applies only while two or more prongs are pressing (nonzero solver impulse) with the prize's centre of mass between them, re-checked every step, and is capped at μ × squeeze. The fur bed lets prong tips dig 1.5 cm under prizes.
- **VR and stereo:** WebXR immersive-vr (life-size cabinet, stick or pinch-drag, trigger), plus side-by-side, cross-eyed and red-cyan modes with optional gyro look.
- **Payout engines:** fair, every-Nth, random-within-cycle, independent draws, profit accumulator, random + guarantee, and adaptive (auto claw power). Counters can reset on the strong play or only when a prize is detected.
- **Machines:** nine presets, from an honest crane to "The Shark", plus a service-menu Tune tab for every knob.
- **Odds lab:** a Monte Carlo of the current payout logic. It plots the hazard curve, the gaps between strong plays, and the cost per prize when you wait k plays before stepping in.
- **Explainer:** how the boards decide, with links to the operator manuals.

No build step. `index.html` and `js/` are plain ES modules; three.js and Rapier load from jsDelivr (pinned versions).

## Files
- `js/sim.js`: cabinet, claw, prize spawning, grab sequence, grip model
- `js/payout.js`: payout engines, machine presets, Monte Carlo
- `js/specs.js`: prize shapes (shared by colliders and meshes)
- `js/render.js`: three.js scene
- `js/main.js`: UI, input, stats, lab
