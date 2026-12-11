// First-person visual rig. Filter the car and the driver's gaze together, never
// the steering heading or simulation. Angles are radians and dt is in seconds.
export class CockpitCamera {
  constructor() { this.reset(); }

  reset() {
    this.ready = false;
    this.pitch = this.roll = this.gazePitch = this.gazeRoll = 0;
  }

  update(dt, road, pitch, roll, impact = 0) {
    // Seed the current slope on entry/recovery instead of pitching up from
    // flat. A paused frame freezes the rig. No independent eye translation:
    // even 1 cm of movement at the wheel is conspicuous on a phone.
    const blend = this.ready ? 1 - Math.exp(-18 * dt) : 1;
    this.ready = true;
    this.pitch += (road.pitch + pitch - this.pitch) * blend;
    this.roll += (road.roll + roll - this.roll) * blend;

    // Follow crests, partially level banking, and retain a little body lean.
    // Physics already decays contact energy: use it once as a soft nod of
    // no more than 0.23 degrees, not an oscillation driven by the clock.
    const nod = .004 * Math.min(1, Math.max(0, impact));
    this.gazePitch += (road.pitch + .55 * pitch - nod - this.gazePitch) * blend;
    this.gazeRoll += (.5 * road.roll + .55 * roll - this.gazeRoll) * blend;
  }
}
