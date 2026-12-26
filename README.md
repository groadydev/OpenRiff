# OpenRiff

A free, open-source music studio that runs in your browser and as a desktop app. If you know BandLab, you'll know your way around.

## What works today

- Audio and MIDI tracks with volume, pan, mute and solo
- Recording from a microphone or instrument, with count-in and metronome
- Choosing the input and channel, testing its level, setting its volume, and hearing yourself live while you record
- 18 instruments, played from your computer keyboard or a MIDI keyboard: 11 recorded from real ones (grand piano, guitar, bass, harp, strings, brass, organ, mallets and more) and 7 synthesizers
- A drum machine with four sampled kits, 16 sounds, patterns up to four bars, and level, tuning and length for each drum
- A piano roll for drawing, moving, resizing and quantizing notes, with velocity and in-key shading
- Eight effects for any track: EQ, compressor, noise gate, reverb, delay, chorus, distortion, and a guitar and bass amp
- 24 effect presets, plus your own
- Guitar and bass tracks that start with an amp, and monitoring that plays you live through the track's effects
- Importing audio (WAV, MP3, OGG, FLAC, M4A) and MIDI files, also by drag and drop
- Moving, trimming, slicing, repeating, merging, duplicating and fading regions
- Lyrics and notes, saved with the project
- Undo and redo, automatic saving, and project files you can share
- Downloading a mixdown, every track, or a single track as WAV

The recordings are part of the app, about 19 MB in total. The browser version loads each instrument's the first time you use it.

Next up: automation, AutoPitch, mastering, and collaboration.

## Running it

You need [Node.js](https://nodejs.org) 22 or newer and [Rust](https://rustup.rs). The desktop app also needs [Tauri's system requirements](https://tauri.app/start/prerequisites/).

```sh
rustup target add wasm32-unknown-unknown
npm install

npm run dev            # browser version, at http://localhost:5173
npm run desktop        # desktop app
npm test               # all tests

npm run build          # browser version, into apps/web/dist
npm run desktop:build  # desktop installers, into target/release/bundle
```

The browser version is a set of static files, so any web host can serve it. Browsers only allow recording on `https` or `localhost`.

## How it fits together

| Folder | What's in it |
| --- | --- |
| `crates/engine` | The audio engine: plays, mixes and renders. Plain Rust with no dependencies. |
| `crates/engine-wasm` | Wraps the engine for the browser's audio thread. |
| `apps/web` | The interface (React), project model and files. Used by both versions. |
| `apps/desktop` | The desktop app (Tauri), which runs the engine natively on your sound card. |
| `tools/sounds` | Makes the instruments in `apps/web/public/sounds` from the original recordings. You only need it to change them. |

Both versions run the same engine and interface. `apps/web/src/audio/backend.ts` is the line between them: `web.ts` and `native.ts` are its two implementations.

## Keyboard shortcuts

| Key | Does |
| --- | --- |
| Space | Play or stop |
| R | Record |
| Home, ← and → | Move the playhead |
| S | Slice at the playhead |
| Ctrl+D, Ctrl+J | Duplicate, merge |
| Ctrl+C, X, V | Copy, cut, paste |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| C, M | Repeat a section, metronome |
| K | Open the instrument or drum machine. Letter keys then play it. |
| E | Open the effects |
| Double-click | Add a region on an instrument track, or delete a note in the piano roll |
| Arrow keys | Move selected notes in the piano roll. Shift+↑ or ↓ moves an octave. |
| Ctrl+scroll, + and − | Zoom |
| Alt while dragging | Ignore the grid |
| Shift+click | Louder hit in the drum machine, or select several notes |

## Sounds

The instruments are edited versions of recordings that others have generously shared:

| Instruments | Recordings | License |
| --- | --- | --- |
| Grand piano, organ, harp, glockenspiel, vibraphone, marimba | [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | CC0 |
| Strings, brass | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) | CC0 |
| Electric piano | [Wurlitzer EP200 by Greg Sullivan](https://github.com/sfzinstruments/GregSullivan.E-Pianos), mapped by kinwie. Trimmed, tuned, leveled and compressed. | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Classical guitar, bass guitar, analog drums | FreePats: [guitar](https://github.com/freepats/spanish-classical-guitar), [bass](https://github.com/freepats/electric-bass-YR), [drums](https://github.com/freepats/synthesizer-percussion) | CC0 |
| Drums and percussion | [Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums) by Karoryfer Samples, [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples, [Body Percussion](https://github.com/sfzinstruments/body_percussion) | CC0 |

## License

[GPL-3.0-or-later](LICENSE) for the code. The sounds keep the licenses above.
