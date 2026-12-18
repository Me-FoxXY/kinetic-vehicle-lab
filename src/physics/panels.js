// Service actuators apply limited opening torque through a damped hinge.
// kg m², Nm, rad. The bonnet also has a weight moment and a support strut.
const stops = { left: 1.06, right: 1.06, bonnet: 1.18 };
export function newPanels() {
  return Object.fromEntries(
    Object.keys(stops).map((k) => [k, { angle: 0, rate: 0, open: false }]),
  );
}
export function commandPanel(car, key) {
  if (
    !Object.hasOwn(stops, key) ||
    car.locked ||
    Math.hypot(car.u, car.v) > 0.05 ||
    car.p.throttle ||
    (car.trial && !car.trial.complete)
  )
    return;
  const panel = car.panels[key];
  panel.open = !panel.open;
}
export function movePanels(car, dt) {
  const moving = Math.hypot(car.u, car.v) > 0.05 || car.p.throttle;
  for (const key in car.panels) {
    const h = car.panels[key],
      stop = stops[key];
    if (moving) h.open = false;
    const target = h.open ? stop : 0;
    if (h.angle === target && !h.rate) continue;
    const hood = key === "bonnet",
      inertia = hood ? 6.8 : 14;
    const weight = hood ? 12 * 9.80665 * 0.56 * Math.cos(h.angle) : 0;
    const strut = hood ? 58 * Math.sin(h.angle) : 0;
    const effort = 230 * (target - h.angle) - 90 * h.rate + weight - strut;
    const torque = Math.max(-145, Math.min(145, effort)) + strut - weight;
    h.rate += (dt * torque) / inertia;
    h.angle += dt * h.rate;
    if (
      h.angle <= 0 ||
      h.angle >= stop ||
      (Math.abs(h.angle - target) < 0.001 && Math.abs(h.rate) < 0.01)
    ) {
      h.angle = h.angle <= 0 ? 0 : h.angle >= stop ? stop : target;
      h.rate = 0;
    }
  }
}
