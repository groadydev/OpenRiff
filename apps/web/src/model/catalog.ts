import type { Role } from './types';

export interface InstrumentInfo {
  id: string;
  name: string;
  /** For synths, must match `def` in `crates/engine/src/instruments/synth.rs`. Drum kits are 100 to 199. */
  engineId: number;
  group: string;
  /** What it sounds like and suits, for people who browse and AIs that can't hear. */
  about: string;
  /** What it usually does in a song. */
  role: Role;
}

export const DRUM_GROUP = 'Drum kits';

type Row = [engineId: number, id: string, name: string, role: Role, about: string];
const group = (name: string, rows: Row[]): InstrumentInfo[] =>
  rows.map(([engineId, id, title, role, about]) => ({ id, name: title, engineId, group: name, role, about }));

/** The first of each group is its most common sound. */
export const INSTRUMENTS: InstrumentInfo[] = [
  ...group('Keys', [
    [1, 'piano', 'Grand piano', 'keys', 'Recorded concert grand. Pop, ballads, jazz, classical, house.'],
    [200, 'upright-piano', 'Upright piano', 'keys', 'Recorded upright, homely and woody. Indie, folk, blues, singer-songwriter.'],
    [201, 'felt-piano', 'Felt piano', 'keys', 'Soft, muted and close. Lo-fi, neoclassical, sad ballads, film. Play it gently.'],
    [202, 'honky-tonk', 'Honky-tonk piano', 'keys', 'Bright and out of tune with itself. Ragtime, saloon, old country, boogie-woogie.'],
    [203, 'electric-grand', 'Electric grand', 'keys', 'Hammered strings through pickups, from the late 70s. Ballads, city pop, new wave.'],
    [204, 'rhodes', 'Rhodes', 'keys', 'Warm, bell-like electric piano. Soul, neo-soul, R&B, jazz fusion, lo-fi, deep house.'],
    [2, 'electric-piano', 'Wurlitzer', 'keys', 'Reedy electric piano that barks when played hard. Soul, 70s pop and rock, indie.'],
    [205, 'pianet', 'Pianet', 'keys', 'Dry, plucky electric piano. 60s and 70s pop, psychedelia.'],
    [206, 'fm-piano', 'Digital piano', 'keys', 'Glassy FM electric piano. 80s and 90s ballads, R&B, city pop, vaporwave, gospel.'],
    [207, 'clavinet', 'Clavinet', 'keys', 'Digital, percussive, funky and wiry. Funk, disco, reggae. Short syncopated sixteenths.'],
    [208, 'harpsichord', 'Harpsichord', 'keys', 'Plucked strings that ignore how hard you play. Baroque, chamber pop, dark hip-hop.'],
    [3, 'organ', 'Pipe organ', 'keys', 'Big church organ. Sacred music, gothic, epic endings.'],
    [209, 'chamber-organ', 'Chamber organ', 'keys', 'Small, soft flute pipes. Renaissance, baroque, quiet hymns.'],
    [78, 'jazz-organ', 'Jazz organ', 'keys', 'Drawbar organ, round and smooth. Soul jazz, reggae bubble, gospel verses, R&B. C2-C6.'],
    [79, 'rock-organ', 'Rock organ', 'keys', 'Full, overdriven drawbar organ. Rock, blues, gospel shouts, ska, prog.'],
    [80, 'house-organ', 'House organ', 'keys', 'Short, hollow organ. House and garage basslines and stabs. C2-C5.'],
    [210, 'accordion', 'Accordion', 'keys', 'Polka, tango, cumbia, norteño, vallenato, zydeco, French, folk.'],
  ]),
  ...group('Guitars', [
    [211, 'acoustic-guitar', 'Acoustic guitar', 'guitar', 'Recorded steel strings. Folk, country, pop, rock, singer-songwriter. Strum by starting each string 0.02 beats later.'],
    [4, 'guitar', 'Classical guitar', 'guitar', 'Nylon strings. Bossa nova, flamenco, Latin, classical, reggaeton, trap loops.'],
    [212, 'clean-guitar', 'Clean electric guitar', 'guitar', 'Pop, indie, funk chops, R&B, worship, afrobeats lines. Add the Shimmer or Clean guitar preset.'],
    [213, 'jazz-guitar', 'Jazz guitar', 'guitar', 'Dark and round neck pickup. Jazz, bossa nova, neo-soul, lo-fi, blues.'],
    [214, 'twang-guitar', 'Twang guitar', 'guitar', 'Hollow body, bright and snappy. Country, rockabilly, surf, spaghetti western, indie.'],
    [215, 'muted-guitar', 'Muted guitar', 'guitar', 'Short, damped clean notes. Funk, disco, highlife, pop pulses.'],
    [216, 'crunch-guitar', 'Overdriven guitar', 'guitar', 'Rock, blues rock, garage, punk, britpop. Power chords, riffs and solos.'],
    [217, 'distorted-guitar', 'Distorted guitar', 'guitar', 'Thick high gain with long sustain. Metal, grunge, hard rock, punk. Power chords (root, fifth, octave) and leads.'],
    [218, 'palm-mute-guitar', 'Palm-muted guitar', 'guitar', 'Tight, chugging distortion. Metal, metalcore, pop punk. Low single notes and power chords.'],
    [219, 'ukulele', 'Ukulele', 'guitar', 'Small nylon strings. Island music, happy folk pop.'],
    [220, 'banjo', 'Banjo', 'guitar', 'Bluegrass rolls in sixteenths, country, folk, Dixieland.'],
    [221, 'strumstick', 'Mountain dulcimer', 'guitar', 'Three droning strings, like a small dulcimer. Appalachian and medieval folk. Stay in one key.'],
  ]),
  ...group('Basses', [
    [6, 'bass', 'Fingered bass', 'bass', 'Round electric bass. Fits nearly everything: pop, soul, reggae, rock, funk.'],
    [222, 'picked-bass', 'Picked bass', 'bass', 'Electric bass with a clear attack. Rock, punk, new wave, indie.'],
    [223, 'bright-bass', 'Bright bass', 'bass', 'Growling round-wound strings. Metal, hard rock, funk, fusion.'],
    [224, 'vintage-bass', 'Vintage bass', 'bass', 'Thick and old. 60s soul, Motown, dub, garage rock.'],
    [225, 'upright-bass', 'Upright bass', 'bass', 'Plucked double bass. Jazz, swing, bluegrass, rockabilly, boom bap, bossa nova.'],
    [60, '808-bass', '808 bass', 'bass', 'Long, tuned 808 that dies away slowly. Trap, drill, phonk, modern R&B. C1-C3. Let notes ring and leave gaps.'],
    [8, 'sub-bass', 'Sub bass', 'bass', 'Pure and deep. Dubstep, drum and bass, amapiano log drum (short notes), R&B. C1-C3.'],
    [7, 'synth-bass', 'Synth bass', 'bass', 'Analog saw bass. Synth-pop, synthwave, electro, disco house. C1-C3.'],
    [61, 'reese-bass', 'Reese bass', 'bass', 'Wide, dark and moving. Drum and bass, jungle, UK garage, techno, neurofunk. E1-E3.'],
    [62, 'acid-bass', 'Acid bass', 'bass', 'Squelching filter. Acid house, acid techno, psytrance. Running sixteenths. C2-C4.'],
    [63, 'growl-bass', 'Growl bass', 'bass', 'Distorted and vocal. Dubstep, riddim, bass house. Short rhythmic notes; the rhythm makes the wobble. C1-C3.'],
    [64, 'fm-bass', 'FM bass', 'bass', 'Clicky and woody. Slap house, UK garage, 90s dance, new jack swing. C1-C3.'],
    [226, 'digital-bass', '80s digital bass', 'bass', 'Slappy digital bass from the 80s. Pop, freestyle, italo disco, city pop.'],
  ]),
  ...group('Orchestra', [
    [13, 'strings', 'String section', 'pad', 'Recorded violins, violas and cellos holding notes. Pop, film, soul, disco.'],
    [227, 'violin', 'Solo violin', 'lead', 'Expressive with vibrato. Classical, folk, country fiddle, tango, ballads.'],
    [228, 'cello', 'Solo cello', 'lead', 'Warm and singing. Classical, film, chamber pop.'],
    [229, 'contrabass', 'Bowed double bass', 'bass', 'Dark orchestral low end. Film, classical.'],
    [230, 'staccato-strings', 'Short strings', 'keys', 'Short bow strokes. Driving film ostinatos in eighths or sixteenths, trap, baroque, pop.'],
    [231, 'pizzicato', 'Pizzicato strings', 'keys', 'Plucked strings. Playful, classical, pop, reggaeton.'],
    [232, 'tremolo-strings', 'Tremolo strings', 'pad', 'Trembling bows for suspense and big build-ups.'],
    [5, 'harp', 'Harp', 'keys', 'Arpeggios and sweeps. Film, classical, R&B intros, Celtic.'],
    [14, 'brass', 'Brass section', 'lead', 'Trumpets and trombones together. Soul, funk, ska, salsa, film, hip-hop.'],
    [233, 'trumpet', 'Trumpet', 'lead', 'Jazz, mariachi, salsa, ska, fanfares.'],
    [234, 'muted-trumpet', 'Muted trumpet', 'lead', 'Thin, smoky harmon mute. Cool jazz, noir, lo-fi, trip-hop.'],
    [235, 'trombone', 'Trombone', 'lead', 'Reggae, ska, big band, New Orleans, banda.'],
    [236, 'french-horn', 'French horn', 'pad', 'Noble and wide. Film themes, classical, fantasy.'],
    [237, 'tuba', 'Tuba', 'bass', 'Banda, polka, New Orleans, marches.'],
    [238, 'timpani', 'Timpani', 'drums', 'Tuned orchestral drums, for the root and fifth.'],
  ]),
  ...group('Winds', [
    [239, 'flute', 'Flute', 'lead', 'Classical, bossa nova, trap and drill loops, folk, Latin charanga.'],
    [240, 'piccolo', 'Piccolo', 'lead', 'Very high and piercing. Marches, orchestra.'],
    [241, 'recorder', 'Recorder', 'lead', 'Medieval, renaissance, folk, cute indie.'],
    [242, 'oboe', 'Oboe', 'lead', 'Reedy and tender. Classical, film, pastoral.'],
    [243, 'clarinet', 'Clarinet', 'lead', 'Classical, swing, klezmer, Dixieland, Balkan.'],
    [244, 'bassoon', 'Bassoon', 'lead', 'Dry, low and a bit comic. Classical, film.'],
    [245, 'soprano-sax', 'Soprano sax', 'lead', 'Smooth jazz, 80s ballads, new age.'],
    [246, 'alto-sax', 'Alto sax', 'lead', 'Jazz, funk, soul, pop solos.'],
    [247, 'tenor-sax', 'Tenor sax', 'lead', 'Breathy. Jazz, soul, rock and roll, R&B, deep house.'],
    [248, 'bari-sax', 'Baritone sax', 'lead', 'Fat and growling. Horn sections, funk, big band, swing.'],
    [249, 'harmonica', 'Harmonica', 'lead', 'Blues, folk, country, western.'],
  ]),
  ...group('World', [
    [250, 'kalimba', 'Kalimba', 'keys', 'Thumb piano. African music, lo-fi, tropical, trap loops.'],
    [251, 'handpan', 'Handpan', 'keys', 'Meditative steel. Ambient, world, organic house. Minor scales.'],
    [252, 'steel-drums', 'Steel drums', 'lead', 'Calypso, soca, tropical house, dancehall pop.'],
    [253, 'balafon', 'Balafon', 'keys', 'West African wooden xylophone. Afro house, mandé, highlife.'],
    [254, 'zither', 'Zither', 'keys', 'Plucked đàn tranh, close to koto and guzheng. East and Southeast Asian music, trap, ambient. Pentatonic.'],
    [255, 'erhu', 'Erhu', 'lead', 'Chinese fiddle, crying and vocal. Chinese music, film, C-pop.'],
    [256, 'psaltery', 'Bowed psaltery', 'lead', 'Icy bowed strings. Medieval, fantasy, folk.'],
    [257, 'bagpipes', 'Bagpipes', 'lead', 'Loud Scottish pipes. Celtic music, marches, folk metal. Add low drones on the root and fifth.'],
    [258, 'ocarina', 'Ocarina', 'lead', 'Round clay flute. Folk, games, fantasy, Andean.'],
  ]),
  ...group('Voices', [
    [259, 'choir', 'Choir', 'pad', 'Several recorded voices singing "ah". Mostly men. Film, gospel, trap, pop pads, phonk.'],
    [260, 'voice', 'Solo voice', 'lead', 'One recorded man holding "ah". Wordless melodies and hooks.'],
    [261, 'synth-choir', 'Synth choir', 'pad', 'Ghostly digital voices. Vaporwave, 80s, trance, ambient.'],
  ]),
  ...group('Mallets and bells', [
    [15, 'bells', 'Glockenspiel', 'lead', 'Bright and small. Pop hooks, trap, Christmas, orchestra.'],
    [16, 'vibraphone', 'Vibraphone', 'keys', 'Soft metal. Jazz, neo-soul, lo-fi, lounge, soundtrack.'],
    [17, 'marimba', 'Marimba', 'keys', 'Warm wood. Tropical house, Latin, minimalism, pop.'],
    [262, 'xylophone', 'Xylophone', 'lead', 'Hard, dry wood. Orchestra, cartoons, ragtime.'],
    [263, 'tubular-bells', 'Tubular bells', 'lead', 'Church-like chimes. Horror, orchestra, Christmas, epic rock.'],
    [264, 'hand-chimes', 'Hand chimes', 'keys', 'Pure, gentle bells. Christmas, ambient, lullabies.'],
    [82, 'celesta', 'Celesta', 'keys', 'Soft magical bells. Film, Christmas, dream pop. C4-C8.'],
    [81, 'music-box', 'Music box', 'keys', 'Fragile and nostalgic. Lullabies, horror, lo-fi, trap. C5-C8.'],
    [265, 'glass-harmonica', 'Glass harmonica', 'pad', 'Rubbed wine glasses. Eerie pads for ambient and film.'],
  ]),
  ...group('Synth leads', [
    [9, 'saw-lead', 'Saw lead', 'lead', 'Classic bright lead. Synthwave, trance, electro.'],
    [65, 'supersaw', 'Supersaw', 'lead', 'Seven wide saws. Trance, big room, future bass, EDM and hyperpop chords and leads.'],
    [66, 'soft-lead', 'Soft lead', 'lead', 'Mellow triangle. R&B, chill, future bass, G-funk, tropical melodies.'],
    [67, 'whistle-lead', 'Whistle lead', 'lead', 'Pure tone with vibrato. The high G-funk whine, theremin, sci-fi, dreamy hooks. C5-C7.'],
    [10, 'square-lead', 'Square lead', 'lead', 'Hollow. 80s, electro, video games.'],
    [68, 'chip-lead', 'Chip lead', 'lead', 'Narrow pulse from old game consoles. Chiptune, hyperpop. Fast arpeggios.'],
    [69, 'chip-triangle', 'Chip triangle', 'bass', 'Plain triangle from old game consoles. Chiptune bass and flutes.'],
    [71, 'hard-lead', 'Hard lead', 'lead', 'Distorted and screaming. Hardstyle, hardcore, rage, industrial.'],
    [0, 'classic', 'Classic synth', 'keys', 'Plain analog synth. Only when an old polysynth is wanted.'],
  ]),
  ...group('Synth keys and pads', [
    [11, 'pad', 'Warm pad', 'pad', 'Analog and soft. Behind nearly any electronic or pop song.'],
    [74, 'air-pad', 'Airy pad', 'pad', 'Breath and shine above the mix. Ambient, chillout, liquid, worship.'],
    [75, 'dark-pad', 'Dark pad', 'pad', 'Deep and brooding. Techno, dark ambient, trap, drill, horror.'],
    [76, 'glass-pad', 'Glass pad', 'pad', 'Digital and shimmering. New age, vaporwave, ambient, trance.'],
    [77, 'sweep-pad', 'Sweep pad', 'pad', 'Opens up over four beats or more. Build-ups, trance, progressive house. Hold long notes.'],
    [266, 'string-machine', 'String machine', 'pad', '70s synthetic strings. Italo disco, krautrock, synthwave, French house.'],
    [267, 'synth-brass', 'Synth brass', 'lead', '80s polysynth brass. Synth-pop, arena rock, city pop, synthwave.'],
    [12, 'pluck', 'Bright pluck', 'lead', 'Short and snappy. Progressive house, trance, pop arpeggios.'],
    [73, 'soft-pluck', 'Soft pluck', 'keys', 'Round and muted. Deep, melodic and tropical house, lo-fi, pop.'],
    [72, 'dark-bell', 'Dark bell', 'keys', 'Metallic, slightly sour bell. Trap, drill, phonk, dungeon melodies. C4-C6.'],
    [70, 'rave-stab', 'Rave stab', 'keys', 'Hard, short chord hit. Rave, hardcore, jungle, techno, UK garage. Minor chords.'],
  ]),
  ...group('Effects and textures', [
    [83, 'riser', 'Noise riser', 'music', 'Rises for as long as you hold it, about two bars. One C4 that ends where the drop starts.'],
    [84, 'fall', 'Noise fall', 'music', 'A crash that sinks away. One C4 where a new section starts.'],
    [85, 'impact', 'Impact', 'music', 'Deep boom. One C3 on the first beat of a drop or a trailer hit.'],
    [86, 'vinyl', 'Vinyl noise', 'music', 'Crackle and hiss of an old record. Lo-fi, boom bap, trip-hop. One C4 held through the whole song.'],
  ]),
  ...group(DRUM_GROUP, [
    [100, 'studio-kit', 'Studio kit', 'drums', 'Recorded, tight and modern. Pop, funk, soul, indie, reggae, country.'],
    [104, 'rock-kit', 'Rock kit', 'drums', 'Recorded, big, roomy and hard. Rock, metal, punk, arena.'],
    [105, 'jazz-kit', 'Jazz kit', 'drums', 'Recorded, open and light, with a singing ride. Jazz, swing, bossa nova, neo-soul, blues.'],
    [106, 'brush-kit', 'Brush kit', 'drums', 'Recorded with brushes, soft. Ballads, jazz, folk, country, singer-songwriter.'],
    [107, 'trap-kit', '808 trap kit', 'drums', 'Booming kick, cracking snare, crisp hats. Trap, drill, modern hip-hop, R&B, phonk.'],
    [108, 'house-kit', '909 house kit', 'drums', 'Punchy electronic kick, noisy clap, metal hats. House, techno, trance, disco house.'],
    [101, 'analog-kit', 'Analog kit', 'drums', 'Small vintage drum machine. Synth-pop, minimal, electro, bedroom pop, early hip-hop.'],
    [102, 'club-kit', 'Club kit', 'drums', 'Loud, layered and driven. EDM, big room, pop drops, dancehall, reggaeton.'],
    [109, 'hard-kit', 'Hard dance kit', 'drums', 'Distorted, tonal kick with a tail. Hardstyle, hardcore, gabber, industrial techno.'],
    [110, 'break-kit', 'Breakbeat kit', 'drums', 'Crunchy sampled drums, tuned up. Jungle, drum and bass, big beat, breaks.'],
    [111, 'boom-bap-kit', 'Boom bap kit', 'drums', 'Fat, dusty kick and snare. 90s hip-hop, trip-hop, jazz rap.'],
    [103, 'lofi-kit', 'Lo-fi kit', 'drums', 'Dull, crushed and soft. Lo-fi hip-hop, chillhop, bedroom pop.'],
    [112, 'eighties-kit', '80s kit', 'drums', 'Gated snare, electronic toms. Synthwave, new wave, power ballads, freestyle.'],
    [113, 'chip-kit', 'Chip kit', 'drums', 'Noise drums from old game consoles. Chiptune.'],
    [114, 'latin-kit', 'Latin percussion', 'drums', 'Pads are: Kick bombo (low tumba), Snare timbale, Clap clap, Closed hat cabasa, Open hat long guiro, Rimshot timbale rim, Low tom low conga, Mid tom low bongo, High tom high bongo, Crash cymbal, Ride agogo high, Tambourine agogo low, Cowbell, Shaker maracas, Claves, Conga open conga. Salsa, cumbia, samba, bachata; often beside a normal kit.'],
    [115, 'world-kit', 'Hand drums', 'drums', 'Pads are: Kick deep frame drum, Snare darbuka slap, Clap clap, Closed hat riq, Open hat sleigh bells, Rimshot darbuka edge, Low tom frame drum, Mid tom cajon bass, High tom cajon slap, Crash finger triangle, Ride woodblock high, Tambourine, Cowbell agogo, Shaker, Claves woodblock low, Conga darbuka open. Middle Eastern, flamenco, African, folk, acoustic sets.'],
    [116, 'orchestral-kit', 'Orchestral percussion', 'drums', 'Pads are: Kick concert bass drum, Snare orchestral snare, Clap slap of wood, Closed hat triangle muted, Open hat triangle, Rimshot snare rim, Low, Mid and High tom low, middle and high drums, Crash clash cymbals, Ride soft cymbal, Tambourine, Cowbell sleigh bells, Shaker, Claves woodblock, Conga gong. Film, classical, marches, trailers.'],
  ]),
];
