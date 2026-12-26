# OpenRiff

A free, open-source music studio that runs in your browser and as a desktop app. If you know BandLab, you'll know your way around.

## What works today

- Audio and MIDI tracks with volume, pan, mute and solo
- Recording from a microphone or instrument, with count-in and metronome
- Choosing the input and channel, testing its level, setting its volume, and hearing yourself live while you record
- 18 instruments (pianos, guitar, basses, synths, strings, mallets and more), played from your computer keyboard or a MIDI keyboard
- A drum machine with four kits, 16 sounds, patterns up to four bars, and level, tuning and length for each drum
- A piano roll for drawing, moving, resizing and quantizing notes, with velocity and in-key shading
- Importing audio (WAV, MP3, OGG, FLAC, M4A) and MIDI files, also by drag and drop
- Moving, trimming, slicing, repeating, merging, duplicating and fading regions
- Lyrics and notes, saved with the project
- Undo and redo, automatic saving, and project files you can share
- Downloading a mixdown, every track, or a single track as WAV

All instruments and drums are synthesized by the engine, so there are no samples to download.

Next up: effects and presets, automation, AutoPitch, mastering, and collaboration.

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
| Double-click | Add a region on an instrument track, or delete a note in the piano roll |
| Arrow keys | Move selected notes in the piano roll. Shift+↑ or ↓ moves an octave. |
| Ctrl+scroll, + and − | Zoom |
| Alt while dragging | Ignore the grid |
| Shift+click | Louder hit in the drum machine, or select several notes |

## License

[GPL-3.0-or-later](LICENSE)
