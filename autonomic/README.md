# Autonomic

**[Open the experience](https://patrickiben.github.io/body-signal-labs/autonomic/Autonomic_Telemetry_Console.html)** · [Field guide](https://patrickiben.github.io/body-signal-labs/field-guide.html#autonomic) · [Watch the tutorial on YouTube (29:09)](https://youtu.be/dZqz1fkPHvA)

Choose **Try a demo** to explore the app without a wearable. The source label tells you when the signals are synthetic. With no input the light is ambient and a dash takes the place of a reading.

- **Work** shows the current estimate as a bright point orbiting a galaxy. It moves clockwise as the reading increases. Turn on **Cue** for an optional reminder after a sustained rise.
- **Rest** draws a tunnel of light. Each layer represents ten seconds, newest nearest. Higher readings add warmer, denser strands. The opening follows the optional **Breathe** guide.
- **Signals** shows the past minute and the baseline. Choose **Export session**, then use **Open session** under **Reactivity** in [Replay](Autonomic_Telemetry_Signal_Lab.html) to revisit a reading.

![Rest with synthetic signals and the breathing guide](docs/rest-mode.png)

For live input choose **Connect**. Stay still for two minutes of usable data. The optical estimate uses pulse rate and variability, plus eligible EEG. Heart rate alone supports a limited estimate. The 0–100 scale is experimental. It cannot identify emotions, diagnose a condition or establish why a reading changed.

Replay accepts [session CSV](examples/session-template.csv) and JSON recordings. **Daily** accepts manual readings from any source or an Apple Health XML file. Daily readings stay separate from session scores. See [device compatibility](docs/DEVICES.md) for live inputs.

![Work with synthetic signals](docs/work-mode.png)

## Live on an iPhone

A nearby Mac handles Bluetooth. Safari on your iPhone receives the visuals over the same trusted Wi-Fi:

1. Download or clone this repository onto the Mac and install Python 3.10 or newer.
2. Open [Start-iPhone-Bridge.command](scripts/Start-iPhone-Bridge.command) in Terminal. Its first run installs the pinned bridge dependencies.
3. Keep the Mac awake. In its Connect sheet, scan the phone QR code with your iPhone camera and open the link in Safari. The private address printed in Terminal is a fallback.
4. Choose **Connect**, scan, select the actual wearables, and connect. If a vendor app holds a device, disconnect it there when you are ready to switch.

[The bridge guide](docs/BRIDGE.md) covers setup, permissions, source limits, and troubleshooting. The local connection uses **unencrypted HTTP**; use a trusted private Wi-Fi network, keep the private address private, and do not expose the port to the internet. The public GitHub Pages site cannot run the Bluetooth bridge.

## Open locally

[Autonomic_Telemetry_Console.html](Autonomic_Telemetry_Console.html) is a self-contained page with inline assets and system fonts. Open it directly, or serve the directory:

```sh
python3 -m http.server 8090
```

Then open [localhost:8090](http://localhost:8090/Autonomic_Telemetry_Console.html). Serving static files alone does not start the Bluetooth bridge; use the launcher for the iPhone connection.

## How it works

- [Field Guide](https://patrickiben.github.io/body-signal-labs/field-guide.html#autonomic): a short tour of the experience.
- [Devices](docs/DEVICES.md): compatible inputs and measurement limits.
- [Visual mappings](docs/BIOREACTIVITY.md): what drives the canvas and what the labels mean.
- [Methods](docs/METHODS.md): the optical and multivariate estimates, baseline, timing and replay.
- [Capability status](docs/CAPABILITIES.md): the original architecture, restored behavior, and remaining input requirements.
- [Replay methods](docs/SIGNAL_LAB_METHODS.md): recording schema, fixed reference, index, novelty, and context.
- [Research engine methods](docs/RESEARCH_ENGINE.md): the additional audited mathematical lenses and their input requirements.
- [Bridge](docs/BRIDGE.md): the runnable Mac-to-iPhone route.
- [Review](docs/REVIEW.md) and [validation](docs/VALIDATION.md): release scope and verification.

![Integrated multivariate analysis with synthetic recording](docs/multivariate-analysis.png)

The app holds signals in memory. **Export session** saves a file locally. Keep personal recordings private. The Mac bridge needs no account or cloud relay.

## Development

The checked-in pages open without a build. After changing the shared model or analysis view, refresh their inline copies with `python3 scripts/embed-arousal.py` and `python3 scripts/embed-multivariate-panel.py`. Browser checks use Node.js and Playwright:

```sh
npm ci
npx playwright install chromium
npm test
```

The local bridge uses Python with pinned [Bleak](https://pypi.org/project/bleak/3.0.2/) and [qrcode](https://pypi.org/project/qrcode/8.2/) dependencies:

```sh
python3 -m venv .venv-bridge
.venv-bridge/bin/python -m pip install -r bridge/requirements.txt
.venv-bridge/bin/python -m bridge.server --simulate --open
```

`--simulate` tests the local transport with explicitly synthetic input. It does not read Bluetooth or establish hardware compatibility. See [bridge development notes](bridge/README.md).

## GitHub Pages

The public experience is hosted with Body Signal Labs at [patrickiben.github.io/body-signal-labs/autonomic](https://patrickiben.github.io/body-signal-labs/autonomic/Autonomic_Telemetry_Console.html). To publish reviewed changes after pushing, run Body Signal Labs' **Actions → Deploy GitHub Pages (manual) → Run workflow**. For a fork, enable **Settings → Pages → GitHub Actions** first. The Python bridge runs on your Mac, not on Pages.

## Reuse

Original project code is available under the [MIT License](LICENSE). Protocol adapters preserve applicable upstream notices.

## Code license and third-party material

Original project code is licensed under [MIT](LICENSE), copyright 2026 Patrick Iben.
Third-party code, fonts, data, model assets and outputs retain their respective licenses and terms;
they are not relicensed by this file.
