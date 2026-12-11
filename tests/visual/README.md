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
for circuit in toscana alpi; do
  for profile in desktop phone; do
    node render.mjs "$DIST" "$circuit" "$profile" || exit 1
  done
done
```

Inspect the resulting PNG and JSON pairs for the inspection garage, chase view, cockpit, bumper and rear three-quarter camera. The smoke checks flag GL errors, gross geometry loss, missing red bodywork, severe shadow clipping and a washed-out or nearly black starting straight. The road sample covers 44–56% of the viewport width and 51–60% of its height. Thresholds are regression guards for this camera setup, not measures of photographic accuracy.

Validated with Node 24.24 on Linux x64, ANGLE / SwiftShader software Vulkan, 1366×768 desktop and 844×390 coarse pointer at 1×. This is **not** a physical GPU or mobile performance test. Browser antialiasing, CSS grading, overlays, touch input, DOM layout, sound and actual device behaviour require separate testing.
