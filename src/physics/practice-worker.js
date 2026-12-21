import { practice } from "./practice.js";
let run, frames;
self.onmessage = ({ data: { id, value, angle } }) => {
  try {
    if (angle !== undefined && frames) {
      postMessage({ road: frames[angle % frames.length] });
      return;
    }
    if (angle !== undefined && run) {
      run.angle = angle % 720;
      postMessage({ frame: run.snapshot() });
      return;
    }
    const action = practice(id, value);
    run = action.run;
    frames = action.frames;
    postMessage({ result: action.result, id, value });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
