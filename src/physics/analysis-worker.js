import { analyse } from "./analysis.js";
self.onmessage = ({ data: { seed, options } }) => {
  try {
    const result = analyse(seed, options, (done, total) =>
      postMessage({ done, total }),
    );
    postMessage({ result });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
