# OpenRiff

A free, open-source music studio for Windows, Linux, Android and the browser. If you know BandLab, you'll know your way around.

## What works today

- Audio and MIDI tracks with volume, pan, mute and solo
- Recording from a microphone or instrument, with count-in and metronome
- Choosing the input and channel, testing its level, setting its volume, and hearing yourself live while you record
- 113 instruments, played from your computer keyboard or a MIDI keyboard: 79 recorded (pianos, guitars, basses, a whole orchestra, saxophones, voices, instruments from around the world and more) and 34 synthesizers, from 808s to supersaws
- A drum machine with 17 sampled kits, 16 sounds, patterns up to four bars, and level, tuning and length for each drum
- A piano roll for drawing, moving, resizing and quantizing notes, with velocity and in-key shading
- One button that mixes your tracks and masters the song, in five styles, with a before and after switch and dials for the details
- A home screen with all your songs, where deleted ones can be put back for 30 days
- Quickstart: describe how a song should sound, and an AI makes it
- An AI assistant that can do what you can: write beats, melodies and whole songs, shape sounds, mix and master. Use nearly any AI (see below)
- A guide to over 670 genres and subgenres that the AI reads before it writes: tempo, drum pattern, harmony, instruments, form and mix
- Nine effects for any track: EQ, compressor, noise gate, de-esser, reverb, delay, chorus, distortion, and a guitar and bass amp
- 24 effect presets, plus your own
- Guitar and bass tracks that start with an amp, and monitoring that plays you live through the track's effects
- Importing audio (WAV, MP3, OGG, FLAC, M4A), MIDI files and the sound of videos (MP4), also by drag and drop
- Moving, trimming, slicing, repeating, merging, duplicating and fading regions
- Lyrics and notes, saved with the project
- Undo and redo, automatic saving, and project files you can share
- Downloading a mixdown, every track, or a single track as WAV
- Updating from inside the app

The recordings are part of the app, about 65 MB in total. The browser version loads each instrument's the first time you use it.

Next up: automation, AutoPitch, and collaboration.

## Getting it

Every version is on the [releases page](https://github.com/groadydev/OpenRiff/releases).

| System | File | Good to know |
| --- | --- | --- |
| Windows | `-setup.exe` | Windows may warn that it doesn't know the publisher. Choose **More info**, then **Run anyway**. |
| Linux | `.AppImage` or `.deb` | |
| Android 8 or newer | `_android.apk` | Your phone asks you to allow installing apps from your browser. |

The Mac and iPhone apps are on hold. The last versions with them were [0.3.0](https://github.com/groadydev/OpenRiff/releases/tag/v0.3.0) for Mac and [0.2.0](https://github.com/groadydev/OpenRiff/releases/tag/v0.2.0) for iPhone.

### Updates

OpenRiff looks for a new version when it opens, and once a day after that. It asks GitHub for this and sends nothing about you or your songs. When there is one, choose **Update**. You can also look yourself, or turn this off, under **Menu → Settings**.

- **Windows and Linux** download and install the new version. On Linux, this works with both files.
- **Android** downloads it, then Android asks whether to install it.

Your song is saved first, and updates that aren't signed with OpenRiff's own key are refused.

## Running it

You need [Node.js](https://nodejs.org) 22 or newer and [Rust](https://rustup.rs). The desktop app also needs [Tauri's system requirements](https://tauri.app/start/prerequisites/).

```sh
rustup target add wasm32-unknown-unknown
npm install

npm run dev            # browser version, at http://localhost:5173
npm run desktop        # desktop app
npm test               # all tests

npm run build          # browser version, into apps/web/dist
npm run desktop:build  # an installer for your system, into target/release/bundle
npm run android:build  # Android app
```

The phone apps need [Tauri's requirements for phones](https://tauri.app/start/prerequisites/#configure-for-mobile-targets), including Android NDK 27. An Android app you build yourself gets a test signature, so it can't update one from the releases page.

The browser version is a set of static files, so any web host can serve it. Browsers only allow recording on `https` or `localhost`.

## Using an AI

For a whole new song, choose **New → Quickstart** on the home screen and describe exactly how it should sound.

In a song, open **AI** at the bottom right, connect an AI, and tell it what you want. Everything it does shows up in your song, and **Undo this** takes back a whole answer. These are the ways to connect:

- **An AI app you already have** (desktop app only). OpenRiff finds Claude Code, Codex, Antigravity, Gemini CLI, Cursor, GitHub Copilot, OpenCode, Goose and Grok Build on your computer, and you chat with them right in the sidebar. They use your own account and plan there, and OpenRiff never sees your sign-in. Claude Code and Codex get nothing but OpenRiff's tools. The others keep their own tools and settings, but OpenRiff turns down what they ask to do outside the song.
- **Sign in with Google** for Gemini (desktop app only), with a free or paid account. Google only allows this through its own AI app, [Antigravity](https://antigravity.google), so OpenRiff shows how to install that first. In the browser and on phones, **Get Gemini with Google** opens the page where you sign in and create a key instead.
- **Sign in with [Puter](https://puter.com)** (browser version only). It needs no key, and a free account comes with some AI every month.
- **Sign in with [OpenRouter](https://openrouter.ai)**. One account gives you hundreds of AIs. The free ones allow 50 requests a day, and a whole song takes many of them.
- **Your own key or a local AI.** Gemini and Cohere have free keys, and Ollama and LM Studio are free on your own computer. OpenRiff also works with Claude, OpenAI, Grok, Mistral, DeepSeek and Groq, and with any other service that has an OpenAI-compatible address.

If you'd rather stay in an app such as Claude Desktop, turn on **Let AI apps control OpenRiff** in the AI settings of the desktop app and follow the steps there. It uses the [Model Context Protocol](https://modelcontextprotocol.io) (MCP).

The AI you choose gets your messages and the song's tracks, notes, settings and lyrics, but never your recordings. It checks how the song sounds before it's done: every AI gets a report on the instruments, playing, notes and mix, and those that can hear (Gemini, and many on OpenRouter) also get up to a minute of the song's instruments as sound. The desktop app keeps your key in the system's password store. The browser version keeps it in the browser, so only connect there on a device you trust.

## How it fits together

| Folder | What's in it |
| --- | --- |
| `crates/engine` | The audio engine: plays, mixes and renders. Plain Rust with no dependencies. |
| `crates/engine-wasm` | Wraps the engine for the browser's audio thread. |
| `apps/web` | The interface (React), project model and files. Used by both versions. |
| `apps/web/src/ai` | The AI assistant. `actions.ts` has everything an AI can do, for both the sidebar and MCP. `genres` has the genre guide, with a line for each genre. |
| `apps/desktop` | The apps (Tauri). On computers they run the engine natively on your sound card. On phones the interface runs it, as in the browser. |
| `apps/desktop/src/update.rs` | Updating. `pages.rs` next to it is for the iPhone app, which is on hold. |
| `tools/sounds` | Makes the instruments in `apps/web/public/sounds` from the original recordings. You only need it to change them. |

They all run the same engine and interface. `apps/web/src/audio/backend.ts` is the line between them: `web.ts` and `native.ts` are its two implementations.

## Making a release

GitHub builds every system on each push to `main` (see `.github/workflows/build.yml`). To make a release:

1. Change `version` in `Cargo.toml`, run `cargo check` so `Cargo.lock` follows, write what's new in `CHANGELOG.md`, and push. OpenRiff shows that text with the update.
2. Push a tag with the same version, for example `git tag v0.2.0` and `git push origin v0.2.0`.
3. GitHub makes a draft release with everything signed. Check it, then publish it on GitHub or by pushing a tag such as `publish-v0.2.0`. From then on, OpenRiff offers it to everyone.

Releases are signed with keys that only the project's owner has. They go in the repository's settings under **Secrets and variables → Actions**:

| Secret | What it is |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | The contents of the private key from `npx tauri signer generate`. Its public half is in `apps/desktop/tauri.conf.json`. |
| `ANDROID_KEYSTORE` | The Android keystore, as base64. Its key is called `openriff`. |
| `ANDROID_KEYSTORE_PASSWORD` | The keystore's password. |

Keep a copy of them somewhere safe. Apps that people have installed only accept updates signed with the same keys.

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
| Grand piano, pipe and chamber organ, harpsichord, clavinet, harp, mallets and bells, tenor sax, recorder, harmonica, zither, dulcimer, psaltery, kalimba, balafon, timpani, and most Latin, world and orchestral percussion | [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | CC0 |
| Strings, solo violin and double bass, brass, flute, piccolo, oboe, clarinet, bassoon | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) | CC0 |
| Wurlitzer, Pianet, electric grand | [E-Pianos by Greg Sullivan](https://github.com/sfzinstruments/GregSullivan.E-Pianos), mapped by kinwie. Trimmed, tuned, leveled and compressed. | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Rhodes | Based on [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeffrey Learman. Trimmed, tuned, leveled and compressed. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Soprano, alto and baritone sax | [MTG Solo Saxophones](https://github.com/sfzinstruments/MTG.SoloSax) by the Music Technology Group, mapped by kinwie. Trimmed, looped, tuned, leveled and compressed. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Classical, clean, muted, jazz and distorted guitars, ukulele, fingered, picked and 80s bass, upright and digital piano, accordion, bagpipes, handpan, ocarina, synth strings, brass and choir, analog drums | [FreePats](https://github.com/freepats): `spanish-classical-guitar`, `electric-guitar-FSBS`, `ukulele1`, `electric-bass-YR`, `lately-bass`, `upright-piano-KW`, `fm-piano1`, `button-accordion-HN`, `bagpipe`, `hang-D-minor`, `ocarina1`, `synth-strings-1`, `synth-brass-1`, `synth-pad-choir`, `synthesizer-percussion` | CC0 |
| Acoustic and twang guitar, bright and vintage bass, cello | [Karoryfer Samples](https://github.com/sfzinstruments): `shinyguitar`, `black-and-green-guitars`, `growlybass`, `black-and-blue-basses`, `cello` (with bigcat) | CC0 |
| Upright bass, banjo, erhu, voice and choir | [`dsmolken.double-bass`](https://github.com/sfzinstruments/dsmolken.double-bass), [`ganjo`](https://github.com/sfzinstruments/ganjo), [`aliexpress-erhu`](https://github.com/sfzinstruments/aliexpress-erhu), [`legato_vocal_tutorial`](https://github.com/sfzinstruments/legato_vocal_tutorial) | CC0 |
| Steel drums | [`jlearman.SteelDrum`](https://github.com/sfzinstruments/jlearman.SteelDrum) | Public domain |
| Recorded drum kits and percussion | [Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums) by Karoryfer Samples, [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples, [Body Percussion](https://github.com/sfzinstruments/body_percussion) | CC0 |

The 808, 909, hard dance and chip kits are made from scratch by `tools/sounds/build.py`. The synthesizers are part of the engine.

## License

[GPL-3.0-or-later](LICENSE) for the code. The sounds keep the licenses above.
