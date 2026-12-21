# Setup and troubleshooting

[Project](../README.md) / [Documentation](README.md)

See the [current release checklist](phase100.md#verification) and [camera profiling instructions](phase80.md#verification).

For cached production builds see [offline setup and updates](phase70.md#70-offline-operation).

## Local development

Install Git, Node.js 22.12 or newer and npm. Use a browser with WebGL 2 and Web Workers enabled. Check your tools in a terminal.

```sh
git --version
node --version
npm --version
```

Clone with an account that has access to the private repository. If Git asks for authentication, sign in through its credential manager. Keep credentials out of the clone URL.

```sh
git clone https://github.com/Me-FoxXY/kinetic-vehicle-lab.git
cd kinetic-vehicle-lab
npm ci
npm run dev
```

For an existing checkout, start in the directory containing [package.json](../package.json). Run `npm ci` after a change to the lockfile. It replaces the installed dependency tree with the versions in [package-lock.json](../package-lock.json).

Open the URL printed by Vite, usually `http://127.0.0.1:5173/`. The development server binds to loopback. If the port is busy Vite can pick another. Use **Ctrl+C** in the terminal when finished.

On Windows, **Start Simulator.cmd** runs the development server and opens the browser. It runs `npm.cmd ci` automatically when the Vite executable is missing. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` for each command.

## Build and preview

```sh
npm run build
npm run preview
```

Preview serves the latest `dist/` build on loopback, usually on port 4173. Rebuild after changes. For a static host, serve the contents of `dist/` at the site root with JavaScript modules and worker scripts served as JavaScript. A subdirectory deployment needs a matching Vite base path at build time. Opening `index.html` via `file://` bypasses the server required for module loading.

## Phone or tablet on Windows Wi-Fi

Use a trusted private network. The included [Wi-Fi server](../wifi-server.mjs) uses HTTP without a login. Devices on the same IPv4 subnet can request the compiled app while the server runs.

1. Connect the Windows PC and mobile device to the same Wi-Fi network. The script looks for a Windows interface named `Wi-Fi` with a usable IPv4 address.
2. Run `npm ci` on first setup, then `npm run build`. Stop any preview using port 4173.
3. Double-click **Start Simulator WiFi.cmd**. Open the exact address printed in its terminal on the mobile device. The server checks the host and subnet.
4. Stop sharing with **Ctrl+C** in the server window or **Stop Simulator WiFi.cmd**.

The launcher builds only when `dist/index.html` is absent. The server reads HTML and bundled JavaScript and CSS into memory at startup. Rebuild and restart it to see changes. Standalone files such as images outside those bundles are excluded.

## Browser tests

`npm test` runs the Node.js suite without a browser. `npm run test:ui` uses Playwright Core and a temporary loopback Vite server. It expects installed Google Chrome by default. To run with installed Microsoft Edge in PowerShell, use the following commands.

```powershell
$env:BROWSER_CHANNEL = "msedge"
npm.cmd run test:ui
```

On a POSIX shell, use `BROWSER_CHANNEL=msedge npm run test:ui`. The same browser channel applies to `npm run test:release`, which builds a production bundle and starts Vite preview on loopback for [end-to-end workflow checks](roadmap.md). Both tests start and stop their own server.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Repository unavailable | Check the account used by Git and its access to the private repository. |
| Blank viewport | Use the HTTP address from the terminal. Check WebGL 2 support and graphics acceleration. Reload after updating the browser or driver. |
| Motion seems very slow | The engine starts at 0.02×. Check playback, the time scale and whether an event paused the engine. |
| Low frame rate | Reduce render quality in Monitor. To reduce calculation cost separately, choose the [educational model](engine.md#choosing-fidelity). |
| Engine will not start | Check the [workshop](user-guide.md#inspection-and-measurement) for removed parts and Monitor for active faults. Review the [failure sequences](engine.md#failure-sequences). |
| Missing settings or saved setups | Browser storage is scoped to the profile, protocol, host and port. Return to the original address. Clearing site data can remove local saves. |
| Phone cannot connect | Use the printed IPv4 address, confirm both devices share a subnet and check for guest-network isolation or a firewall blocking port 4173. |
| Phone shows an older build | Stop the Wi-Fi server, run `npm run build` and restart the launcher. |
