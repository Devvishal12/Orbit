# ORBIT

ORBIT is an interactive Solar System atlas and astronomy lab. Explore rotating worlds, follow planets and moons through time, and see how a solar or lunar eclipse would look from a selected city.

## 3D flight view

Open **The System** to explore the Solar System. Select a world on the map or in **Locate** to follow it. Up close, a planet spins in place at an inspection speed. **Pause planet spin** stops that preview independently of the time bar. Drag to orbit the target, scroll to zoom, or focus the canvas and use W/S (Shift for faster zoom). **True Scale** shows distances and mean radii in AU. **Objects** opens the searchable, paginated catalog and its profiles. **Date & time-lapse** opens UTC date selection, demo motion, and a range scrubber. **Camera & tour** includes zoom, reset, range speed, and guided planet visits.

Zoom out beyond the planets to enter the **Oort Cloud**, then keep zooming out for the **Milky Way**. Select the **Sun** and open **Heliosphere** from its details. The blue heliopause is an illustrative bow-and-tail model, with the Voyager markers placed from their existing JPL Horizons trajectories. Open a Voyager marker for unscaled distances and light times. The arc controls playback rate across all four views. The Oort Cloud is an inferred shell of icy objects shown with compressed distances. The galaxy view uses an illustrative barred disk and marks the Sun in the Orion Spur, around 26,700 light-years from the galactic center. Return to the Solar System to resume its date and time controls.

The flight view uses Astronomy Engine for heliocentric positions and samples 180 positions per orbit. Planetary tilts and signed sidereal rotation periods drive the spinning globes and rings. Moon tracks fade in near their parent planet. Earth’s Moon and the Galilean moons use Astronomy Engine. Titan, Enceladus, Rhea and Dione use approximate Keplerian orbits initialized from [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) at J2000. Catalog moons beyond those built into the viewer load through the existing JPL Horizons API. Small-body positions use the atlas’s JPL orbital elements. The asteroid belt is illustrative. Use the time bar to step by a day, play forward or backward, or return to live UTC.

Open **Measure Distance** or use **Measure from here** on a body. Select the endpoints on the map or in the **From** and **To** controls. The line follows the rendered bodies. The distance and one-way light time use the unscaled coordinates, including when **True Scale** is off.

The right-hand tool rail opens **Explore**, **Layers**, **Lighting**, and the inspection panels. **Toolbox** contains size comparison, the distance tool, and telescope mode. **View Options** includes Sky, Nearby, System, and Follow cameras, local Earth layers, and texture quality. Yesterday’s Earth texture comes from NASA GIBS when imagery is available. Explore lists all 88 constellations, including the two parts of Serpens. Their figures, labels, and optional boundaries use the [D3-Celestial sky catalog](https://github.com/ofrohn/d3-celestial) in J2000 equatorial coordinates. The Sky camera keeps the Solar System small while preserving the figures at their apparent angular scale. The background rotates with the camera and remains independent of the simulation date.

Voyager 1 and 2, Pioneer 10 and 11, New Horizons, Europa Clipper, and other featured spacecraft use [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) samples. The readouts show the selected simulation time and each trajectory's coverage. Pioneer's current paths are predictions for defunct probes. Historical transfers are explicitly marked as illustrations. Earth satellites use [CelesTrak](https://celestrak.org/) or [TLE API](https://tle.ivanstanojevic.me/) elements and SGP4 to display their sub-satellite point, altitude and speed. A dated snapshot is the fallback when providers are unavailable. The app declines to propagate when the requested time or the available elements lie outside the seven-day window.

The 3D viewer loads when the map is visible. Its overview uses low-detail geometry and a small WebP texture atlas. The selected planet keeps that preview until the full texture is ready. The Python server lets browsers cache planet textures for one day. To regenerate the atlas from the original assets, run `python viewer/build-planet-previews.py` with Pillow installed. Explore uses small static markers and pauses 3D drawing while open. Orbit rings and trails are on by default. Spacecraft show a finite past trajectory where samples exist. Earth satellites display their propagated orbit tracks near Earth.

The Python launcher serves the bundled viewer. To rebuild after editing the React source, run the following from the repository root.

```sh
cd viewer
npm ci
npm run build
```

## Optional Redis cache

The app runs with its usual local behavior when Redis is absent. Set `REDIS_URL` in the server environment when a connection is available. Use `rediss://` when your Redis provider requires TLS. Keep the connection string on the server.

- For the Python launcher, install the optional client with `python -m pip install -r ORBIT/requirements.txt`. Successful Horizons moon queries use Redis for up to 24 hours and retain the existing in-process fallback.
- For the Node API deployment, install dependencies from `ORBIT/package.json` and set the same environment variable. Public feed responses honor their API cache lifetimes. Failed requests, authenticated requests, and the atomic clock are excluded.
- Planet positions computed on the device, textures, and static pages do not require Redis. The viewer’s lazy loading is available immediately.

## What you can explore

| Feature | What you can do |
| --- | --- |
| **Sun and planets** | Explore the Sun and eight planets in rotating 3D viewers. Zoom into surface landmarks and open profiles with size, temperature, atmosphere and missions. The Sun profile covers its layers, their temperatures, composition, solar flares and missions such as Parker Solar Probe. |
| **Moons and small bodies** | Browse the known-moon catalogue by parent planet and open individual profiles. Explore dwarf planets, asteroids and comets. Profiles include size, orbit, composition, discovery and mission data where available. |
| **3D orbit map** | Rotate and zoom the map, toggle object groups and click objects to open their profiles. Explore planets, moons, dwarf planets, asteroids and comets. View calculated positions for the current time or enter a past or future date and time in UTC (1900–2100). |
| **Orbit time-lapse** | Choose a start and end date, scrub the timeline, and use play, pause and speed controls to follow the planets and moons. |
| **Space Lab** | Compare planets, explore mission journeys and browse the mission gallery. Simulate solar and lunar eclipses and transits of Mercury and Venus. |
| **Eclipse predictions** | Search global events or check visibility for supported Indian cities and custom coordinates in India. The catalogue covers 1900–3999 and accepts up to 1,000 calendar years per search. |
| **Eclipse maps and local sky** | Follow the Moon’s shadow over Earth for solar eclipses and inspect lunar eclipse visibility worldwide. Select a listed city to see visible phases, local contact times, duration and peak coverage. Scrub or play the animation to see the local view change. |
| **Eclipse reminders** | Check the countdowns for the next visible solar and lunar eclipses for a selected location. Download an iCalendar file (`.ics`) to import into your calendar. |
| **Atomic clock** | View UTC and IST. ORBIT estimates UTC from NIST’s online time service and labels device time when it falls back to your system clock. |

The interface includes Hindi controls and adapts to smaller screens.

## Run locally in VS Code

Install [Python 3.10 or later](https://www.python.org/downloads/). The app uses HTML, CSS, JavaScript and the Python standard library, so there are no packages to install.

1. Clone the repository, or download and extract the ZIP from GitHub.

   ```bash
   git clone https://github.com/Devvishal12/Orbit.git orbit-repo
   ```

2. In VS Code, choose **File → Open Folder** and open the [`ORBIT/`](ORBIT/) folder inside the checkout or extracted ZIP. It contains `serve.py`.
3. Choose **Terminal → New Terminal** and run the command for your operating system.

   **Windows (PowerShell)**

   ```powershell
   py -3 serve.py --host 127.0.0.1 --port 3000
   ```

   **macOS or Linux**

   ```bash
   python3 serve.py --host 127.0.0.1 --port 3000
   ```

4. Keep the terminal open and visit [http://127.0.0.1:3000/](http://127.0.0.1:3000/) in your browser. Press **Ctrl+C** in the terminal to stop the server.

In VS Code, you can also choose **Terminal → Run Task → Run ORBIT locally**. On Windows, you can double-click [`START-ORBIT.cmd`](ORBIT/START-ORBIT.cmd) from the app folder. It picks a free port and opens your default browser.

### Try it out

- Open **Explore** or use **Search** to find an object. Select a planet’s moon to open its own profile.
- Open **The System**, select **Time-lapse**, enter a start and end time in UTC, and choose **Set range**. Use the play button or scrub the slider.
- Under **Space Lab → Eclipse predictions**, choose a location and year range. Open an event to inspect its map and local sky. Use **Save to calendar** on an upcoming eclipse to download the event.

### Troubleshooting

| Symptom | Try this |
| --- | --- |
| PowerShell cannot find `py` | Run `python --version`. If it reports Python 3.10 or newer, use `python` in place of `py -3`. |
| Python cannot find `serve.py` | Open the project folder that contains `serve.py` and start a new terminal there. |
| Port 3000 is busy | Change `--port 3000` to `--port 0` and open the address printed in the terminal. |
| The page keeps loading or the connection is refused | Check that the terminal prints `ORBIT is ready at …`. Open that address directly in your browser while the terminal is still running. |
| A moon position or NIST reference is unavailable | Check your internet connection. JPL Horizons coverage varies by moon and date. The clock shows when it is using device time. |

## Hosting

For the full app, deploy the project on a Python-capable host. Set the working directory to `ORBIT/` and use the port assigned by your host. For a Linux host, the following command reads the `PORT` environment variable and defaults to port 3000.

```bash
python3 serve.py --host 0.0.0.0 --port "${PORT:-3000}"
```

Use your hosting platform’s HTTPS endpoint for public access. The server provides same-origin endpoints for JPL Horizons moon positions and the NIST time estimate. Static hosting such as GitHub Pages can serve the front end, while these endpoints require a running Python server. The bundled textures and map assets are served locally.

## Source layout

These files are inside [`ORBIT/`](ORBIT/).

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Main page, interface, navigation, search and profiles |
| `sun.js`, `planets.js`, `moons.js`, `moon-facts.js`, `small-bodies.js`, `data.js` | Solar System catalogue and profile data |
| `planet-explorer.js`, `planet-renderer.js`, `landmarks.js` | Rotating 3D globes and surface landmarks |
| `orbits.js`, `ephemeris*.js`, `ephemeris-targets.json` | Orbit map, ephemerides and timeline playback |
| `space-lab.js`, `lab-missions.js`, `lab-language.js` | Space Lab, mission content and language controls |
| `lab-eclipses.js`, `eclipse-*.js`, `*-eclipse-map-worker.js`, `solar-eclipse-geometry.js` | Eclipse and transit simulation, predictions, maps, city views and calendar export |
| `atomic-clock.js`, `atomic_time.py` | UTC/IST clock and NIST time estimation |
| `serve.py` | Local HTTP server and astronomy API endpoints |
| `assets/`, `vendor/` | Images, textures, world map data and bundled libraries |

## Data and credits

- NASA’s Jet Propulsion Laboratory supplies moon ephemerides and the satellite discovery catalogue. [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) · [Satellite discovery catalogue](https://ssd.jpl.nasa.gov/sats/discovery.html)
- Eclipse and transit calculations use the bundled Astronomy Engine library, which includes its MIT notice. [Astronomy Engine](https://github.com/cosinekitty/astronomy)
- ORBIT estimates UTC over HTTPS using the National Institute of Standards and Technology’s time service. [NIST time.gov](https://www.time.gov/)
- Planet textures are credited to Solar System Scope. Mission imagery and additional scientific sources are credited in the app. [Solar System Scope textures](https://www.solarsystemscope.com/textures/)
- Eclipse maps use public-domain Natural Earth boundaries and a subset of GeoNames city data. [Natural Earth](https://www.naturalearthdata.com/) · [GeoNames](https://www.geonames.org/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The 3D inspector computes distances from uncompressed heliocentric vectors. Pallas and Apophis use JPL Small-Body Database elements. The added moon tracks use J2000 Horizons osculating elements and are propagated as two-body orbits. The asteroid belt particles are simulated. Spacecraft ephemerides are limited to their sampled dates. Near Mars, the sampled Mars Reconnaissance Orbiter track represents its heliocentric route and does not resolve every orbit around the planet. [JPL Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html) · [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)

Telescope Mode shows the geometric sky from a spherical reference surface. It uses Earth sidereal time and IAU body orientation where available. Other moons use a parent-facing model, and giant-planet locations refer to their cloud reference spheres. The view does not model local terrain or atmospheric refraction.

Orbit sizes and body sizes are adjusted for readability. Historical and future positions and eclipse timings are calculated estimates. Local eclipse visibility also depends on the horizon and observing conditions.


