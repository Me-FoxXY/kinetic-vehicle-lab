import { optimize } from "./optimize.js";
import { evidence } from "./evidence.js";
self.onmessage = ({ data }) => {
  try {
    const study = data.type === "optimize" ? optimize : evidence;
    const result = study(data, (completed, count) =>
      postMessage({ completed, count }),
    );
    postMessage({ result });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
