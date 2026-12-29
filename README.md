# Body Signal Labs

**[Open the home page](https://patrickiben.github.io/body-signal-labs/)** · [Autonomic](https://patrickiben.github.io/body-signal-labs/autonomic/Autonomic_Telemetry_Console.html) · [Endless Cockpit](https://patrickiben.github.io/body-signal-labs/endless-cockpit.html) · [Biofeedback Path Cockpit](https://patrickiben.github.io/body-signal-labs/biofeedback-path-cockpit.html) · [Field guide](https://patrickiben.github.io/body-signal-labs/field-guide.html)

**A pulse can change the color of a galaxy. A pedal stroke can carry you through an autumn forest.** Three browser experiences turn heart rate, cycling cadence and brain signals into light, movement and weather.

Start with Autonomic’s simulated session, use the pedal button in Endless Cockpit or try a breathing exercise in Biofeedback Path Cockpit. The displays distinguish measurements, estimates and simulations. These are experimental visualizations for personal exploration. No page here is a medical device.

**[Watch the Autonomic tutorial · 29:09](https://youtu.be/dZqz1fkPHvA)** · [Read the field guide](https://patrickiben.github.io/body-signal-labs/field-guide.html#autonomic) · [Inspect signals in the lab](https://patrickiben.github.io/body-signal-labs/autonomic/Autonomic_Telemetry_Signal_Lab.html)

![Autonomic during its labeled synthetic demo](docs/autonomic-telemetry.jpg)

**Autonomic** turns changes from a personal baseline into light. In Work, follow a bright point around a galaxy. In Rest, see time as layers of light and try an optional breathing guide. Start with simulated signals or connect a wearable. [Explore the controls and methods](autonomic/).

![Endless Cockpit on the Autumn Lake lakeside road](docs/new-england-autumn.jpg)

**Endless Cockpit** takes you through nine scenes shared with Biofeedback Path Cockpit: Golden coast, Tropical, Meadow lanes, Autumn Lake, Red canyon, Rainbow orbit, Misty ridges, Snake Way and Tron grid. Ride beside the sea, through autumn woodland or misty mountain ridges, along a rainbow skyway, over golden clouds on a winding serpent road, or across a dark obsidian Lightcycle highway with cyan and orange jetwall ribbons, Recognizer arches and circuit monoliths. The routes feature distinct procedural terrain, vegetation, widths, bends and elevation profiles. Your cadence sets the speed, from a Bluetooth sensor, FTMS smart trainer, the pedal button, or a steady setting. Both cockpits feature natural kinetic momentum when releasing the pedal, and five times of day: Moving, Golden hour, Sunset, Dusk, and Night. Clear is the default look; Dreamy and Wild add rich visual feedback. New scenery every mile blends in fresh landscapes as you ride. Complete sessions export as standard TCX activity files for Strava and Garmin.

![Biofeedback Path Cockpit with unified scene controls, brainwaves power, and cardiac recovery pacing](docs/biofeedback-brainwaves.jpg)

**Biofeedback Path Cockpit** brings the full nine-scene catalog and on-screen scenebar together with body-driven weather, fog controls, and smart trainer FTMS incline sync. **Watch mode** engages automatically whenever the bike stops moving for 2.5 seconds, tilting the camera skyward to guide cardiac recovery pacing (6 breaths/min) and returning forward as soon as you pedal; resting state also reflects a heart shift: Autonomic's engine scoring how far your heart rate and its beat-to-beat variability have moved from your first 2 minutes, from one heart-rate sensor. **Ride mode** uses cadence with natural momentum, optional heart-rate grade-load, and Bluetooth FTMS smart trainer resistance. Or power Ride with **Brainwaves** using Muse S EEG through the local Mac bridge, with personal calibration and visible signal quality without cadence or a heart sensor. **Train mode** turns paced heart-rate variability into a fog-clearing coherence game.

### Controls & Shortcuts

Both cockpits support quick keyboard navigation and gestures:
- **`1`–`9`**: Instantly switch between the 9 scenes.
- **`T`**: Cycle through Times of Day (Moving, Golden hour, Sunset, Dusk, Night).
- **`L`**: Cycle Looks (Clear, Dreamy, Wild).
- **`A`**: Toggle Auto-Scenery (new scene every mile).
- **`N`**: Generate a new procedural route seed.
- **`Z` / `Escape`**: Toggle Zen / Cinema Mode (hides controls, keeps floating glass telemetry).
- **Scroll-wheel click (middle click)**: Instantly rolls a random biome, time of day, and look combination.

## What the pages tell you

Each sensor says whether it is not connected, waiting for you to choose, refused, missing, connected with no reading, live, or disconnected. A demo and a replay carry their own labels, so synthetic readings can never pass for yours.

## Browsers

The cockpits connect heart and cadence sensors over Web Bluetooth, in Chrome or Edge on a computer. Safari and Firefox do not have it, and every demo still runs there. Muse S uses the optional Mac bridge instead of browser Bluetooth; see [EEG setup](docs/EEG_SETUP.md). [Inputs](docs/INPUTS.md) has the details, with sources.

## Open it locally

The cockpit pages are self-contained. Open `endless-cockpit.html` or `biofeedback-path-cockpit.html` directly, or serve the folder:

```sh
python3 -m http.server 8090
```

For Muse S Brainwaves drive, use the [optional bridge launcher](docs/EEG_SETUP.md), which serves the cockpit and EEG stream from the same private local address. The static page alone does not connect to Muse.

Edit `src/`, then run `python3 build.py`, which inlines everything into the pages. The suite bar links to Autonomic in `autonomic/` by a relative path, so the bar works on disk too.

## Read more

- [Field guide](field-guide.html): connecting each page, what each status means, and what is measured or inferred.
- [Inputs](docs/INPUTS.md): the Bluetooth profiles each cockpit reads, and browser support.
- [Methods](docs/METHODS.md): Endless Cockpit's road, feedback loop and flicker limiter.
- [Biofeedback Path Cockpit](docs/BIOFEEDBACK.md): its signals, modes and the inferred index.
- [Review](docs/REVIEW.md): repaired failure cases and recommended next improvements.
- [Validation](docs/VALIDATION.md): what was tested, how, and what still needs a real sensor.

## Credit

No outside code is included, apart from Autonomic's own engine, which Biofeedback Path Cockpit carries under the same license. The feedback loop follows an idea from [Butterchurn](https://github.com/jberg/butterchurn) (MIT), and the Hume Band's commands follow [j2208-band-tools](https://github.com/brendangooden/j2208-band-tools) (MIT).

MIT license.
