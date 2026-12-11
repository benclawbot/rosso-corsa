# Offscreen 3D render check

This is an optional integration test, separate from the dependency-free Node suite. It uses the game's own Three.js, projection, lights, textures, car, track and camera code. Node replaces the page bootstrap with a fixed camera sequence, supplies Canvas 2D textures and wraps the native EGL framebuffer API. The camera settles before each capture. No application files are modified.

From the project root, using Node 24 and a native build toolchain (Python, make and a C++ compiler):

```sh
DIST="$PWD/dist"
QA="$(mktemp -d)"
cp tests/visual/render.mjs "$QA/"
cd "$QA"
npm init -y
npm install --no-audit --no-fund node-gles-webgl2@0.5.2 @napi-rs/canvas@0.1.100
export ANGLE_DEFAULT_PLATFORM=swiftshader
for circuit in toscana alpi costa ardennes; do
  for profile in desktop phone; do
    node render.mjs "$DIST" "$circuit" "$profile" || exit 1
  done
done
```

Inspect the resulting PNG and JSON pairs for the inspection garage, chase view, cockpit, bumper and rear three-quarter camera. The smoke checks flag GL errors, gross geometry loss, missing red bodywork, severe shadow clipping and a washed-out or nearly black starting straight. The road sample covers 44–56% of the viewport width and 51–60% of its height. Thresholds are regression guards for this camera setup, not measures of photographic accuracy.

Validated with Node 24.24 on Linux x64, ANGLE / SwiftShader software Vulkan, 1366×768 desktop and 844×390 coarse pointer at 1×. This is **not** a physical GPU or mobile performance test. Browser antialiasing, CSS grading, overlays, touch input, DOM layout, sound and actual device behaviour require separate testing.

## Mid-lap chase framing

From the isolated QA directory above:

```sh
for circuit in toscana alpi costa ardennes; do
  node render.mjs "$DIST" "$circuit" phone midlap || exit 1
done
```

The three reproducible samples per circuit are at 12%, 43% and 67% of centreline distance. The car is placed on the track tangent at a nominal 90 km/h to engage speed-dependent framing. These are static poses, not simulated cornering or a lap time test. The centre luminance sample may include scenery on turns, so the straight-line exposure check applies only to grid shots. Inspect the PNGs for missing sections of track, detached tire shadows and abrupt material changes.

For the higher-density phone path, run `QA_DPR=1.2 node render.mjs "$DIST" toscana phone midlap`. This keeps the logical viewport at 844×390 and captures a 1012×468 drawing buffer. At this density the automatic quality setting selects the ambient occlusion branch where floating-point render targets are supported. JSON reports whether the finish stage was enabled and the number of scene/composite calls. Triangle and draw counts include shadow rendering. Files from this run end in `-dpr12`.

## Menu, inputs and timed laps without a browser

Run `node tests/visual/controls-smoke.mjs` from the project root in Node 24. This invokes the game’s actual input and dynamics modules with scripted key, pointer and tilt events, and completes a timed lap on all four tracks. Test records and ghosts use temporary in-memory storage. It does not exercise actual mobile motion sensors or haptics.

## Cockpit stabilization and full-lock views

Run `node tests/visual/cockpit-smoke.mjs` from the project root to exercise the actual first-person camera and check wheel projection, eye mounting, banking and contact across all circuits at 30, 60 and 120 Hz. This is not a physical-device frame-rate test.

The native renderer also accepts a `cockpit` suite. For example, `QA_DPR=1.2 node render.mjs "$DIST" costa phone cockpit` captures a left-lock, centered and right-lock view at 43% lap to inspect the driver's sleeves and grip.

The `scenic` suite captures one selected landmark approach per circuit. Set `QA_FRACTION` to a value from 0 up to (but not including) 1 to inspect another point.

## Moving chase camera

From the repository root, run `node tests/visual/chase-smoke.mjs --fps=30,60,120` and `node tests/visual/chase-motion.mjs`. These project the complete game car in moving, turning and camera-switch cases. To render a matched exterior comparison in the optional native fixture, run `node render.mjs "$DIST" ardennes wide tracking`. This uses a 1940×690 aspect profile and advances the actual scene into the same sample at 58 and 240 km/h. It does not report physical device frame rate or sensor permission.
