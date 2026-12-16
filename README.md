[![Rosso Corsa — F40 time attack](docs/banner.webp)](https://rosso-corsa.benclawbot.chatgpt.site/)

# Rosso Corsa

**[Play in your browser](https://rosso-corsa.benclawbot.chatgpt.site/)** · Single-player time attack · Desktop and touch

Take an F40-inspired, twin-turbo V8 through four original circuits. Cross the line to start the clock, keep your lap clean, then chase the ghost of your best run.

## Pick a circuit

| Circuit | Length | What to expect |
| --- | ---: | --- |
| **Colli Rossi** · Tuscany | 3.60 km | A fast main straight, sweeping turns and a tightening double apex. Watch the grass on exit. |
| **Lago Bianco** · Swiss Alps | 3.09 km | Lakeside sprints, tight hairpins and gravel runoff. Brake before turning in. |
| **Porto Azzurro** · Italian Riviera | 3.51 km | Sea-cliff sweepers, an inland hairpin and a harbour sprint. |
| **Forêt de Spa** · Belgian Ardennes | 3.79 km | A wooded climb, two descending hairpins and a blind S. |

All four layouts are fictional. Forêt de Spa is not a recreation of Spa-Francorchamps. For a first run, try **Colli Rossi → Assisted → Automatic**. Assisted enables ABS and traction control. Sport keeps traction control but removes ABS. Unassisted switches off both.

Select **Start time attack**. Running too far beyond the kerbs invalidates the current lap. Recover returns you to a nearby point on the circuit. Best times and ghost samples stay in this browser, separately for each circuit, driver-aid setting and transmission. Clearing site data removes them. If the browser cannot save a new best, a session-only warning appears. A damaged ghost is ignored without dropping the lap time.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or ← / → | Left / right buttons or Tilt |
| Accelerate | W or ↑ | Gas |
| Brake | S, ↓ or Space | Brake |
| Reverse at low speed | Hold X | From rest, release both pedals, then hold Brake again for 0.6 s until it says REVERSE |
| Downshift / upshift in manual | Q / E | − / + |
| Cycle chase, cockpit, bumper and rear three-quarter views | C | Camera |
| Recover to the nearby circuit | R | Recover |
| Restart the run | Shift+R | Pause → Restart |
| Pause / resume | Esc | Pause / Resume |

On a phone, rotate to landscape first. To steer by tilt, hold the device in your neutral driving position, tap **Tilt** and allow motion access if prompted. The first sensor reading sets the centre. Steering buttons still work if your browser blocks motion access.

## Under the bodywork

- **Vehicle:** An original 3D model built in JavaScript from hand-shaped body sections, with clearcoat paint and moving wheels. The Ferrari F40 was the visual reference.
- **Handling:** A 120 Hz simulation loop drives a planar two-axle model with a five-speed gearbox, rear-wheel drive, boost lag, load transfer and combined braking and cornering grip. Surface changes affect traction and rolling resistance. Parameters are estimates, not manufacturer telemetry.
- **Audio:** Web Audio synthesizes engine pulses, turbo spool, shift transients and tire noise as you drive. These are not recordings of a real F40.

## Run locally

From the repository root, serve the static files with Python 3:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8080/>. No build or dependency installation is needed. For deployment, serve the contents of `dist/` over HTTPS. Opening the HTML file directly can block module loading and audio worklets.

Run the tests with a recent Node.js release (tested with Node 24):

```sh
npm test
```

The suite covers vehicle dynamics, sound synthesis, car geometry and simulated laps of both courses. It does not measure frame rates or verify device sensors.

## Browser support

Use a current browser with hardware acceleration and **WebGL 2** for the full Three.js scene and visible ghost. If the 3D renderer cannot start, **Compatibility graphics** uses a simpler Canvas 2D road and car view with the same driving simulation, but no visible ghost. Performance varies by device. Sound starts after interaction; tilt, fullscreen and vibration depend on browser support and permissions.

## Credits

- [Three.js](https://threejs.org/) is bundled under the [MIT license](dist/vendor/LICENSE-three.txt).
- [Asphalt 01](https://polyhaven.com/a/asphalt_01) and [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) diffuse maps are from Poly Haven under [CC0](https://polyhaven.com/license). See [texture credits](dist/track-credits.txt).

Rosso Corsa is an independent project, not affiliated with or endorsed by Ferrari.

## Realism update

- Photographic HDR sky lighting and reflections from [Poly Haven](dist/light/credits.txt), plus softer contact shadows.
- Revised F40 body profiles, lens and alloy detail, cockpit finishes, and paint response.
- Layered asphalt with rubber and aggregate, weathered kerbs, textured vegetation and rocks, updated pit scenery, and an Alpine lake surface. See [track texture credits](dist/track-credits.txt).
- Subtle pitch and roll follow chassis loading; high slip leaves rubber and loose surfaces raise dust on desktop.
- **Graphics → Auto** adjusts rendering resolution during a run. **High** and **Balanced** keep fixed resolution targets. Compatibility mode carries the same physics but not the full visual effects.

## Reference rebuild and driving assists

[Live paddock scene](docs/views/f40-paddock.jpg) · [Colli Rossi chase](docs/views/colli-rossi-chase.jpg) · [Lago Bianco cockpit](docs/views/lago-bianco-cockpit.jpg). These are offscreen renders of the game's own 3D scene at 844×390, not phone screenshots or standalone Blender renders.

- **Inspect F40** opens the live paddock. Drag to orbit without the menu over the car. The F40 mesh, dashboard, wheel and gloves are modeled for the game, not copied from the reference photo.
- Both tracks use photographic horizons and revised daylight, road surfaces and barriers. Lago Bianco has a photographic panorama and a rebuilt lake. [Paddock materials](dist/paddock/credits.txt) · [Track and panorama credits](dist/track-credits.txt).
- **Assisted** smooths digital steering and pedals and reduces entry speed when the next bend is too tight. It never steers for you. **Sport** eases digital inputs; **Unassisted** keeps the original input behavior. **Recover** puts the car back on the nearby circuit. A recovered timed lap is invalidated. **HUD** hides telemetry while leaving controls accessible.
- [Reproduce the offscreen render checks](tests/visual/README.md).

## Build 04: chase-view assets

The F40 has real recesses behind the side intakes, transparent engine glass, and a modeled engine bay. Both tracks now use eleven Blender-baked [CC0 vegetation views](dist/track-credits.txt), clustered and seated to terrain. The finish pass adds anti-aliasing and depth-based contact shading; wheel shadows use the individual tire locations. Balanced graphics omits the more costly occlusion effect.

[Colli Rossi chase capture](docs/views/build04-toscana-chase.jpg) · [Lago Bianco chase capture](docs/views/build04-alpi-chase.jpg). These come directly from the scene at 1012×468 on the offscreen phone profile. They are not Android screenshots or external renders. [Repeat the visual checks](tests/visual/README.md).

## Build 05: F40, circuits and controls

The opening screen uses new [Image Gen F40 artwork](dist/menu-f40.webp). It is a static cover, not footage from the game. **Inspect F40** still opens the interactive 3D paddock where WebGL 2 is supported.

- Reworked F40 body panels, rear lights, engine-bay details and cockpit. The graphics from the chase, cockpit and paddock still come from the live renderer.
- Both circuits now have driven elevation changes and banked corners. Terrain and roadside detail follow the grade; the vehicle feels the slopes as well as displaying them.
- New vehicle self-shadows and contact lighting improve grounding without changing the lighting into a weather effect.
- More progressive assisted steering, touch slides between controls, corrected screen-relative tilt calibration, and full-car guardrail checks. Pause separates **Resume** from **Restart**; setup preferences stay on this device and existing lap records are preserved.
- The synthesized V8 now reacts to load and shifts with distinct exhaust pulses, turbo relief, and cabin sound. Different surfaces have different tire and road sound. It is not a recording of a real car. [Hear a 10-second game launch](docs/audio/build05-launch.mp3).

Run `npm test` for automated checks. The [offscreen QA instructions](tests/visual/README.md) also cover direct WebGL scenes and full timed laps with scripted controls. Physical phone frame rates and motion sensors require an on-device test.

Actual game captures: [F40 inspection](docs/views/build05-f40-paddock.jpg) · [Alpine chase](docs/views/build05-alpi-chase.jpg) · [Tuscany cockpit](docs/views/build05-toscana-cockpit.jpg). All three are direct offscreen WebGL buffers at 1012×468. The release passed 61 automated tests, a timed scripted lap on each circuit, and 26 phone-size and desktop-size native renderer checks with no GL errors.

## Build 06: four circuits, calmer cockpit and direct pedals

- **Porto Azzurro** adds coastal sweepers, cliffs and a harbour straight. **Forêt de Spa** adds a forest climb, descending hairpins and a blind S. Both are original layouts. Colli Rossi and Lago Bianco also gain new details outside their existing racing lines.
- First-person camera no longer bounces continuously at speed or zooms with speed. It still follows the road grade and gives a small impact cue. The new closed driver sleeves bend with the wheel instead of exposing the ends of the arms.
- On touch, Gas and Brake are farther apart and act as independent targets. A finger sliding off a pedal releases it; it cannot switch directly to the other pedal. You can still steer and accelerate together. Deliberate braking takes priority.
- **Auto-brake for corners** is now opt-in. The other driver aids, including ABS and traction control where available, still work. The previous aided lap times and ghosts remain in their original profile; direct-control laps use a separate best-time record.
- The engine sound uses updated torque and intake response, shift transients, turbo release and a different cockpit/exterior mix, with kerb and circuit acoustics. Audio is still synthesized, not an F40 recording.

[Listen to the 10-second Build 06 sound check](docs/audio/build06-launch.mp3). It starts outside the car, moves to the cockpit, then returns to chase.

Direct game captures: [Colli Rossi](docs/views/build06-colli-rossi.jpg) · [Lago Bianco](docs/views/build06-lago-bianco.jpg) · [Porto Azzurro](docs/views/build06-porto-azzurro.jpg) · [Forêt de Spa](docs/views/build06-foret-de-spa.jpg) · [Cockpit at full lock](docs/views/build06-cockpit.jpg).

Validated with 105 automated tests, a scripted full lap on each course, cockpit checks at 30/60/120 Hz and 38 native WebGL views at phone and desktop sizes. Physical phone performance was not measured. Both new routes and all capture directions are described in [the QA notes](tests/visual/README.md).

## Build 07: chase framing and tilt diagnostics

The Chase and Rear ¾ cameras now move with the car’s position and smooth only the relative heading. The old world-space spring made the camera trail farther behind at speed. Speed-dependent lens widening is now subtle, with compensation for ultrawide phone viewports. The cockpit, bumper, handling and track layout are unchanged.

Visual references: [Gran Turismo 7’s official chase screenshot](https://www.gran-turismo.com/images/c/i1fcZCVGbX9ITuB.jpg) and [Feral Interactive’s GRID Autosport Android listing](https://play.google.com/store/apps/details?id=com.feralinteractive.gridas). The screenshots informed framing; none of their assets are included in Rosso Corsa.

[Build 06 vs Build 07, actual game renderer](docs/views/build07-chase-comparison.jpg): before on the left; 58 km/h on top, 240 km/h below. Same simulated position on Forêt de Spa and the same 1940 × 690 drawable viewport. Straight-line projection tests measured about **16%** width at 58 km/h and **15.4%** at 240 km/h, versus **9.6%** and **4.3%** before. The slower earlier actual Android screenshot was about 8–9% wide on a corner, not the same controlled test.

On phones, Tilt now distinguishes calibration, permission denial and unavailable motion data. Touch steering still works when sensors are blocked. GrapheneOS can restrict [Sensors permission](https://grapheneos.org/features#sensors-permission-toggle) per app. In Brave, check the site’s Motion sensors permission if shown and keep Shields enabled. A browser restriction cannot be changed by the game. Physical GrapheneOS/Brave testing remains unverified.
 
## Build 08: closer chase camera

Chase moves roughly twice as close to the rear bumper. On the same 1940 × 690 game viewport the car fills roughly 30% of the width instead of 16%. The new framing leaves the road ahead visible, with clearance on slopes and at camera switches. Rear ¾ keeps the wider look; cockpit, bumper and tilt controls are unchanged.

## Build 09: steering that unwinds faster

In **Assisted** and **Sport**, **Steering** has three presets. **Balanced** is the default and softens small corrections, especially at speed. **Gentle** is calmer still; **Quick** gives a more direct turn-in. All three retain full available steering travel. You can change the preset from Pause and resume the same lap. **Unassisted** keeps a raw steering curve after sensor filtering. Pedal inputs, brake-assist opt-in, camera framing and existing lap and ghost storage are unchanged.

With tilt enabled, hold the device naturally and tap **Center** to reset straight ahead. Touch arrows still work without tilt or sensor permission. In a deterministic 120 Hz check with an 8° tilt starting at 144 km/h, steering dropped below 10% of its prior input about **83 ms** after leveling, versus **258 ms** in Build 08. The car’s extra turn after leveling fell from about **1.07° to 0.50°**. This models the game’s response, not a phone’s hardware latency.

Control references: [GRID Autosport Android’s tilt and tilt-pro setup](https://www.feralinteractive.com/en/faqs/gridautosport/1.6/android/) and [EA F1 25’s speed-dependent controller tuning](https://www.ea.com/games/f1/f1-25/news/f1-25-advancements-deep-dive). The curves and timings are Rosso Corsa’s own.

Reproduce the figures with `node tests/visual/steering-comparison.mjs /path/to/build08 /path/to/build09`.
