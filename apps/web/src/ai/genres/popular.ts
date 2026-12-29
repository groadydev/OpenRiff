import { family } from './family';

export default [
  family({
    name: 'Hip-hop', sounds: 'trap-kit boom-bap-kit 808-bass piano strings',
    about: 'Beats made to carry a rapper: a strong drum groove, a short loop and room for the voice.',
    harmony: 'One to four minor chords in a two or four bar loop. The loop rarely changes; parts drop in and out instead.',
    bass: 'Follows the kick. Long 808 notes in trap, a played or sampled bass in older styles.',
    melody: 'A simple loop of few notes, low or mid register, leaving the middle free for the voice.',
    form: 'Intro 4 or 8 bars, hook 8, verse 16, hook 8, verse 16, hook 8, outro. Mute drums or bass for a beat or a bar before each section.',
    mix: 'punchy. Drums and bass loudest, melody behind.', avoid: 'Busy melodies that fight the voice, a new chord progression in every section.',
  }, `
Hip-hop = hip hop, rap, rap beat | 80-100 | boom-bap | boom-bap-kit bass rhodes strings | Sample-like loop over hard drums. Ask for or choose a clearer subgenre when you can.
Boom bap = golden age hip-hop, 90s hip-hop, east coast hip-hop | 85-96 | boom-bap | boom-bap-kit upright-bass piano rhodes muted-trumpet vinyl | Swinging kick and cracking snare, jazzy minor loop with dusty tone, walking or two-note bass.
Old school hip-hop = 80s hip-hop | 95-112 | electro | analog-kit synth-bass brass | Bare drum machine, stabs and claps, party energy.
Jazz rap = jazz hip-hop | 85-98 | boom-bap | boom-bap-kit upright-bass rhodes vibraphone muted-trumpet tenor-sax | Minor ninth chords, walking bass and horn phrases.
Trap = trap beat | 130-160 | trap | trap-kit 808-bass dark-bell piano strings flute | Counted fast but felt slow. Snare on beat 3, hat rolls in 32nds and triplets, sliding 808 that follows the kick, dark harmonic minor loop.
Melodic trap = emo trap, melodic rap | 130-160 | trap | trap-kit 808-bass clean-guitar soft-pluck air-pad | Sad guitar or bell loop such as i-VI-III-VII, softer drums.
Dark trap = horror trap | 130-150 | trap | trap-kit 808-bass dark-bell dark-pad choir tubular-bells | Phrygian or harmonic minor, sparse low piano, horror bells.
Rage = rage beat | 140-165 | rage | trap-kit 808-bass supersaw hard-lead | Loud, bright, looping synth lead in minor, distorted 808, relentless energy.
Plugg = pluggnb | 135-160 | plugg | trap-kit 808-bass fm-piano soft-pluck dark-bell air-pad | Dreamy sevenths and ninths, sparse kick, soft bells. PluggnB uses rich R&B chords.
Cloud rap = | 120-150 | trap | trap-kit 808-bass air-pad glass-pad | Hazy, reverberant pads, floating and numb.
Drill = uk drill, brooklyn drill, ny drill | 138-145 | drill | trap-kit 808-bass piano strings dark-pad choir | Off-kilter hats in 3-3-2, late second snare, sliding 808s with big leaps, ominous minor melody.
Chicago drill = | 130-145 | trap | trap-kit 808-bass brass strings bells | Menacing trap with brass and bells, straighter than UK drill.
Jersey drill = club drill, sexy drill | 135-145 | jersey-club | trap-kit 808-bass rhodes voice | Jersey club kicks beneath drill 808s and R&B samples.
Phonk = drift phonk, cowbell phonk | 120-160 | phonk | trap-kit 808-bass dark-bell choir vinyl | Distorted cowbell melody in minor (play a riff on dark-bell and add Fuzz), loud 808, aggressive.
Memphis rap = memphis phonk, old phonk | 70-85 | memphis | trap-kit 808-bass dark-bell strings vinyl | Lo-fi tape, horror film loops, rapid hats.
Crunk = | 70-80 | crunk | trap-kit 808-bass rave-stab brass bells | Chanting energy, simple three-note synth riffs.
Southern hip-hop = dirty south | 75-95 | crunk | trap-kit 808-bass jazz-organ bass brass | Soulful organ and bass with 808 drums.
New Orleans bounce = bounce rap | 95-105 | bounce-rap | club-kit 808-bass brass | Call and response, busy claps, brass band flavour.
Snap = | 75-85 | crunk | trap-kit 808-bass bells pluck | Finger snaps instead of snare, tiny bell melody, much space.
West coast hip-hop = west coast | 88-102 | west-coast | trap-kit bass synth-bass rhodes muted-guitar | Clean funk groove, laid back, rolling bass.
G-funk = gangsta funk | 88-100 | west-coast | trap-kit synth-bass whistle-lead rhodes muted-guitar strings | High whining sine lead, slow funk bass, minor sevenths, lazy.
Hyphy = bay area | 95-108 | hyphy | club-kit synth-bass square-lead | Bouncy, bare and hyperactive synth bass.
Mustard-style west coast = ratchet | 94-104 | hyphy | trap-kit fm-bass 808-bass pluck | Three or four notes in total, offbeat shouts, claps.
Lo-fi hip-hop = lofi, lo-fi, lofi beats, study beats, chillhop | 70-90 | lo-fi | lofi-kit felt-piano rhodes jazz-guitar upright-bass vinyl | Jazzy ii-V-I or IVmaj7-iii7-ii7 loops, late swinging drums, muffled and warm.
Jazzhop = | 78-92 | lo-fi | lofi-kit rhodes upright-bass vibraphone tenor-sax jazz-guitar | Lo-fi beat with improvised jazz phrases.
Conscious hip-hop = | 80-96 | boom-bap | boom-bap-kit piano bass strings choir | Warm soulful loops with an uplifting or thoughtful tone.
Hardcore hip-hop = gangsta rap | 85-96 | boom-bap | boom-bap-kit upright-bass strings piano | Grim minor piano or string loop, heavy drums.
Horrorcore = | 80-100 | memphis | boom-bap-kit dark-pad music-box strings tubular-bells | Horror sounds and tritones.
Abstract hip-hop = experimental hip-hop, alternative hip-hop | 70-100 | trip-hop | boom-bap-kit rhodes upright-bass dark-pad flute | Strange loops, uneven phrases, little or no hook.
Drumless hip-hop = drumless rap | 65-95 | none | strings rhodes electric-grand bass vinyl | A soulful old loop without drums, only the loop's own pulse.
Emo rap = | 130-165 | trap | trap-kit 808-bass clean-guitar crunch-guitar | Pop punk or emo guitar picking over trap drums.
Trap metal = scream rap | 130-170 | trap | trap-kit 808-bass distorted-guitar hard-lead | Distorted everything, chugging riffs with trap hats.
Rap rock = rapcore | 85-110 | hard-rock | rock-kit bright-bass distorted-guitar | Funky heavy riffs under rapped verses.
Industrial hip-hop = | 80-130 | industrial | hard-kit growl-bass dark-pad | Noise, crushed drums, harsh.
Latin trap = trap latino | 125-150 | trap | trap-kit 808-bass guitar dark-bell pad | Spanish guitar or dark pads over trap, romantic and moody.
Afro trap = | 110-140 | afrobeats | trap-kit 808-bass kalimba muted-guitar | Afrobeats bounce with 808 weight.
Detroit rap = flint, scam rap | 95-110 | hyphy | trap-kit piano 808-bass synth-bass | Urgent staccato piano in low minor octaves, punchy bass, few breaks.
Miami bass = booty bass | 125-140 | electro | trap-kit 808-bass square-lead | Electro drums with enormous 808 booms.
Hip-hop soul = | 88-100 | r-and-b | boom-bap-kit rhodes bass strings | Boom bap drums under sung R&B.
Turntablism = scratch | 85-105 | boom-bap | break-kit bass brass | Breakbeats with cuts and stabs.
Instrumental hip-hop = beats | 75-95 | boom-bap | boom-bap-kit rhodes bass strings flute | The loop develops more because there is no voice: change something every 4 bars.
Sigilkore = krushclub, jerk drill | 140-170 | rage | trap-kit 808-bass dark-bell glass-pad synth-choir | Icy, occult rage offshoot: clipped 808s, glassy bells, eerie minor loops. Krushclub adds Jersey club kicks.
HexD = surge, hexcore | 130-170 | trap | trap-kit 808-bass supersaw dark-bell chip-lead | Trap crushed to a few bits: sweet melodies buried in digital distortion. Use distortion and low tone on the melody.
Crunkcore = scene rap, screamo rap | 125-150 | crunk | club-kit synth-bass hard-lead distorted-guitar | Crunk drums, buzzing electro synths and screamed hooks.
Asakaa = ghanaian drill, kumerica | 138-145 | drill | trap-kit 808-bass piano choir dark-pad | Drill from Kumasi: sliding 808s, chanted Twi hooks, dark piano.
Skate rap = plug talk, underground rap | 130-160 | plugg | trap-kit 808-bass soft-pluck chip-lead | Lazy, bright and lo-fi loops with thin drums.
Mashup = bootleg, blend | 80-130 | boom-bap | boom-bap-kit studio-kit bass clean-guitar | Two songs combined. Match key and tempo, and write contrasting parts of your own instead of copying songs.
`),
  family({
    name: 'R&B, soul and funk', sounds: 'studio-kit bass rhodes muted-guitar strings brass',
    about: 'Groove, rich chords and expressive singing, rooted in gospel and blues.',
    harmony: 'Sevenths, ninths, elevenths and thirteenths. ii-V, IV-iii-vi, chromatic passing chords, sus chords before dominants.',
    bass: 'Melodic and syncopated with ghost notes, locked with the kick.',
    melody: 'Pentatonic and blues phrases that answer each other, with space.',
    form: 'Intro 4, verse 8 or 16, pre-chorus 4 or 8, chorus 8, verse, chorus, bridge 8, chorus and vamp.',
    mix: 'warm', avoid: 'Plain triads throughout, stiff timing, loud distorted guitars.',
  }, `
R&B = rnb, rhythm and blues, contemporary r&b | 65-105 | r-and-b | trap-kit rhodes sub-bass clean-guitar pad | Smooth minor ninth chords, crisp drums, intimate.
90s R&B = | 60-100 | r-and-b | boom-bap-kit fm-piano bass strings guitar bells | Glassy electric piano, harmonised vocals, key change near the end, swing in sixteenths.
Alternative R&B = alt r&b, pbr&b, dark r&b | 60-120 | trap-soul | trap-kit sub-bass dark-pad air-pad clean-guitar | Moody, spacious and slow, blurred pads, half-time.
Trap soul = trapsoul | 60-75 | trap-soul | trap-kit 808-bass rhodes air-pad dark-bell | R&B chords and vocals with 808s and fast hats.
Neo-soul = neo soul | 70-95 | neo-soul | jazz-kit rhodes bass jazz-guitar brass jazz-organ | Drunken, behind-the-beat drums, extended chords with chromatic movement, live feel.
Soul = classic soul, southern soul, memphis soul | 70-115 | soul | studio-kit vintage-bass jazz-organ clean-guitar brass strings | Gospel chords with raw feeling, horns answering the singer, tight backbeat.
Motown = motown soul, 60s soul pop | 100-130 | motown | studio-kit vintage-bass piano muted-guitar strings bari-sax | Snare on every beat, tambourine, running melodic bass.
Philly soul = philadelphia soul, sweet soul | 90-125 | disco | studio-kit bass rhodes strings brass vibraphone harp | Lush orchestra, maj7 chords, early disco beat.
Northern soul = | 115-140 | motown | studio-kit vintage-bass piano brass vibraphone | Fast stomping 60s soul.
Psychedelic soul = | 85-115 | funk | studio-kit vintage-bass crunch-guitar strings clavinet | Long vamps, fuzz and wah guitar, dramatic strings.
Quiet storm = slow jam | 55-80 | sixteen-beat-ballad | eighties-kit fm-piano bass tenor-sax pad | Late night ballad, soft keys and saxophone.
Blue-eyed soul = | 90-120 | soul | studio-kit bass piano brass clean-guitar | Soul grooves with pop songwriting.
Funk = | 95-118 | funk | studio-kit bright-bass clavinet muted-guitar brass rock-organ | Everything serves "the one". One dominant ninth chord for whole sections, sixteenth guitar scratches, interlocking parts, horn punches.
P-funk = parliament funk | 95-108 | funk | studio-kit synth-bass clavinet whistle-lead brass choir | Heavy synth bass, spacey leads, chants.
Funk rock = | 95-120 | funk | rock-kit bright-bass crunch-guitar | Slapped bass and hard guitar riffs.
Synth-funk = 80s funk | 100-120 | electro | eighties-kit synth-bass digital-bass muted-guitar synth-brass | Squelchy synth bass, claps, bright brass.
Boogie = post-disco | 105-118 | nu-disco | eighties-kit synth-bass rhodes muted-guitar strings | Slower and funkier disco with synth bass.
New jack swing = | 95-115 | new-jack-swing | eighties-kit fm-bass rave-stab fm-piano brass | Strong swung sixteenths, hip-hop drums, stabs, sung hooks.
Gospel = black gospel, contemporary gospel | 60-140 | soul | studio-kit rock-organ piano bass choir | Rich passing chords (diminished, tritone substitutes), climbs in key and intensity, choir answers.
Gospel shout = praise break | 150-180 | gospel-shout | studio-kit rock-organ piano bass brass | Very fast two-beat with walking bass and shouting organ.
Worship = praise and worship, contemporary christian | 65-140 | rock-halftime | rock-kit clean-guitar air-pad piano bass | Four diatonic chords (I-V-vi-IV), delayed guitars (Shimmer), a swell from quiet to huge.
Doo-wop = | 60-120 | six-eight | brush-kit upright-bass choir piano tenor-sax | I-vi-IV-V, vocal harmonies singing the chords, triplet piano.
Disco = | 110-128 | disco | studio-kit bass muted-guitar strings brass rhodes | Octave bass, open hats offbeat, string runs, hand claps, long breakdown.
Nu-disco = modern disco, disco pop | 108-124 | nu-disco | house-kit bass muted-guitar strings synth-bass | Disco with a modern kick and clean guitar, popular in current pop.
Acid jazz = jazz funk | 95-118 | funk | studio-kit bass rhodes jazz-organ brass flute | Funk rhythm with jazz chords and solos.
Go-go = | 90-108 | funk | studio-kit latin-kit bass brass rock-organ | Swung conga groove from Washington that never stops between songs.
Afro-soul = | 75-105 | afrobeats | studio-kit muted-guitar rhodes bass brass | Soul melodies over African rhythms.
`),
  family({
    name: 'Pop', sounds: 'studio-kit piano bass clean-guitar pad strings',
    about: 'A strong sung hook, clear sections and a short length. Production borrows from other styles.',
    harmony: 'Four-chord loops: I-V-vi-IV, vi-IV-I-V, I-vi-IV-V, IV-V-iii-vi. Change the loop or its rhythm between verse and chorus.',
    bass: 'Roots with some movement, simpler in verses.',
    melody: 'Singable within an octave, repeated motifs, highest note in the chorus.',
    form: 'Intro 4, verse 8 or 16, pre-chorus 8, chorus 8 or 16, verse, pre-chorus, chorus, bridge 8, last chorus with extra layers. Under 3:30.',
    mix: 'bright or loud', avoid: 'Long solos, a chorus that is no bigger than the verse.',
  }, `
Pop = mainstream pop, modern pop, radio pop | 90-125 | pop | studio-kit piano bass clean-guitar pad pluck | Sparse verse, building pre-chorus, wide chorus.
Dance-pop = club pop | 115-130 | dance-pop | house-kit synth-bass piano supersaw pluck | House beat with pop hooks and big synth chorus.
Electropop = | 100-130 | synth-pop | club-kit synth-bass square-lead pad pluck | Synths carry everything, dry and catchy.
Synth-driven 80s pop = 80s pop | 100-130 | synth-pop | eighties-kit digital-bass fm-piano synth-brass clean-guitar | Gated drums, bright digital keys, key change.
Indie pop = | 100-140 | pop | studio-kit clean-guitar bass bells pad | Jangly guitars, light and bittersweet.
Bedroom pop = | 75-115 | lo-fi | lofi-kit clean-guitar bass rhodes soft-lead | Homemade warmth, chorus guitars, maj7 chords, soft voice.
Dream pop = | 80-120 | rock | studio-kit clean-guitar bass air-pad glass-pad | Blurred by reverb and chorus (Dreamy), airy vocals, slow harmony.
Pop rock = | 100-140 | rock | rock-kit bass crunch-guitar clean-guitar piano | Guitars and singable chorus.
Power pop = | 120-160 | rock | rock-kit picked-bass crunch-guitar choir | Bright loud guitars, vocal harmonies, short songs.
Pop ballad = piano ballad, ballad | 60-80 | sixteen-beat-ballad | studio-kit piano strings bass acoustic-guitar | Starts with piano and voice alone, adds strings and drums, ends intimate.
Power ballad = rock ballad | 60-80 | rock-halftime | rock-kit piano distorted-guitar strings bass choir | Quiet verse, huge chorus with guitars, solo, key change.
Art pop = avant pop, experimental pop | 60-140 | none | strings piano dark-pad choir analog-kit | Unusual forms, sounds and chords within pop songs.
Baroque pop = chamber pop, orchestral pop | 80-130 | pop | studio-kit harpsichord strings french-horn bass piano | Classical instruments and counter-melodies.
Sunshine pop = | 100-130 | pop | studio-kit harpsichord bass choir flute strings | Cheerful 60s harmonies and rich major chords.
Bubblegum pop = teen pop | 110-135 | pop | studio-kit bass clean-guitar bells synth-bass | Extremely catchy, simple and happy.
Tropical pop = | 95-110 | dancehall | house-kit marimba soft-pluck sub-bass muted-guitar | Dancehall rhythm, sunny plucks.
Latin pop = | 90-120 | reggaeton | club-kit latin-kit guitar bass piano brass | Pop songs in minor with Spanish guitar and Latin percussion.
K-pop = korean pop | 90-140 | dance-pop | club-kit synth-bass supersaw brass strings 808-bass | Several styles in one song: rap verse, melodic pre-chorus, hard hook, dance break. Dense production.
J-pop = japanese pop | 120-180 | rock | rock-kit clean-guitar piano strings bass bells | Busy melodies, royal road chords IV-V-iii-vi, many chord changes, key change up.
Anime opening = anison, anime | 140-190 | rock-ride | rock-kit distorted-guitar strings piano bass bells | Explosive intro, IVmaj7-V-iii-vi, strings runs, half-time bridge, final key change.
J-rock ballad = | 65-85 | rock-halftime | rock-kit piano strings clean-guitar | Emotional build with strings.
City pop = | 95-120 | funk | studio-kit bass rhodes electric-grand muted-guitar brass strings fm-piano | Japanese 80s: maj7 and ninth chords, slick funk, urban nights.
C-pop = mandopop, cantopop | 65-120 | sixteen-beat-ballad | studio-kit piano strings zither erhu acoustic-guitar | Lyrical ballads, pentatonic melody, sometimes Chinese instruments (then called China wind).
Vocaloid = | 140-220 | rock | rock-kit piano clean-guitar pluck bass chip-lead | Very fast piano and synth runs, dense melody.
Europop = schlager pop | 115-130 | dance-pop | house-kit synth-bass supersaw piano | Simple verse and chorus for everyone to sing.
Schlager = dansband | 115-135 | disco-polo | studio-kit bass accordion string-machine clean-guitar | Cheerful I-IV-V, straight beat, modulation up a step for the last chorus.
Disco polo = | 120-135 | disco-polo | house-kit synth-bass supersaw accordion | Polish party music with simple synth melody.
Eurovision pop = | 100-130 | dance-pop | club-kit strings supersaw piano choir impact | Dramatic build, big money note, key change.
Swedish pop = | 100-125 | dance-pop | house-kit synth-bass pluck piano pad | Mathematically neat hooks in minor with bright production.
Folk pop = stomp clap, indie folk pop | 95-130 | folk-stomp | studio-kit acoustic-guitar banjo piano choir upright-bass | Stomps and claps, group chants, major key.
Acoustic pop = | 75-115 | pop | brush-kit acoustic-guitar bass piano cello | Guitar and voice first, light support.
Christmas pop = christmas, holiday music | 90-160 | swing | studio-kit bells tubular-bells piano strings brass upright-bass | Sleigh bells on every beat, I-vi-ii-V with minor iv chord, swing.
Children's music = kids, nursery rhyme | 90-130 | pop | studio-kit ukulele xylophone piano recorder | Major key, small range, much repetition.
Easy listening = adult contemporary | 70-110 | pop | brush-kit piano strings guitar flute bass | Smooth and unobtrusive.
Musical theatre = broadway, show tune | 70-160 | swing | studio-kit piano strings brass clarinet upright-bass | The accompaniment follows the story, with tempo changes, vamps and a grand ending.
Shibuya-kei = | 95-135 | bossa-nova | studio-kit guitar vibraphone electric-piano strings flute bass | Japanese collage of 60s French pop, bossa nova and lounge. Major sevenths, playful cuts.
Epadunk = swedish epa, a-traktor music | 130-150 | bounce | club-kit supersaw hard-lead synth-bass accordion | Swedish party music: simple sing-along hook over a fast kick, offbeat bass and bright leads. I-V-vi-IV.
Nightcore = sped up song, speed up | 150-180 | trance | club-kit supersaw piano synth-bass bells voice | A song played 20 to 35 percent faster and higher. Write bright trance-pop in a high register.
Daycore = slowed and reverb, slowed down, anti-nightcore | 55-85 | trap-soul | trap-kit 808-bass air-pad electric-piano voice | A song slowed until it is dark and dreamy. Low register, long reverb, few events.
Jingle = advert, commercial, sonic logo | 90-140 | pop | studio-kit ukulele piano bells pizzicato bass | A hook of five to eight notes that is complete within seconds, ending clearly on the tonic.
Neomelodic = neomelodica, canzone napoletana, neapolitan | 70-120 | sixteen-beat-ballad | studio-kit guitar strumstick accordion strings piano | Passionate Neapolitan melody in minor with a turn to major, neapolitan sixth chord (bII), mandolin-like tremolo.
`),
  family({
    name: 'Rock', sounds: 'rock-kit picked-bass crunch-guitar clean-guitar',
    about: 'A band playing riffs and songs with a strong backbeat.',
    harmony: 'Power chords and triads. I-IV-V, I-bVII-IV, vi-IV-I-V. Riffs in pentatonic minor.',
    bass: 'Eighth notes on roots, following the guitar riff and the kick.',
    melody: 'Riffs of one or two bars, singable vocal lines, pentatonic solos.',
    form: 'Intro riff, verse, chorus, verse, chorus, solo or bridge, chorus. Record rhythm guitar twice, panned left and right.',
    mix: 'punchy or loud. Rhythm guitars wide, bass and drums central.', avoid: 'Synthesizers as main instruments, programmed-sounding hats, sevenths everywhere.',
  }, `
Rock = classic rock, 70s rock | 100-140 | rock | rock-kit bass crunch-guitar rock-organ piano | Riff-based, blues scale, guitar solo.
Rock and roll = rock n roll, 50s rock | 140-190 | rock-and-roll | studio-kit upright-bass twang-guitar piano tenor-sax | Fast 12-bar blues, boogie piano, sax solo.
Rockabilly = | 150-200 | train-beat | brush-kit upright-bass twang-guitar | Slapped upright bass, echoing twang guitar, country meets blues.
Surf rock = surf | 140-180 | surf | studio-kit picked-bass twang-guitar tenor-sax | Reverb-drenched guitar melody in minor, tremolo picking, tom fills.
Garage rock = | 120-160 | rock | rock-kit vintage-bass crunch-guitar rock-organ | Raw three-chord songs with fuzz.
British invasion = beat music, merseybeat | 115-140 | rock | studio-kit vintage-bass clean-guitar twang-guitar harmonica choir | Jangling guitars, close vocal harmony, clever chords.
Folk rock = | 95-130 | rock | studio-kit bass acoustic-guitar twang-guitar rock-organ harmonica | Strummed chords and chiming guitar.
Psychedelic rock = acid rock | 80-130 | rock | rock-kit vintage-bass crunch-guitar rock-organ pianet zither flute | Mixolydian drones, effects, long instrumental parts.
Progressive rock = prog rock, prog | 70-160 | odd-seven | rock-kit bright-bass crunch-guitar rock-organ string-machine flute | Odd meters, long multi-part suites, virtuosic themes that return.
Art rock = | 70-130 | rock | studio-kit bass piano crunch-guitar synth-brass strings | Theatrical, unusual structure and sound.
Hard rock = | 110-150 | hard-rock | rock-kit picked-bass distorted-guitar crunch-guitar | Big blues-based riffs, loud vocals, solos.
Blues rock = | 80-140 | blues-shuffle | rock-kit bass crunch-guitar rock-organ harmonica | 12-bar form, heavy riffs, long bends.
Southern rock = | 95-130 | rock | rock-kit bass crunch-guitar acoustic-guitar piano rock-organ | Twin guitar harmonies in thirds, D-C-G chords, slide.
Heartland rock = | 110-135 | motorik | rock-kit bass acoustic-guitar crunch-guitar piano rock-organ | Steady driving eighths, open-road stories.
Glam rock = glitter rock | 115-135 | blues-shuffle | rock-kit picked-bass crunch-guitar piano tenor-sax | Stomping shuffles, chants, showy.
Arena rock = stadium rock, aor | 100-135 | rock | rock-kit picked-bass distorted-guitar synth-brass piano choir | Anthems with wide choruses and keyboards.
Yacht rock = west coast aor, soft rock | 85-110 | soul | studio-kit bass rhodes electric-grand muted-guitar tenor-sax | Smooth jazz-tinged chords, polished, laid back.
Punk rock = punk | 160-200 | punk | rock-kit picked-bass crunch-guitar distorted-guitar | Three fast power chords, no solos, two minutes.
Hardcore punk = | 180-240 | punk | rock-kit picked-bass distorted-guitar | Shorter, faster and angrier, sudden half-time.
Pop punk = skate punk | 150-200 | pop-punk | rock-kit picked-bass distorted-guitar palm-mute-guitar clean-guitar | Palm-muted verse, open chorus I-V-vi-IV, octave guitar melodies.
Emo = midwest emo | 100-170 | rock | rock-kit bass clean-guitar crunch-guitar trumpet | Twinkling tapped or picked guitar in open tunings, odd meters, confessional dynamics.
Post-hardcore = screamo | 120-180 | hard-rock | rock-kit bright-bass distorted-guitar clean-guitar | Shifts between melodic and violent sections.
Post-punk = | 110-150 | post-punk | analog-kit studio-kit picked-bass clean-guitar string-machine | High melodic bass leads, scratchy guitar, cold mood.
Gothic rock = goth | 95-140 | post-punk | rock-kit picked-bass clean-guitar string-machine | Chorus guitars, minor key, deep voice, tribal toms.
New wave = | 120-155 | new-wave | eighties-kit picked-bass clean-guitar string-machine square-lead | Nervous, danceable rock with synths.
No wave = noise rock | 90-160 | industrial | rock-kit bright-bass distorted-guitar | Dissonance, feedback and repetition.
Alternative rock = alt rock, 90s rock | 90-140 | rock | rock-kit bass clean-guitar distorted-guitar | Quiet clean verse, loud distorted chorus.
Grunge = seattle sound | 85-130 | rock | rock-kit bass distorted-guitar clean-guitar | Sludgy riffs with odd chord moves (bIII, bVI, tritone), soft-loud, dropped tuning.
Post-grunge = | 80-130 | rock | rock-kit bass distorted-guitar acoustic-guitar | Cleaner radio grunge with big chorus.
Britpop = | 95-135 | rock | rock-kit bass crunch-guitar acoustic-guitar piano strings | Strummed anthems, 60s chords, sing-along.
Indie rock = | 110-150 | indie-dance | studio-kit picked-bass clean-guitar crunch-guitar | Interlocking lines from two guitars, melodic bass, dry sound.
Dance-punk = dance rock, indie dance | 115-135 | indie-dance | studio-kit picked-bass clean-guitar square-lead | Disco hats and sharp guitar.
Madchester = baggy | 95-115 | big-beat | break-kit bass clean-guitar rock-organ piano | Shuffling breakbeats under psychedelic guitars.
Shoegaze = | 85-130 | rock | rock-kit bass distorted-guitar clean-guitar air-pad | Walls of distortion in reverb, maj7 and add9 chords, buried voice.
Post-rock = | 60-140 | rock-halftime | rock-kit bass clean-guitar cello piano distorted-guitar bells | Instrumental crescendos from silence to storm, delayed guitar motifs.
Math rock = | 110-170 | odd-seven | studio-kit bright-bass clean-guitar | Tapped guitar patterns in 5, 7 and 11, sudden stops.
Krautrock = motorik | 110-150 | motorik | studio-kit picked-bass clean-guitar string-machine synth-bass | One steady beat and hardly any chord changes for minutes, hypnotic.
Stoner rock = desert rock | 80-120 | hard-rock | rock-kit bright-bass distorted-guitar | Fuzzy, low, bluesy riffs in slow swing.
Space rock = | 90-130 | motorik | rock-kit bass distorted-guitar whistle-lead string-machine | Drones with cosmic synth effects.
Slowcore = sadcore | 50-80 | brush-ballad | brush-kit bass clean-guitar piano | Extremely slow, quiet and bare.
Industrial rock = | 95-140 | industrial | hard-kit synth-bass distorted-guitar hard-lead | Machines plus heavy guitar.
Electronic rock = synth rock | 110-140 | rock | rock-kit synth-bass distorted-guitar saw-lead | Rock band with synth riffs.
Folk punk = celtic punk | 150-200 | punk | rock-kit picked-bass acoustic-guitar violin accordion banjo bagpipes | Folk tunes played at punk speed.
Ska punk = | 160-200 | ska-punk | rock-kit picked-bass clean-guitar crunch-guitar trumpet trombone tenor-sax | Offbeat verse, distorted chorus, horn riffs.
Psychobilly = | 170-220 | train-beat | rock-kit upright-bass twang-guitar crunch-guitar | Rockabilly with punk and horror.
Instrumental guitar rock = shred | 100-150 | rock | rock-kit bass distorted-guitar clean-guitar pad | A guitar plays the vocal line with fast solos.
Girl group pop = wall of sound, girl group | 110-130 | motown | studio-kit upright-bass piano choir strings tubular-bells | The boom, boom-boom, crack beat, castanets, everything doubled.
Riot grrrl = queercore | 140-190 | punk | rock-kit picked-bass crunch-guitar | Raw feminist or queer punk: three chords, shouted hooks, unpolished sound.
Oi = street punk | 130-175 | punk | rock-kit picked-bass crunch-guitar | Football-terrace choruses, mid-tempo power chords, everybody shouts.
Powerviolence = | 100-280 | blast-beat | rock-kit bright-bass distorted-guitar | Under a minute long: blast beats that break off into sludge riffs without warning.
Easycore = popcore | 150-200 | pop-punk | rock-kit picked-bass distorted-guitar palm-mute-guitar saw-lead | Pop punk in major with metal breakdowns and silly synths.
Skiffle = | 150-200 | train-beat | brush-kit acoustic-guitar upright-bass banjo harmonica | Homemade 50s folk-blues: strummed guitar, washboard rhythm, tea-chest bass.
Visual kei = | 120-200 | hard-rock | rock-kit picked-bass distorted-guitar clean-guitar piano strings | Dramatic Japanese rock: minor key, harmonized guitars, sudden changes between ballad and speed.
Zamrock = zambian rock | 95-130 | funk | studio-kit world-kit vintage-bass crunch-guitar clean-guitar | 70s fuzz guitar over African grooves, call and response.
Scrumpy and western = west country | 110-140 | polka | accordion banjo acoustic-guitar tuba studio-kit | Comic English farm songs, oom-pah and major chords.
`),
  family({
    name: 'Metal', sounds: 'rock-kit bright-bass distorted-guitar palm-mute-guitar',
    about: 'Heavy, distorted and precise guitar music.',
    harmony: 'Power chords and single-note riffs in natural or harmonic minor, phrygian, tritones. Low tuning: roots around C2 to E2.',
    bass: 'Doubles the guitar riff one octave below.',
    melody: 'Palm-muted low riffs with accented chords, harmonised leads in thirds.',
    form: 'Riff intro, verse riff, chorus, verse, chorus, bridge or breakdown, solo, chorus. Record rhythm guitars twice, panned hard left and right.',
    mix: 'loud. Tight low end, clicky kick.', avoid: 'Major key pop chords, soft drums, swing.',
  }, `
Heavy metal = metal, traditional metal | 100-160 | gallop | rock-kit bright-bass distorted-guitar palm-mute-guitar | Galloping riffs, twin lead harmonies, heroic singing.
Thrash metal = thrash | 160-220 | thrash | rock-kit bright-bass palm-mute-guitar distorted-guitar | Rapid palm-muted sixteenths, phrygian riffs, tempo changes.
Death metal = | 150-240 | blast-beat | rock-kit bright-bass palm-mute-guitar distorted-guitar | Chromatic tremolo riffs, blast beats, growls, dissonance.
Melodic death metal = melodeath, gothenburg metal | 140-200 | d-beat | rock-kit bright-bass palm-mute-guitar distorted-guitar acoustic-guitar string-machine | Harmonised minor melodies over death metal drums.
Black metal = | 160-240 | blast-beat | rock-kit bass distorted-guitar dark-pad choir | Tremolo-picked minor chords, icy and raw, blast beats without end.
Atmospheric black metal = blackgaze, post-black metal | 100-180 | blast-beat | rock-kit bass distorted-guitar air-pad clean-guitar | Black metal with beautiful long chords and quiet parts.
Doom metal = | 50-80 | doom | rock-kit bright-bass distorted-guitar chamber-organ | Crawling, crushing riffs with tritones, sorrowful.
Sludge metal = | 60-110 | doom | rock-kit bright-bass distorted-guitar | Doom with hardcore dirt.
Drone metal = | 40-60 | none | distorted-guitar bright-bass dark-pad | Held chords of feedback, no drums.
Power metal = | 140-200 | gallop | rock-kit bright-bass distorted-guitar palm-mute-guitar strings choir harpsichord | Fantasy anthems with fast double kick and major-sounding choruses.
Symphonic metal = | 90-160 | metal | rock-kit bright-bass palm-mute-guitar strings choir french-horn piano | Full orchestra and choir with metal band.
Progressive metal = prog metal | 90-180 | odd-seven | rock-kit bright-bass palm-mute-guitar distorted-guitar piano saw-lead | Odd meters, complex forms, technical solos.
Djent = | 90-140 | breakdown | rock-kit bright-bass palm-mute-guitar air-pad clean-guitar | Extremely low syncopated chugs against a steady 4/4 snare, with ambient clean layers.
Metalcore = | 130-190 | breakdown | rock-kit bright-bass palm-mute-guitar distorted-guitar air-pad | Melodic riffs, screamed verses, sung chorus, breakdowns.
Deathcore = | 100-220 | breakdown | rock-kit bright-bass palm-mute-guitar 808-bass strings | Blast beats and very slow breakdowns with bass drops.
Nu metal = | 85-115 | hard-rock | rock-kit bright-bass distorted-guitar 808-bass dark-bell | Bouncing low riffs, hip-hop rhythm, eerie clean verses.
Groove metal = | 85-130 | hard-rock | rock-kit bright-bass palm-mute-guitar | Mid-tempo syncopated riffs with much weight.
Glam metal = hair metal | 110-150 | hard-rock | eighties-kit picked-bass distorted-guitar synth-brass | Party riffs, huge sung choruses, flashy solos.
Speed metal = | 160-220 | thrash | rock-kit bright-bass palm-mute-guitar distorted-guitar | Classic metal at top speed.
Gothic metal = | 70-130 | metal | rock-kit bass distorted-guitar strings piano choir | Dark romance, contrasting voices.
Folk metal = viking metal, pagan metal | 110-180 | gallop | rock-kit bright-bass distorted-guitar violin bagpipes accordion recorder | Folk dance melodies over metal.
Industrial metal = neue deutsche härte | 95-140 | industrial | hard-kit bright-bass palm-mute-guitar hard-lead choir | Marching machine rhythm with simple massive riffs.
Grindcore = | 200-300 | blast-beat | rock-kit bright-bass distorted-guitar | Songs under a minute at extreme speed.
Post-metal = | 60-110 | doom | rock-kit bass distorted-guitar clean-guitar air-pad cello | Long slow build-ups, more texture than riffs.
Kawaii metal = | 140-200 | metal | rock-kit bright-bass palm-mute-guitar supersaw bells | Metal with J-pop melodies and synths.
Crossover thrash = | 170-220 | d-beat | rock-kit bright-bass palm-mute-guitar | Punk energy with thrash riffs.
Slam = slamming death metal | 80-220 | breakdown | rock-kit bright-bass distorted-guitar palm-mute-guitar | Low chugged syncopated grooves with heavy pauses, short blast sections, half steps and tritones.
Deathgrind = | 180-260 | blast-beat | rock-kit bright-bass distorted-guitar | Death metal riffs in grindcore's short, furious songs.
`),
];
