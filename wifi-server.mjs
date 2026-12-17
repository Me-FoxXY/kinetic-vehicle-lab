import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { readFileSync, readdirSync } from "node:fs";

const port = 4173;
const wifi = networkInterfaces()["Wi-Fi"]?.find(
  (a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."),
);
if (!wifi) throw Error("Connect this computer to Wi-Fi first.");
const integer = (ip) => ip.split(".").reduce((n, v) => (n << 8) | Number(v), 0);
const mask = integer(wifi.netmask);
const subnet = integer(wifi.address) & mask;
const url = "http://" + wifi.address + ":" + port;

// Only the compiled app and its JS/CSS bundles are served. No workspace paths.
const dist = new URL("./dist/", import.meta.url);
const files = new Map();
function load(name, type) {
  const data = readFileSync(new URL(name, dist));
  files.set("/" + name, { data, type });
}
load("index.html", "text/html");
files.set("/", files.get("/index.html"));
for (const file of readdirSync(new URL("assets/", dist), { withFileTypes: true })) {
  if (!file.isFile() || !/^[\w-]+\.(js|css)$/.test(file.name)) continue;
  load("assets/" + file.name, file.name.endsWith(".js") ? "text/javascript" : "text/css");
}
const server = createServer((req, res) => {
  const remote = req.socket.remoteAddress;
  if (!remote || (integer(remote) & mask) !== subnet || req.headers.host !== url.slice(7))
    return res.writeHead(403).end();
  if (!["GET","HEAD"].includes(req.method))
    return res.writeHead(405, { Allow: "GET, HEAD" }).end();
  const file = files.get(req.url.split("?")[0]);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, {
    "Content-Type": file.type + "; charset=utf-8",
    "Content-Length": file.data.length,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache",
    "X-Frame-Options": "DENY",
  });
  res.end(req.method === "HEAD" ? undefined : file.data);
});
server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? "Port already in use. Check " + url : err.message);
  process.exitCode = 1;
});
server.listen(port, wifi.address, () => {
  console.log("Kinetic Engine Lab is available on this Wi-Fi network at " + url);
  console.log("Press Ctrl+C in this window to stop sharing.");
});
