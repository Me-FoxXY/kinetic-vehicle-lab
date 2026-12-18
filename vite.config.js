import { createHash } from "node:crypto";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    {
      name: "kinetic-offline",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const files = Object.keys(bundle).sort();
        const hash = createHash("sha256");
        for (const f of files)
          hash.update(f).update(bundle[f].code ?? bundle[f].source);
        const version = "kinetic-offline-" + hash.digest("hex").slice(0, 16);
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `
const version=${JSON.stringify(version)};
const files=${JSON.stringify(files)};
const root=self.registration.scope;
const urls=new Set(files.map(file=>new URL(file,root).href));
self.addEventListener("install",event=>event.waitUntil(
 caches.open(version).then(cache=>cache.addAll([...urls]))
));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const k of await caches.keys()) if(k.startsWith("kinetic-offline-")&&k!==version)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
 const r=event.request;
 const url=r.url===root?root+"index.html":r.url;
 if(r.method==="GET"&&urls.has(url))event.respondWith(
 caches.open(version).then(async cache=>(await cache.match(url))||fetch(r))
 );
});`,
        });
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith("/three/build/three.core.js")) return "three-core";
          if (id.endsWith("/three/build/three.module.js")) return "three-webgl";
        },
      },
    },
  },
});
