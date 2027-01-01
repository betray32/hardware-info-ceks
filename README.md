<p align="center"><img src="docs/banner.svg" alt="CekTemp+, know how your hardware is doing. Animated dials for drives, CPU, RAM and GPU." width="100%"></p>

CekTemp+ is a desktop app for Windows and macOS. It shows the temperature and speed of your drives, watches the CPU, RAM, GPU and fans, draws a map of your hardware, and tells you what is worth improving. In English and Spanish.

<p align="center">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-14dcff?style=flat-square&labelColor=060a38" alt="MIT license"></a>
<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-5b8dff?style=flat-square&labelColor=060a38" alt="Windows 10 and 11">
<img src="https://img.shields.io/badge/macOS-Apple%20silicon%20%7C%20Intel-b79bff?style=flat-square&labelColor=060a38" alt="macOS, Apple silicon and Intel">
<img src="https://img.shields.io/badge/languages-English%20%7C%20Espa%C3%B1ol-2df0a8?style=flat-square&labelColor=060a38" alt="English and Spanish">
</p>

<p align="center"><img src="docs/tour.webp" alt="A tour of the app: dials, columns, the inside of the case, a 3D motherboard with the camera moving to each part, the parts as planets, and the graphics card page" width="100%"></p>

Nothing in these pictures is a fixed drawing. CekTemp+ reads the computer it runs on and builds the board from it: one or two graphics cards in the colour of their maker, the memory slots you have and the ones you use, each drive with its cable, or the soldered chips and battery of a laptop.

## What it does

| Page | What you get |
|---|---|
| **Temperature** | Five views of the same readings: dials, columns, a pie, the inside of the case and a heat map. Any mix of drives, CPU, RAM and GPU. Limits come from the maker when the part reports them. Fans, history, and a notice when something gets too hot. |
| **Hardware** | Four views: a circuit, a motherboard in 3D that you can turn and approach, a pie and a small solar system. One card per drive, screen, memory module and connected device, down to the Bluetooth version. |
| **Performance** | The graphics card, the processor thread by thread, the memory, and each drive, with M.2 sticks and hard drives apart. A test for each one, all the drives side by side, and what fills each drive, with the fast folder reader of [CekSize+](https://github.com/betray32/ceksize-plus-32). |
| **Report** | A check of eight areas with what to fix, what to improve and what is optional, followed by the full sheet of your computer. Saves as PDF. |
| **Tray** | Closing the window leaves it watching next to the clock. Right-click its icon to go to a page or quit. It can be turned off in Settings. |
| **Notices** | It keeps looking while it stays open. When something new turns up, a small card says what it is and takes you to it. It does not repeat itself. |

<table>
<tr><td colspan="2"><img src="docs/temperature.png" alt="The Temperature page with its dials"></td></tr>
<tr><td width="50%"><img src="docs/hardware.png" alt="The motherboard in 3D, with the camera on the graphics card"></td><td width="50%"><img src="docs/orbit.png" alt="The parts of the computer as planets around the processor"></td></tr>
<tr><td><img src="docs/case.png" alt="Temperatures inside a drawing of the case, with air moving through it"></td><td><img src="docs/columns.png" alt="Temperatures as columns with everything on one chart"></td></tr>
<tr><td><img src="docs/performance.png" alt="The graphics card page during its test"></td><td><img src="docs/report.png" alt="Report page"></td></tr>
</table>

### Small and always on top

Press <kbd>M</kbd> for a small window and <kbd>T</kbd> to keep it above everything else while you work or play.

<img src="docs/small.png" alt="The small window with the CPU, RAM and GPU dials" width="420">

## Shortcuts

They work the same on both systems. Hold <kbd>Alt</kbd> (<kbd>⌥</kbd> on a Mac) to see them in place, or press <kbd>H</kbd> for a live keyboard map.

| Keys | Action |
|---|---|
| <kbd>1</kbd> to <kbd>4</kbd> | Show or hide drives, CPU, RAM, GPU |
| <kbd>Shift</kbd> + <kbd>1</kbd> to <kbd>4</kbd> | Show only that section |
| <kbd>0</kbd> | Show every section |
| <kbd>Alt</kbd> / <kbd>⌥</kbd> + <kbd>1</kbd> to <kbd>4</kbd> | Go to a page |
| <kbd>Q</kbd> <kbd>E</kbd> | Page before, page after |
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Move between items |
| <kbd>R</kbd> <kbd>P</kbd> <kbd>V</kbd> | Analyze, test speed, look for newer versions |
| <kbd>X</kbd> | Next way of drawing the page |
| <kbd>U</kbd> <kbd>L</kbd> | Switch °C and °F, switch language |
| <kbd>T</kbd> <kbd>M</kbd> <kbd>F</kbd> | Always on top, small window, full screen (<kbd>F11</kbd> too, <kbd>Esc</kbd> leaves) |
| <kbd>G</kbd> <kbd>H</kbd> | Settings, keyboard map |

## What each system lets it read

| | Windows | macOS |
|---|---|---|
| Drive temperature, health and speed | Yes | Yes, for the internal drive |
| CPU and RAM use | Yes | Yes |
| CPU temperature | With the sensor reader | Yes, on Apple silicon |
| GPU use, memory and temperature | Any maker, as its driver reports it. Most detail on NVIDIA | Shares the chip's sensors |
| RAM temperature | With the sensor reader, if the modules have a sensor | No |
| Fans, each with a name of your choice | Every fan of an NVIDIA card, the rest with the sensor reader | Yes, if the Mac has them |

**The sensor reader** is optional and off by default. The app asks about it once, the first time it opens. Windows only lets administrators read the CPU and board sensors, so *Turn on* installs a small helper, built on [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor), and the [PawnIO](https://pawnio.eu) driver. Windows asks for permission once. The helper only sends readings and takes no commands. Turning it off in Settings or uninstalling the app removes it. PawnIO stays, because other programs may use it, and has its own entry in the list of installed apps.

## Build it

There are no published downloads yet. You need [Node.js](https://nodejs.org) 22.15 or newer.

```sh
git clone https://github.com/betray32/hardware-info-ceks.git
cd hardware-info-ceks
npm install
npm start        # run it
npm test         # run the tests
npm run dist     # make the installer for the system you are on, in dist/
```

The builds are not signed with a paid certificate. Windows may show SmartScreen: choose *More info*, then *Run anyway*. On a Mac, allow the app in *System Settings › Privacy & Security* after the first try.

## How it is made

- **No build step and no UI framework.** Plain JavaScript modules, CSS and SVG, so every dial and icon is sharp at any size.
- **Native reads without native addons.** [koffi](https://koffi.dev) calls DeviceIoControl, NVML and the Windows graphics kernel on Windows, and IOKit on macOS.
- **A process of its own for the hardware.** Readings never block the window, and the app recovers if that process stops.
- **A closed-in interface.** The window is sandboxed, has no access to Node, and loads nothing from the internet.

```
src/main     window, settings, permissions
src/engine   sensors, drives, inventory, speed test, folder reader
src/shared   sections and the rules behind the report
src/ui       pages, dials, charts, shortcuts, languages
native       source of the optional Windows helper
```

## Privacy

No account, no analytics. CekTemp+ goes online only when you ask it to look for newer versions, and it sends nothing about your computer. Windows Update and Apple's updater are asked through the system, just as when you check for updates yourself.

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/betray32/hardware-info-ceks/issues). Pull requests are closed.

## License

[MIT](LICENSE). The Windows helper includes third-party parts under their own licenses, listed in [native/NOTICE.txt](native/NOTICE.txt). Type is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License.
