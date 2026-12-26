# ORBIT

ORBIT is an interactive Solar System atlas with a rotating 3D viewer for the Sun and eight planets, a clickable 3D orbit map, a dated time-lapse and a Space Lab with planet comparison, 18 mission journeys, an eclipse and transit simulator, an eclipse catalogue spanning up to 1,000 years per search with local visibility and times for Indian cities and world maps with solar eclipse paths, lunar eclipse visibility, time-lapse playback, local phase timings and durations, peak eclipse coverage, a synchronized local sky animation, and city countdowns with calendar export, and a mission gallery.

## One-click launch on Windows

Extract the complete ZIP, then double-click `START-ORBIT.cmd` in the `ORBIT` folder. Python 3.10 or newer is required. The launcher chooses a free local port, opens your default browser and prints the address in the command window. Keep that window open while using ORBIT.

## Run in VS Code

1. Extract the ZIP and open the extracted `ORBIT` folder in VS Code.
2. Install [Python 3.10 or newer](https://www.python.org/downloads/) if your computer does not have it.
3. In VS Code, choose **Terminal → Run Task → Run ORBIT locally**.
4. Open [http://127.0.0.1:3000/](http://127.0.0.1:3000/) in your browser.

You can also run the server from the VS Code terminal.

**Windows**

```powershell
py -3 serve.py --host 127.0.0.1 --port 3000
```

**macOS or Linux**

```bash
python3 serve.py --host 127.0.0.1 --port 3000
```

If the port is busy, replace `3000` with a free port in both the command and the browser URL. Press **Ctrl+C** in the terminal to stop the server. If the Windows Python launcher is unavailable, use `python` in place of `py -3`.

The project uses HTML, CSS, JavaScript and Python’s standard library. To use the complete app, start `serve.py`, which serves both the pages and the moon-data API. The planet textures and other site assets are bundled. JPL Horizons moon queries require an internet connection, and some moons have limited date coverage. Dates entered in the orbit map use UTC. Earth satellite tracks use CelesTrak or TLE API elements with satellite.js, with a dated fallback when the network feed is unavailable. The optional Redis cache uses the server-side `REDIS_URL` environment variable. See the [repository setup](../README.md#optional-redis-cache).

The Space Lab clock displays UTC and IST. It estimates UTC from NIST time.gov over HTTPS and uses device time if the reference is unavailable.

## Source layout

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Page, styles, navigation, search and object profiles |
| `planet-explorer.js`, `planet-renderer.js`, `landmarks.js` | Rotating 3D globes, zoom and planetary surface landmarks |
| `../viewer/`, `viewer-build/`, `ephemeris*.js`, `ephemeris-targets.json` | 3D orbit map, object catalog, date selection and time-lapse |
| `space-lab.js`, `lab-missions.js`, `lab-language.js` | Space Lab, mission journeys and language controls |
| `lab-eclipses.js`, `eclipse-catalog-worker.js` | Eclipse and transit simulator and long-range eclipse calculations |
| `eclipse-world-map.js`, `eclipse-map-grid.js`, `eclipse-diagram.js`, `eclipse-phase-details.js`, `eclipse-local-view.js`, `eclipse-observation.js`, `*-eclipse-map-worker.js`, `solar-eclipse-geometry.js` | Solar and lunar eclipse maps, visibility, diagrams and time-lapse |
| `eclipse-upcoming.js`, `upcoming-eclipse-worker.js` | Next visible city eclipses, countdowns and iCalendar export |
| `atomic-clock.js`, `atomic_time.py` | UTC/IST clock and NIST time synchronization |
| `data.js`, `planets.js`, `sun.js`, `moons.js`, `moon-facts.js`, `small-bodies.js` | Object data and educational content |
| `serve.py` | Local web server and JPL Horizons proxy |
| `assets/`, `vendor/` | Images, fonts, textures and astronomy library |

Planet textures are credited to [Solar System Scope](https://www.solarsystemscope.com/textures/). Mission imagery and scientific sources are credited in the site. The bundled [Astronomy Engine](https://github.com/cosinekitty/astronomy) includes its original MIT notice.

Solar eclipse maps use [Natural Earth](https://www.naturalearthdata.com/) public-domain land boundaries and a compact, population-filtered subset of [GeoNames](https://www.geonames.org/) city names, coordinates and time zones under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map assets are bundled and work offline.
