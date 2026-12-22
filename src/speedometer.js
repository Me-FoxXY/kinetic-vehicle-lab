import "./speedometer.css";

// A 240° sweep. Speed is the magnitude of the chassis velocity in km/h.
const limit = 320;
const angle = (speed) => (speed / limit) * 240 - 120;
function point(speed, radius) {
  const a = (angle(speed) * Math.PI) / 180;
  return [110 + radius * Math.sin(a), 108 - radius * Math.cos(a)]
    .map((n) => n.toFixed(2))
    .join(" ");
}
function scale() {
  let marks = "";
  for (let speed = 0; speed <= limit; speed += 10) {
    const major = speed % 40 === 0;
    marks += `<path d="M${point(speed, 93)} L${point(speed, major ? 82 : 88)}" stroke="${major ? "#d1e4e4" : "#62747c"}" stroke-width="${major ? 2 : 1}"/>`;
    if (major) {
      const [x, y] = point(speed, 69).split(" ");
      marks += `<text x="${x}" y="${y}" dy="0.35em">${speed}</text>`;
    }
  }
  return marks;
}

export function speedometer() {
  const dial = document.createElement("div");
  dial.className = "speedometer vehicle-only";
  const arc = `M${point(0, 100)} A100 100 0 1 1 ${point(limit, 100)}`;
  dial.innerHTML = `<svg viewBox="0 0 220 166" aria-hidden="true" text-anchor="middle">
    <path d="${arc}" stroke="#33434a" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path class="speed-trace" d="${arc}" pathLength="${limit}" stroke="#68e5c8" stroke-width="5" fill="none" stroke-dasharray="0 ${limit}"/>
    <g fill="#b6c7cd" font-size="11">${scale()}</g>
    <path class="speed-pointer" d="M110 2 L114 29 L110 25 L106 29 Z" fill="#ff825e" transform="rotate(-120 110 108)"/>
    <text x="110" y="121" font-size="13" fill="#bacdd0">km/h</text>
    <rect x="95" y="133" width="30" height="24" rx="6" fill="#332920" stroke="#80553a"/>
    <text class="speed-gear" x="110" y="151" fill="#ffb077" font-size="17">1</text>
  </svg>
  <div class="speed-value"><strong>0.0</strong><span> km/h</span></div>`;
  const value = dial.querySelector("strong");
  const pointer = dial.querySelector(".speed-pointer");
  const trace = dial.querySelector(".speed-trace");
  const badge = dial.querySelector(".speed-gear");
  const compact = matchMedia("(max-width:970px), (max-height:635px)");
  const place = () => {
    if (compact.matches) document.getElementById("road").append(dial);
    else document.querySelector(".road-speed").before(dial);
  };
  place();
  compact.addEventListener("change", place);
  return (speed, gear) => {
    const reading = speed.toFixed(1);
    if (badge.textContent !== String(gear)) badge.textContent = gear;
    if (value.textContent === reading) return;
    const shown = Math.min(speed, limit);
    value.textContent = reading;
    trace.setAttribute("stroke-dasharray", `${shown} ${limit}`);
    pointer.setAttribute("transform", `rotate(${angle(shown)} 110 108)`);
  };
}
