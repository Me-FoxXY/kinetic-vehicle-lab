import { evidence } from "./evidence.js";
self.onmessage = ({ data }) => {
  try {
    const result = evidence(data, (completed, count) =>
      postMessage({ completed, count }),
    );
    postMessage({ result });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
