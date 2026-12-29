import { family } from './family';

export default [
  family({
    name: 'House', sounds: 'house-kit bass piano house-organ strings pad',
    about: 'Four-on-the-floor dance music from Chicago, built on loops that evolve.',
    harmony: 'Minor sevenths and ninths, two or four chords that loop, often moved in parallel. Offbeat or syncopated stabs.',
    bass: 'Syncopated and off the kick, answering it between the beats. Root, octave and flat seventh.',
    melody: 'Short vocal-like hooks, piano riffs or organ stabs of one or two bars.',
    form: 'Drum intro 16 bars, groove 16, breakdown without kick 16, drop 32, outro 16. Add or remove one part every 8 bars.',
    mix: 'loud. Kick and bass in front, bass ducks under the kick.', avoid: 'Rock drums, busy chord changes, a kick that stops during the groove.',
  }, `
House = house music, classic house | 120-128 | house | house-kit bass piano house-organ strings | Steady kick, claps on 2 and 4, open hats between. Minor seventh stabs on piano or organ.
Chicago house = jackin house, jack | 118-125 | house | house-kit analog-kit synth-bass piano string-machine | Raw drum machines, simple repeated bass, toms and claps up front. One idea, played for long.
Deep house = | 118-124 | deep-house | house-kit rhodes bass jazz-organ pad tenor-sax | Warm minor ninth chords, soft drums with swing, round bass. Jazzy and unhurried.
Lo-fi house = outsider house | 118-125 | deep-house | lofi-kit rhodes synth-bass soft-pluck vinyl | Dusty drums, hazy detuned chords, nostalgic short loops. Dull top end.
Acid house = | 120-128 | acid | house-kit acid-bass | The squelching bass is the lead: one bar of sixteenths with octave jumps and accents. Turn its tone up and down between sections.
Garage house = new jersey sound, us garage, jersey garage | 120-126 | garage-house | house-kit house-organ piano bass strings choir | Gospel feeling, swung drums, organ bass, major and minor sevenths, soulful hooks.
Soulful house = gospel house | 120-125 | garage-house | house-kit rhodes piano bass strings brass choir | Rich gospel chords with passing diminished chords, live-feeling bass, horns answering the voice.
Disco house = filter house, funky house | 122-128 | nu-disco | house-kit bass strings muted-guitar brass | A one or two bar loop as if cut from a disco record. Sweep its tone from dark to bright.
French house = french touch | 118-128 | nu-disco | house-kit bass string-machine muted-guitar rhodes | Filtered funk loop with heavy pumping. Slap-like octave bass, long builds by opening the tone.
Piano house = italo house | 122-128 | house | house-kit piano synth-bass strings voice | Bright, loud syncopated major and minor triads on piano, 3-3-2 rhythm. Euphoric.
Tech house = | 124-130 | tech-house | house-kit fm-bass dark-bell world-kit | Groovy drums, rubbery one bar bass, hardly any chords, percussion fills. Short silly hooks.
Bass house = | 125-130 | tech-house | club-kit growl-bass sub-bass rave-stab | Distorted talking bass lines with gaps, garage swing, hard drops, dark.
Progressive house = prog house | 122-128 | house | house-kit pluck supersaw pad synth-bass sweep-pad | Long melodic builds. A plucked arpeggio grows over 32 bars into a wide chord theme. Emotional chords such as vi-IV-I-V.
Melodic house = melodic house and techno, afterlife style | 120-125 | minimal | house-kit soft-pluck dark-pad reese-bass glass-pad | Minor arpeggios in sixteenths that shift slowly, dark pads, restrained drums, huge breakdown.
Organic house = downtempo house, desert house | 110-122 | afro-house | world-kit house-kit handpan zither flute dark-pad bass | Hand drums, plucked ethnic strings, long droning minor or phrygian harmony, patient.
Tropical house = trop house | 100-115 | deep-house | house-kit marimba soft-pluck steel-drums piano sub-bass flute | Sunny major chords, marimba or flute hook, pumping soft pads, gentle kick.
Slap house = brazilian bass, car music | 120-126 | house | club-kit fm-bass piano voice dark-pad | Hollow, plucky bass that plays the riff on the offbeats in minor. Sparse verse, bass drop.
Future house = | 125-130 | house | house-kit fm-bass rave-stab supersaw | Metallic bouncing bass melody in the drop, swung hats, clean and punchy.
Afro house = | 118-124 | afro-house | world-kit house-kit balafon dark-pad sub-bass voice | Layers of hand drums in 3-2 patterns, few chords, chants, deep hypnotic bass.
Latin house = tribal house | 124-130 | tech-house | latin-kit house-kit piano brass bass | House kick below congas, timbales and cowbell. Piano montuno in octaves, brass shouts.
Hip house = | 118-126 | house | house-kit synth-bass piano rave-stab | House beat made for rap, breakbeat layered in, short stabs.
Microhouse = minimal house | 122-128 | minimal | analog-kit sub-bass soft-pluck | Tiny clicks and cut-up sounds, much space, details change all the time.
Electro house = dutch house, complextro | 125-130 | edm | club-kit growl-bass hard-lead supersaw | Fat distorted bass riff in the drop, noisy builds, big kick.
Big room = big room house, festival edm, mainstage | 126-132 | edm | club-kit supersaw hard-lead impact riser | Emotional chord breakdown, snare roll build over 8 or 16 bars, then an almost empty drop with a tonal kick and a simple lead.
Melbourne bounce = | 126-130 | bounce | club-kit fm-bass hard-lead brass | Offbeat bouncing bass and brassy hook on the offbeats, playful.
Ghetto house = booty house, juke house | 125-145 | house | analog-kit synth-bass | Bare drum machine, toms, repeated phrase, fast and raw.
Ballroom = vogue house, vogue beat | 125-134 | house | club-kit brass rave-stab impact | A crash on every fourth beat, sharp stabs, drums that answer the dancers.
Eurodance = euro house, 90s dance, hi-nrg eurodance | 125-145 | edm | house-kit supersaw synth-bass piano rave-stab | Offbeat bass, minor key synth riff that everyone can sing, rap verse and sung chorus. Chords like Am-F-G-C.
Amapiano = piano music, yanos | 108-115 | amapiano | world-kit house-kit sub-bass rhodes piano air-pad | The log drum is lead and bass: short, sliding sub-bass notes in syncopated bursts, silent on many first beats. Jazzy seventh chords, busy shakers, soft kick, long intro.
Gqom = | 124-128 | gqom | hard-kit world-kit dark-pad rave-stab | Dark and raw. Broken kicks in groups of three, no steady four, drones and shouts, almost no harmony.
Ghettotech = detroit bass, ghetto tech | 145-160 | electro | analog-kit synth-bass rave-stab | Ghetto house and electro at high speed: 808 kicks, rude short hooks, hardly any chords.
Bubblin house = dirty dutch | 125-130 | edm | club-kit latin-kit hard-lead fm-bass | High squealing lead with slides over Caribbean percussion.
`),
  family({
    name: 'Techno', sounds: 'house-kit dark-pad reese-bass rave-stab',
    about: 'Hypnotic, mechanical dance music from Detroit where texture and rhythm matter more than melody.',
    harmony: 'Often one minor chord or a single note. Tension from semitones and tritones, not progressions.',
    bass: 'Rumbling low notes between the kicks, on one or two pitches.',
    melody: 'Loops of one to three notes, with lengths such as 3 or 5 sixteenths that drift against the bar.',
    form: 'Slow layering in blocks of 16 or 32 bars. Remove the kick for 4 to 8 bars before it hits again.',
    mix: 'loud. Kick dominates, all else dark and spacious.', avoid: 'Pop chord progressions, big sing-along melodies, claps with reverb from pop.',
  }, `
Techno = | 128-138 | techno | house-kit dark-pad reese-bass rave-stab | Pounding kick, offbeat hats, a hypnotic loop that slowly changes.
Detroit techno = | 125-135 | techno | house-kit string-machine synth-bass pad rave-stab | Futuristic soul: minor seventh and ninth pads, machine funk drums, syncopated stabs.
Minimal techno = minimal | 122-130 | minimal | analog-kit sub-bass soft-pluck | Few sounds with great detail, dry and swinging, tiny changes.
Dub techno = | 115-128 | minimal | house-kit sub-bass rhodes dark-pad | One minor chord stab drowned in delay and reverb, soft kick, deep sub, endless.
Acid techno = | 130-145 | acid | house-kit hard-kit acid-bass | Hard kick with one or two screaming acid lines that weave into each other.
Hard techno = schranz | 140-160 | hard-techno | hard-kit reese-bass rave-stab hard-lead | Distorted rolling kick, relentless hats, rave stabs, screams.
Industrial techno = | 130-150 | industrial | hard-kit growl-bass dark-pad impact | Metallic, broken or straight, noise and distortion, bleak.
Melodic techno = | 120-128 | techno | house-kit reese-bass soft-pluck dark-pad sweep-pad | Minor arpeggio theme, cinematic breakdown, deep rolling bass.
Peak time techno = driving techno | 130-140 | techno | house-kit reese-bass sweep-pad hard-lead riser | Rolling offbeat bass, big tension, one memorable synth hook.
Hypnotic techno = deep techno, mental techno | 128-138 | techno | house-kit dark-pad reese-bass world-kit | Polyrhythms of 3 against 4, no breakdowns, trance-like.
Tribal techno = | 128-140 | tech-house | world-kit house-kit reese-bass | Rolling toms and hand drums lead, little harmony.
Birmingham techno = uk techno | 130-142 | hard-techno | hard-kit reese-bass | Loop-based, noisy, tightly compressed, sinister.
Bleep techno = bleep and bass | 115-125 | breaks | analog-kit sub-bass square-lead | Pure bleeping melodies in minor over huge sub bass.
Ambient techno = | 90-125 | minimal | analog-kit air-pad glass-pad soft-pluck sub-bass | Wide pads and soft arpeggios over a gentle beat, listening music.
Electro = electro funk, techno bass | 110-135 | electro | analog-kit synth-bass square-lead synth-choir | Syncopated drum machine without steady four, robot melodies in minor, sixteenth bass.
EBM = electronic body music | 110-130 | techno | analog-kit eighties-kit synth-bass hard-lead | Muscular sixteenth bass line, military drums, shouted phrases.
Electroclash = | 120-130 | synth-pop | analog-kit synth-bass square-lead | Cold 80s synths with a sleazy punk attitude, spoken voice.
Free tekno = tekno, tribe, freetekno, spiral tribe | 150-180 | hard-techno | hard-kit acid-bass rave-stab | Sound system rave: hard round kick, hypnotic one-bar loops, acid lines.
Hardtek = raggatek, frenchtek, tribecore | 165-190 | bounce | hard-kit acid-bass square-lead muted-guitar | Bouncing distorted kick with a melodic offbeat. Raggatek adds ragga vocals and skank chords.
`),
  family({
    name: 'Trance', sounds: 'house-kit supersaw synth-bass pluck sweep-pad',
    about: 'Melodic, euphoric dance music with long build-ups.',
    harmony: 'Minor key with lifting chords, i-VI-III-VII or i-VI-VII-v. Change chord every bar or two.',
    bass: 'Rolling offbeat notes, root on the three sixteenths after each kick.',
    melody: 'Long singable lead of 8 or 16 bars, and sixteenth arpeggios of the chords.',
    form: 'Intro 32 bars, theme hints, long breakdown with pads and lead alone, snare roll, full climax 32 bars, outro.',
    mix: 'loud. Wide leads with delay and long reverb.', avoid: 'Swing, half-time drums, bluesy notes.',
  }, `
Trance = | 132-140 | trance | house-kit supersaw synth-bass pluck sweep-pad | Offbeat bass, arpeggios, a huge breakdown and an emotional lead.
Uplifting trance = epic trance, euphoric trance | 136-142 | trance | house-kit supersaw synth-bass pluck strings choir | The most emotional kind: orchestral breakdown, piano, then soaring supersaw melody.
Progressive trance = | 126-134 | trance | house-kit pluck reese-bass sweep-pad air-pad | Slower, deeper and groovier with subtle melody.
Vocal trance = | 130-138 | trance | house-kit supersaw piano synth-bass pad voice | Song structure with verses and choruses, the lead repeats the vocal melody.
Tech trance = | 136-145 | hard-techno | house-kit rave-stab acid-bass supersaw | Techno drums, hard stabs, a trance breakdown.
Acid trance = | 135-145 | acid | house-kit acid-bass supersaw pad | Layers of acid lines rising over pads.
Goa trance = | 140-150 | psytrance | house-kit acid-bass zither synth-bass sweep-pad | Eastern scales (phrygian dominant), several winding sixteenth melodies on top of each other, one key throughout.
Psytrance = psychedelic trance, full on | 138-148 | psytrance | house-kit acid-bass synth-bass fall riser | Bass on every sixteenth between the kicks (x: .xxx.xxx.xxx.xxx), one root note, strange zaps, no chord changes.
Progressive psytrance = prog psy, zenon | 130-138 | psytrance | house-kit synth-bass soft-pluck dark-pad | Triplet bass feel, slower and smoother, tribal details.
Dark psytrance = forest psy, darkpsy | 146-160 | psytrance | hard-kit acid-bass dark-pad | Eerie organic sounds, fast rolling bass, no melody.
Hi-tech psytrance = psycore | 160-200 | psytrance | hard-kit acid-bass hard-lead | Extremely fast and glitchy.
Dream trance = dream house | 125-138 | trance | house-kit piano pad strings synth-bass | A simple, sad piano melody in minor over a gentle trance beat.
Hard trance = | 140-155 | trance | hard-kit supersaw rave-stab synth-bass | Harder kick, aggressive leads, reverse bass.
Hands up = dancecore | 138-150 | trance | club-kit supersaw synth-bass | Pumping offbeat bass, very catchy major or minor hooks, pitched-up vocals.
Balearic trance = ibiza trance | 125-134 | trance | house-kit guitar flute pad synth-bass | Classical guitar, sunrise pads, relaxed.
`),
  family({
    name: 'Hard dance', sounds: 'hard-kit hard-lead supersaw rave-stab choir',
    about: 'Fast, distorted dance music where the kick is also the bass.',
    harmony: 'Minor, anthem-like: i-VI-III-VII. In the hardest kinds there is no harmony.',
    bass: 'The tail of the distorted kick. Tune the kick to the root with set_drum_sound, and use an offbeat reverse bass otherwise.',
    melody: 'Big, simple anthems in quarter notes and eighths, doubled in octaves.',
    form: 'Intro, hard part, melodic break with strings or piano, build, climax with melody and kick together, second darker climax.',
    mix: 'loud. The kick is loudest of all.', avoid: 'Soft drums, long bass notes under the kick.',
  }, `
Hardstyle = | 150-155 | hardstyle | hard-kit hard-lead supersaw choir strings | Distorted pitched kick, screeches, reverse bass, euphoric breakdown.
Euphoric hardstyle = | 150-155 | hardstyle | hard-kit supersaw hard-lead piano strings voice | A heroic minor melody is the centre.
Rawstyle = raw hardstyle | 150-160 | hardstyle | hard-kit growl-bass hard-lead dark-pad | Darker, screeching, with kick rolls and hardly any melody.
Jumpstyle = | 140-150 | hardstyle | hard-kit synth-bass hard-lead | Bouncy with offbeat bass, playful riffs.
Gabber = gabba, early hardcore | 160-190 | hardcore | hard-kit rave-stab hard-lead | Overdriven kick on each beat, hoover-like stabs, shouts.
Happy hardcore = 4-beat, uk hardcore, bouncy hardcore | 160-180 | hardcore | hard-kit piano supersaw synth-bass voice | Major key piano and supersaws, sped-up vocals, pure joy.
Frenchcore = | 185-220 | hardcore | hard-kit hard-lead supersaw | Rolling offbeat kick bass at very high speed, with melodies.
Speedcore = | 250-300 | hardcore | hard-kit hard-lead | Extreme tempo, kicks become a tone.
Industrial hardcore = | 160-180 | hardcore | hard-kit growl-bass impact dark-pad | Cold, broken kicks, machine noise, horror.
Hardcore techno = mainstream hardcore | 160-175 | hardcore | hard-kit hard-lead choir strings | Heavy kicks with epic choirs and melodies.
Breakcore = | 160-240 | jungle | break-kit reese-bass harpsichord strings | Cut-up jungle breaks with chaos, distortion and classical or anime samples. Change the beat every bar.
Makina = | 150-180 | hardstyle | hard-kit supersaw synth-bass | Spanish and fast, bright melodies in bouncy eighths.
Hard house = uk hard house, donk, hard nrg | 145-155 | hardstyle | house-kit fm-bass rave-stab brass | Offbeat donk bass, hoover sounds, long rolls.
Lento violento = | 80-110 | hardstyle | hard-kit synth-bass hard-lead square-lead | Italian: hardstyle kicks at a slow walk, simple stubborn riff.
Dubstyle = | 140-150 | dubstep | hard-kit growl-bass hard-lead supersaw | Hardstyle kicks and leads in a half-time dubstep rhythm.
Terrorcore = terror | 200-280 | hardcore | hard-kit hard-lead dark-pad | Aggressive horror atmospheres over extremely fast distorted kicks.
Mashcore = j-core | 170-220 | hardcore | hard-kit break-kit supersaw chip-lead piano | Playful chopped-up hardcore with breakbeats, anime-bright chords and sudden edits.
Crossbreed = hardcore drum and bass | 170-180 | hardcore | hard-kit break-kit reese-bass growl-bass | Gabber kicks combined with neurofunk basses and breaks.
`),
  family({
    name: 'Drum and bass', sounds: 'break-kit reese-bass sub-bass pad',
    about: 'Fast breakbeats over slow, heavy bass, from Britain.',
    harmony: 'Minor sevenths and ninths that move at half speed, or a single dark note.',
    bass: 'Long sub notes or moving Reese lines in half time. Leaves room for the snare.',
    melody: 'Sparse pads, vocal snippets and slow themes. Drums carry the energy.',
    form: 'Intro 32 bars, build, drop 32 to 64 bars, breakdown, second drop with a variation, outro. Drop on a phrase of 16.',
    mix: 'loud. Snare on 2 and 4 very clear, sub in mono.', avoid: 'Four-on-the-floor kick, slow-feeling hats, kick on every beat.',
  }, `
Drum and bass = dnb, drum n bass, d&b, drum'n'bass | 170-176 | drum-and-bass | break-kit reese-bass sub-bass pad | Two-step beat: kick on 1 and the "and" of 3, snare on 2 and 4.
Liquid drum and bass = liquid funk, liquid | 170-175 | liquid | break-kit rhodes piano sub-bass air-pad strings voice | Soulful jazz chords (maj7, m9), rolling drums, warm and emotional.
Jungle = ragga jungle | 160-170 | jungle | break-kit sub-bass rave-stab pad | Chopped breakbeats with ghost notes and reversed order, reggae bass line, dub sirens and time-stretched pads. Vary each bar.
Neurofunk = neuro | 172-178 | drum-and-bass | break-kit growl-bass reese-bass dark-pad impact | Twisting distorted bass phrases, precise drums, sci-fi dread.
Techstep = | 170-175 | drum-and-bass | break-kit reese-bass dark-pad | Cold and stripped, dark Reese, mechanical beat.
Jump up = jump-up | 172-176 | drum-and-bass | break-kit growl-bass sub-bass | Bouncy, wobbling one or two bar bass riffs, rowdy.
Atmospheric drum and bass = intelligent dnb, atmospheric jungle | 160-172 | jungle | break-kit air-pad rhodes sub-bass glass-pad flute | Deep space pads over intricate breaks, calm.
Darkstep = darkcore dnb | 170-180 | drum-and-bass | break-kit reese-bass rave-stab dark-pad | Horror mood, hard breaks, dissonance.
Halftime drum and bass = halftime | 165-175 | halftime-dnb | break-kit trap-kit growl-bass reese-bass dark-pad | Snare on 3, feels like slow hip-hop with fast details.
Dancefloor drum and bass = | 172-176 | drum-and-bass | break-kit supersaw reese-bass piano voice | Big singable choruses, supersaw drops.
Sambass = brazilian drum and bass | 170-176 | liquid | break-kit latin-kit guitar bass flute rhodes | Bossa nova guitar and chords over rolling drums.
Drumfunk = | 160-175 | jungle | break-kit bass dark-pad | The edited drum solo is the song.
Hardcore breakbeat = breakbeat hardcore, 90s rave, oldskool rave | 140-160 | breaks | break-kit rave-stab piano sub-bass supersaw | Sped-up breaks with kick on each beat, minor stabs moved in parallel, euphoric piano, pitched-up voices.
Drumstep = | 170-178 | halftime-dnb | break-kit growl-bass supersaw sub-bass | Drum and bass tempo with half-time drums and dubstep basses.
`),
  family({
    name: 'UK garage and bass', sounds: 'house-kit sub-bass reese-bass house-organ rave-stab',
    about: 'British club music with swing and deep bass.',
    harmony: 'Minor sevenths, stabs on offbeats, R&B chords in garage, single dark notes in dubstep.',
    bass: 'Deep, with rhythm and rests. Often the main hook.',
    melody: 'Chopped vocals, organ stabs, short synth motifs.',
    form: 'Intro 16, build 8 to 16, drop 32, breakdown, second drop, outro.',
    mix: 'loud. Sub in mono and very strong.', avoid: 'Straight, stiff hats in garage; a kick on every beat in dubstep.',
  }, `
UK garage = ukg, garage | 130-135 | 2-step | house-kit house-organ sub-bass rhodes voice | Shuffled, skipping drums, warped bass, sweet chopped vocals.
2-step garage = 2-step, two step | 130-135 | 2-step | house-kit sub-bass rhodes strings pluck | Kick left out on beats 2 and 3, strong swing, R&B chords.
Speed garage = | 128-135 | garage-house | house-kit reese-bass rave-stab house-organ | Four-on-the-floor with a sliding, warping Reese bass and dub noises.
Future garage = | 130-140 | 2-step | lofi-kit sub-bass air-pad piano vinyl | Rainy and lonely. Off-grid soft drums, distant voices, deep pads.
Bassline = bassline house, 4x4, niche | 135-142 | bassline | club-kit growl-bass reese-bass house-organ | Four-on-the-floor with loud wobbling bass riffs.
Dubstep = deep dubstep, uk dubstep, 140 | 138-142 | dubstep | trap-kit sub-bass reese-bass dark-pad | Half-time, snare on 3, vast space, sub bass as lead, dub echoes.
Brostep = american dubstep, heavy dubstep | 140-150 | brostep | club-kit growl-bass hard-lead supersaw impact riser | Aggressive bass sounds that talk and answer each other. Change the bass rhythm every half bar. Melodic intro.
Riddim = riddim dubstep | 140-150 | brostep | club-kit growl-bass impact | One repetitive triplet bass phrase, minimal and heavy.
Melodic dubstep = | 140-150 | brostep | club-kit supersaw piano growl-bass strings voice | Tearful chords and lead, huge supersaw drop with half-time drums.
Future bass = | 140-170 | future-bass | trap-kit supersaw sub-bass soft-lead dark-bell | Bright pulsing supersaw chords (maj7, add9, borrowed chords) with rhythm in the volume, cute vocal chops, half-time.
Kawaii future bass = | 150-170 | future-bass | trap-kit chip-lead supersaw music-box bells sub-bass | Future bass with game sounds and Japanese pop chords (IV-V-iii-vi).
Grime = | 138-142 | drill | trap-kit square-lead sub-bass strings chip-lead | Eight-bar sections, icy square synths, strange gaps, aggression for MCs.
UK funky = funky house uk | 126-132 | afro-house | house-kit world-kit sub-bass strings piano | Syncopated African and Caribbean drums under house chords.
Wave = hardwave | 130-150 | trap | trap-kit reese-bass dark-bell glass-pad supersaw | Melancholic minor synths, trap drums, cold and beautiful.
Breakbeat = breaks, nu skool breaks | 125-140 | breaks | break-kit reese-bass rave-stab | Funky broken drums in place of the four kick, bass riffs.
Big beat = | 110-130 | big-beat | break-kit acid-bass crunch-guitar rock-organ | Heavy looped breaks, rock riffs, distorted bass, party samples.
Broken beat = bruk | 110-130 | breaks | jazz-kit rhodes bass brass pad | Jazz fusion chords over limping, syncopated drums.
Deathstep = | 140-150 | brostep | club-kit growl-bass distorted-guitar choir impact | The heaviest dubstep: metal growls, tritones, horror introduction.
Tearout = tear out dubstep | 140-150 | brostep | club-kit growl-bass hard-lead brass impact | Harsh, fast-changing basses that tear through every beat of the drop, brassy stabs.
`),
  family({
    name: 'Trap and club bass', sounds: 'trap-kit 808-bass sub-bass brass hard-lead',
    about: 'American and global club styles with heavy drums.',
    harmony: 'Minor or phrygian, one or two chords.', bass: '808 or sub that follows the kick.',
    melody: 'Short loud riff in the drop, often two bars.', form: 'Intro 8 to 16, build 8 with rising snare roll, drop 16, break, second drop.',
    mix: 'loud', avoid: 'Long chord progressions in the drop.',
  }, `
EDM trap = trap edm, festival trap | 140-150 | trap | trap-kit 808-bass brass hard-lead rave-stab riser | Half-time drop with an exotic lead or brass riff, huge 808s and snare rolls.
Hybrid trap = | 140-150 | brostep | club-kit 808-bass growl-bass brass impact | Trap drums with dubstep basses.
Jersey club = | 130-140 | jersey-club | club-kit sub-bass rave-stab voice | Five kicks a bar ending in triplet feeling, bed squeak-like percussion, chopped vocals.
Baltimore club = bmore | 125-135 | baltimore-club | break-kit brass rave-stab | Break loop with the club kick pattern, call-outs, brass stabs.
Philly club = | 140-155 | jersey-club | hard-kit rave-stab sub-bass | Jersey club, but faster and harder.
Footwork = juke, chicago footwork | 155-165 | footwork | trap-kit sub-bass rhodes | Syncopated toms and kicks in threes, half-time clap, soul samples cut tiny.
Moombahton = | 105-112 | moombahton | club-kit growl-bass hard-lead brass | Dutch house sounds at reggaeton speed and rhythm.
Baile funk = funk carioca, brazilian funk, funk brasileiro | 128-135 | baile-funk | club-kit brass voice hard-lead | Syncopated clap and tom pattern, shouted voice, almost no harmony, one tiny melodic hook.
Funk mandelão = mandelao, brazilian phonk, funk automotivo | 130-140 | baile-funk | hard-kit hard-lead 808-bass | Extremely loud and distorted beat, one screaming note riff.
Kuduro = angolan kuduro | 130-145 | kuduro | club-kit world-kit square-lead | Frantic kicks in threes, whistles, short synth loop.
Midtempo bass = midtempo | 90-110 | industrial | club-kit growl-bass dark-pad impact | Slow, menacing industrial bass with cinematic breaks.
Glitch hop = | 90-110 | big-beat | break-kit growl-bass synth-bass bari-sax | Funky swung hip-hop with cut-up bass.
Lo-fi beats club = wonky, beat scene | 80-100 | neo-soul | lofi-kit synth-bass square-lead rhodes | Drums off the grid, wobbly synths, jazzy chords.
Hyperpop = | 130-170 | hyperpop | club-kit supersaw 808-bass chip-lead hard-lead dark-bell voice | Exaggerated pop: sugary melody, distorted 808, sudden changes, high voices.
Digicore = | 140-180 | trap | trap-kit 808-bass chip-lead dark-bell pluck | Trap and emo melodies with game sounds, bright and nervous.
Dariacore = hyperflip, scenecore | 150-190 | hyperpop | break-kit club-kit supersaw chip-lead 808-bass | Hyperactive collage: Jersey club, breakcore and pop hooks that change every few bars. Write your own hooks.
Glitchcore = | 140-170 | hyperpop | trap-kit chip-lead 808-bass glass-pad pluck | Hyperpop with stutters: repeat tiny fragments in 32nds, drop beats out suddenly.
`),
  family({
    name: 'Ambient and downtempo', sounds: 'air-pad glass-pad felt-piano dark-pad',
    about: 'Atmosphere first. For listening more than dancing.',
    harmony: 'Slow: one chord for two to eight bars. Suspended, add9 and major seventh chords, open fifths, modal.',
    bass: 'Long deep notes or none.', melody: 'A few notes with much space and long reverb.',
    form: 'Slow swells rather than sections. Layers enter and leave over 8 to 16 bars and overlap.',
    mix: 'natural. Quiet, wide and deep, with the Dreamy or Concert hall preset.', avoid: 'Drums in pure ambient, sudden cuts, crowded parts.',
  }, `
Ambient = | 60-90 | none | air-pad glass-pad felt-piano hand-chimes | No beat. Drifting chords and single notes with long tails.
Dark ambient = | 50-80 | none | dark-pad glass-harmonica contrabass impact | Low drones, dissonance, distant bangs, dread.
Drone = | 40-70 | none | dark-pad chamber-organ contrabass | One chord held for minutes, tone changes slowly.
Space ambient = space music, cosmic | 50-80 | none | glass-pad air-pad string-machine whistle-lead | Endless warm pads and slow arpeggios.
New age = meditation, spa, healing, relaxation | 50-80 | none | air-pad flute handpan harp piano | Peaceful major pentatonic melodies, soft and slow.
Sleep music = lullaby ambient | 50-65 | none | felt-piano air-pad music-box | Very soft, steady and without surprises.
Downtempo = chillout, chill | 80-110 | trip-hop | lofi-kit rhodes bass air-pad flute | Relaxed beats with warm, slightly exotic sounds.
Trip-hop = trip hop, bristol sound | 75-95 | trip-hop | boom-bap-kit bass rhodes strings muted-trumpet vinyl | Slow dusty breaks, minor key, noir strings, smoky voice.
Psybient = psychill, ambient dub | 70-110 | steppers | world-kit sub-bass glass-pad zither acid-bass | Deep dub bass, eastern melodies, morphing textures.
Lounge = cocktail, chill lounge | 90-115 | bossa-nova | brush-kit vibraphone rhodes upright-bass flute muted-trumpet | Smooth sevenths and ninths, light Latin or swing beat.
IDM = braindance, intelligent dance music | 90-160 | breaks | break-kit analog-kit glass-pad square-lead soft-pluck | Intricate, irregular drums against childlike melancholic melodies. Odd meters are fine.
Glitch = | 90-130 | minimal | analog-kit felt-piano glass-pad | Rhythms of clicks and tiny cuts, fragile harmony.
Folktronica = | 85-125 | lo-fi | lofi-kit acoustic-guitar kalimba bells soft-pluck | Fingerpicked guitar with small electronic beats.
Chillwave = | 80-110 | synthwave | lofi-kit eighties-kit pad soft-lead synth-bass | Faded summer nostalgia, blurry synths, dreamy voice.
Electronica = | 90-130 | breaks | break-kit soft-pluck pad synth-bass strings | Broad: melodic electronic music with breakbeats and song-like form.
Illbient = | 70-100 | trip-hop | boom-bap-kit dark-pad sub-bass | Dark urban collage of dub, hip-hop and noise.
Hauntology = ghost box | 60-100 | trip-hop | lofi-kit string-machine vinyl music-box classic dark-pad | Half-remembered television and library music, wobbly analog synths, uneasy nostalgia.
Lowercase = microsound | 50-70 | none | glass-harmonica vinyl air-pad | Nearly silent. Tiny isolated sounds with long gaps.
ASMR = binaural, binaural beats | 50-70 | none | air-pad glass-harmonica kalimba vinyl | Quiet close sounds and very slow pads without surprises. No claims about healing.
Musique concrete = tape music, acousmatic, plunderphonics, sound collage | 50-120 | none | impact fall vinyl glass-harmonica dark-pad orchestral-kit | Sounds arranged as gestures instead of melody. Best built from the user's own recordings.
Liminal = weirdcore, backrooms, dreamcore | 50-80 | none | electric-piano music-box air-pad vinyl string-machine | Empty places: a simple nostalgic melody, distant, slightly wrong and never resolving.
`),
  family({
    name: 'Synth and retro', sounds: 'eighties-kit synth-bass saw-lead synth-brass string-machine',
    about: 'Music built on vintage synthesizers.',
    harmony: 'Triads and add9 in minor or mixolydian, i-VI-III-VII, with pads and arpeggios.',
    bass: 'Steady eighths or sixteenths, often in octaves.', melody: 'Clear singable synth lead.',
    form: 'Verse and chorus, or instrumental with intro, theme, bridge, solo, theme.',
    mix: 'warm. Gated reverb on the snare.', avoid: 'Trap hats, modern vocal chops, acoustic drums.',
  }, `
Synthwave = retrowave, outrun | 80-118 | synthwave | eighties-kit synth-bass saw-lead string-machine synth-brass | Neon 80s night drive: sixteenth bass, gated snare, heroic lead.
Darksynth = | 100-130 | synthwave | eighties-kit rock-kit synth-bass hard-lead distorted-guitar | Aggressive and distorted, horror film chords.
Dreamwave = chillsynth | 75-100 | synthwave | eighties-kit pad soft-lead fm-piano synth-bass | Soft and nostalgic, major sevenths.
Vaporwave = | 60-90 | lo-fi | eighties-kit fm-piano synth-choir soprano-sax digital-bass glass-pad | Slowed smooth jazz and mall music, hazy reverb, irony.
Future funk = | 110-125 | nu-disco | house-kit bass muted-guitar strings brass rhodes | Chopped 80s Japanese disco sped up with a pumping kick.
Mallsoft = | 60-85 | none | fm-piano synth-choir glass-pad vibraphone | Echoing background music from an empty mall.
Synth-pop = synthpop, electropop 80s | 105-130 | synth-pop | analog-kit synth-bass square-lead string-machine synth-brass | Machine drums, catchy interlocking synth riffs, cool vocal.
Italo disco = | 110-128 | synth-pop | eighties-kit synth-bass digital-bass string-machine saw-lead | Octave eighth note bass, simple romantic minor melodies.
Space disco = | 112-125 | disco | eighties-kit synth-bass string-machine whistle-lead | Cosmic arpeggios over disco drums.
Hi-NRG = high energy | 125-140 | synth-pop | eighties-kit synth-bass brass string-machine | Fast, driving octave bass, dramatic vocal.
Freestyle = latin freestyle | 110-128 | freestyle | eighties-kit digital-bass bells synth-brass string-machine | Syncopated electro beat, staccato synth hooks, heartbreak in minor.
Chiptune = 8-bit, chip music, video game music 8-bit | 120-180 | chiptune | chip-kit chip-lead chip-triangle square-lead | Only three or four single-note voices. Chords become fast arpeggios of 1/32 or 1/16 notes. Energetic melody.
Bitpop = | 110-150 | synth-pop | chip-kit analog-kit chip-lead synth-bass pad | Pop songs that mix console sounds with synths.
Berlin school = kosmische, sequencer music | 90-130 | none | synth-bass string-machine synth-choir glass-pad saw-lead | Long evolving sixteenth sequences that transpose, no or few drums.
Minimal wave = cold wave, darkwave | 105-135 | post-punk | analog-kit synth-bass square-lead string-machine picked-bass | Thin cold machines, monotone voice, minor and gloomy.
Dungeon synth = | 60-110 | none | harpsichord chamber-organ synth-choir string-machine recorder | Medieval fantasy on cheap keyboards, modal minor, lonely.
Witch house = | 60-85 | trap | trap-kit dark-pad reese-bass synth-choir | Slow, drowned and occult, detuned synths, chopped voices.
Futurepop = | 125-140 | trance | house-kit supersaw synth-bass strings | Trance synths with sad gothic pop vocals.
Aggrotech = hellektro | 125-145 | hard-techno | hard-kit hard-lead synth-bass | Harsh distorted synths and voice over trance-like beats.
Sovietwave = | 90-120 | synthwave | eighties-kit string-machine synth-bass soft-lead classic glass-pad | Soviet space-age nostalgia: melancholy minor melodies, warm analog synths.
Signalwave = broken transmission | 60-90 | lo-fi | eighties-kit fm-piano vinyl glass-pad soprano-sax | Vaporwave like a badly received television channel: short loops that break off.
Slushwave = | 50-80 | none | glass-pad synth-choir fm-piano air-pad soprano-sax | Vaporwave drowned in phaser and reverb, loops that last many minutes.
Utopian virtual = eccojams | 80-110 | synth-pop | eighties-kit marimba fm-piano synth-choir digital-bass pizzicato | Shiny, too cheerful digital mallets and choirs, like software from the 90s.
`),
];
