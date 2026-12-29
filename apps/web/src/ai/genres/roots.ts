import { family } from './family';

export default [
  family({
    name: 'Jazz', sounds: 'jazz-kit upright-bass piano tenor-sax trumpet jazz-guitar',
    about: 'Improvisation over rich harmony, played by a small group or big band.',
    harmony: 'Sevenths with ninths and thirteenths. ii-V-I, I-vi-ii-V, tritone substitutions. Leave out the root on piano, since the bass has it.',
    bass: 'Walking quarter notes that reach the next root by step.',
    melody: 'Swung eighths (put the second at 0.66 of the beat), chromatic approach notes, phrases that start off the beat.',
    form: 'Theme (32 bars AABA or 12-bar blues), solos over the same chords, theme again, short ending.',
    mix: 'natural. No loud mastering, small room.', avoid: 'Straight pop drums, block triads in root position, drum machines, the same loop all the time.',
  }, `
Jazz = straight-ahead jazz, mainstream jazz | 110-200 | swing | jazz-kit upright-bass piano tenor-sax trumpet | Swing ride cymbal, walking bass, piano answering with short chords.
Swing = big band, swing era | 120-220 | swing | jazz-kit upright-bass piano brass clarinet alto-sax trombone jazz-guitar | Sections of saxes and brass play riffs in call and response, guitar on each beat.
Bebop = bop | 180-300 | swing | jazz-kit upright-bass piano alto-sax trumpet | Very fast eighth note lines, many chords per bar, theme in unison.
Hard bop = | 120-220 | swing | jazz-kit upright-bass piano tenor-sax trumpet | Bebop with blues and gospel feeling, catchy minor themes.
Cool jazz = west coast jazz | 90-160 | swing | brush-kit upright-bass piano muted-trumpet bari-sax vibraphone | Restrained, light and arranged.
Modal jazz = | 100-180 | swing | jazz-kit upright-bass piano muted-trumpet tenor-sax | One scale (such as D dorian) for 8 or 16 bars, chords in fourths.
Free jazz = avant-garde jazz | 60-240 | none | jazz-kit upright-bass alto-sax trumpet piano | No fixed chords or pulse, collective energy.
Spiritual jazz = | 80-140 | swing | jazz-kit upright-bass piano tenor-sax harp flute world-kit | Long modal vamps with bells, harp and chants.
Jazz fusion = fusion, jazz rock | 90-150 | funk | studio-kit bright-bass rhodes crunch-guitar saw-lead soprano-sax | Funk or rock rhythm, complex chords and unison lines.
Smooth jazz = | 80-110 | r-and-b | studio-kit bass rhodes soprano-sax alto-sax guitar pad | Polished R&B groove with a melodic sax or guitar.
Soul jazz = organ trio | 100-150 | soul | jazz-kit jazz-organ jazz-guitar tenor-sax | Greasy organ with bass from its left hand, bluesy themes.
Latin jazz = afro-cuban jazz | 100-220 | salsa | latin-kit jazz-kit upright-bass piano trumpet flute | Clave, montuno piano, tumbao bass, jazz solos.
Bossa nova = bossa | 110-145 | bossa-nova | brush-kit guitar upright-bass flute piano tenor-sax | Soft syncopated nylon guitar, maj7 and altered chords, bass on beats 1 and 3 with a pickup, calm voice.
Dixieland = trad jazz, new orleans jazz, hot jazz | 120-220 | second-line | jazz-kit tuba banjo trumpet clarinet trombone piano | Trumpet has the tune, clarinet weaves above and trombone slides below, all at once.
Gypsy jazz = jazz manouche, django | 120-240 | none | acoustic-guitar violin upright-bass clarinet accordion | No drums: guitar chops on 2 and 4 ("la pompe"), minor 6 chords, fast arpeggios.
Ragtime = | 80-110 | none | honky-tonk piano clarinet banjo | Left hand oom-pah, syncopated right hand, strains of 16 bars AABBACCDD, straight eighths.
Stride piano = | 120-200 | none | piano | Left hand leaps between bass note and chord, swinging right hand.
Vocal jazz = crooner, jazz standard, great american songbook | 60-160 | brush-ballad | brush-kit piano upright-bass strings brass | Elegant chords below a lyrical voice, brushes, ending with a slowed tag.
Jazz ballad = | 55-75 | brush-ballad | brush-kit piano upright-bass tenor-sax | Slow and spacious with rubato melody.
Jazz waltz = | 110-190 | jazz-waltz | jazz-kit piano upright-bass vibraphone flute | Swing in three.
Jazz noir = dark jazz, doom jazz | 50-80 | brush-ballad | brush-kit upright-bass muted-trumpet vibraphone rhodes | Rainy film noir, minor, very slow.
Nu jazz = electro jazz | 90-130 | breaks | jazz-kit rhodes upright-bass muted-trumpet pad | Jazz chords and solos on electronic beats.
Electro swing = | 110-130 | house | house-kit upright-bass clarinet trumpet banjo piano | Old swing riffs chopped over a house beat, swing 0.33.
Jazz blues = | 100-180 | swing | jazz-kit upright-bass piano tenor-sax jazz-guitar | 12 bars with ii-V in bars 9-10 and VI7 in bar 8.
Third stream = | 60-160 | none | piano vibraphone upright-bass strings clarinet french-horn | Jazz harmony and improvisation in classical forms such as fugue.
Exotica = tiki | 70-110 | bolero | latin-kit vibraphone marimba flute guitar upright-bass harp | 50s fantasy islands: vibraphone, bird calls, bongos, lush major sevenths and sixths.
Vaudeville = music hall | 100-160 | march | honky-tonk clarinet trombone banjo tuba studio-kit | Comic oom-pah song with secondary dominants, stops for the joke and a big finish.
`),
  family({
    name: 'Blues', sounds: 'studio-kit bass crunch-guitar piano harmonica',
    about: 'Expressive songs of lament and wit on a fixed 12-bar form.',
    harmony: '12 bars: I7 I7 I7 I7 | IV7 IV7 I7 I7 | V7 IV7 I7 V7. All dominant sevenths.',
    bass: 'Root, third, fifth, sixth and flat seventh in shuffled quarters.',
    melody: 'Minor pentatonic plus flat five over major chords, two bars of call and two of answer.',
    form: 'Repeat the 12 bars: vocal choruses, solo choruses, final chorus with turnaround ending.',
    mix: 'warm', avoid: 'Pop loops of four chords, straight machine drums.',
  }, `
Blues = 12-bar blues | 70-130 | blues-shuffle | studio-kit bass crunch-guitar piano harmonica | Shuffle feel, guitar or harmonica answers every sung line.
Delta blues = acoustic blues, country blues | 70-110 | none | acoustic-guitar harmonica | One guitar with thumb bass and slides, free timing, raw.
Chicago blues = electric blues | 80-130 | blues-shuffle | studio-kit bass crunch-guitar harmonica piano | Amplified band, wailing harmonica, stop-time riffs.
Slow blues = | 50-70 | slow-blues | studio-kit bass crunch-guitar rock-organ | 12/8 with long expressive bends.
Texas blues = | 90-140 | blues-shuffle | rock-kit bass crunch-guitar | Swinging, hard-hitting guitar.
Jump blues = | 140-200 | swing | jazz-kit upright-bass piano tenor-sax bari-sax trumpet | Up-tempo party blues with horns.
Boogie-woogie = boogie woogie | 120-180 | blues-shuffle | piano honky-tonk upright-bass brush-kit | Eight-to-the-bar left hand pattern, piano solo.
Piedmont blues = | 90-140 | none | acoustic-guitar | Ragtime-like fingerpicking with alternating bass.
Hill country blues = | 90-125 | rock | studio-kit crunch-guitar bass | One droning riff, hypnotic, no chord changes.
Swamp blues = louisiana blues, swamp rock | 80-120 | blues-shuffle | studio-kit bass twang-guitar harmonica accordion | Lazy, humid tremolo guitar.
Rhythm and blues, 50s = 50s r&b | 110-170 | rock-and-roll | studio-kit upright-bass piano tenor-sax twang-guitar | Jumping blues songs leading to rock and roll.
Soul blues = | 70-110 | soul | studio-kit bass rock-organ brass crunch-guitar | Blues singing with soul band and horns.
Gospel blues = | 70-110 | none | acoustic-guitar choir piano | Sacred words in blues style.
British blues = | 80-130 | blues-shuffle | rock-kit bass crunch-guitar rock-organ | Louder, guitar-hero version of Chicago blues.
Punk blues = garage blues | 110-160 | hard-rock | rock-kit crunch-guitar distorted-guitar | Two or three players, dirty and wild.
Spirituals = negro spiritual, work song | 50-100 | none | choir voice piano | Leader and answering choir, pentatonic melody with blue notes, claps and stomps.
`),
  family({
    name: 'Country and Americana', sounds: 'studio-kit bass acoustic-guitar twang-guitar violin banjo',
    about: 'Storytelling songs with acoustic and twanging string instruments.',
    harmony: 'Major key I-IV-V with ii and vi. Sus and add9 colours on guitar. Major pentatonic with slides from the flat third.',
    bass: 'Alternates root and fifth on beats 1 and 3.', melody: 'Clear and conversational, fiddle or guitar fills between the lines.',
    form: 'Verse, chorus, verse, chorus, solo, chorus. A tag repeats the last line.', mix: 'natural or bright',
    avoid: 'Jazz chords, heavy synths (outside country pop), minor key gloom.',
  }, `
Country = classic country, traditional country | 90-140 | two-step | studio-kit bass acoustic-guitar twang-guitar violin piano | Boom-chick rhythm with fiddle and guitar fills.
Honky-tonk = | 100-150 | two-step | brush-kit upright-bass honky-tonk twang-guitar violin | Barroom piano, two-beat bass, heartbreak.
Outlaw country = | 85-125 | train-beat | studio-kit bass acoustic-guitar twang-guitar harmonica | Rough and plain with rock attitude.
Bakersfield sound = | 110-150 | train-beat | studio-kit bass twang-guitar | Bright electric twang with a sharp beat.
Nashville sound = countrypolitan | 70-110 | country | brush-kit bass piano strings choir acoustic-guitar | Smooth strings and backing choir.
Country pop = modern country, contemporary country | 80-125 | country | studio-kit bass acoustic-guitar clean-guitar banjo piano | Pop structure and drums with country guitars.
Bro-country = | 80-110 | hard-rock | rock-kit bass crunch-guitar banjo 808-bass | Rock guitars with hip-hop touches, trucks and parties.
Country rock = | 100-140 | country | rock-kit bass twang-guitar acoustic-guitar crunch-guitar rock-organ | Rock band with country songs.
Country trap = country rap, hick-hop | 65-85 | trap | trap-kit 808-bass banjo acoustic-guitar violin | Banjo or guitar loop with trap drums.
Bluegrass = | 120-180 | none | banjo acoustic-guitar violin upright-bass | No drums. Banjo rolls in sixteenths, bass on 1 and 3, chop on 2 and 4 (muted guitar), fast solos in turn.
Progressive bluegrass = newgrass | 100-170 | none | banjo acoustic-guitar violin upright-bass cello | Bluegrass instruments with jazz and rock harmony.
Western swing = | 120-190 | swing | brush-kit upright-bass violin jazz-guitar trumpet accordion piano | Swing jazz played by a string band.
Western = cowboy songs, spaghetti western | 70-130 | train-beat | world-kit twang-guitar harmonica trumpet choir tubular-bells acoustic-guitar | Wide open minor melodies, whistles, galloping rhythm.
Americana = roots rock | 75-130 | country | brush-kit upright-bass acoustic-guitar twang-guitar rock-organ violin | Mix of folk, country and blues, organic.
Alternative country = alt-country | 80-130 | country | studio-kit bass acoustic-guitar crunch-guitar | Country songs with indie roughness.
Red dirt = texas country | 90-130 | country | rock-kit bass acoustic-guitar crunch-guitar violin | Loose, rocking and rural.
Appalachian folk = old-time, mountain music | 90-130 | none | violin banjo strumstick acoustic-guitar | Dance tunes in AABB form with drones, modal.
Cajun = | 110-170 | two-step | studio-kit accordion violin acoustic-guitar | Two-steps and waltzes from Louisiana in French.
Zydeco = | 110-160 | rock | studio-kit accordion bass muted-guitar latin-kit | Accordion blues with washboard and dance beat.
Tejano = tex-mex | 95-140 | cumbia | studio-kit accordion bass acoustic-guitar synth-brass | Polka and cumbia with pop polish.
Country waltz = | 85-120 | waltz | brush-kit upright-bass acoustic-guitar violin piano | Gentle three with bass on beat one.
Country gospel = | 80-130 | two-step | brush-kit upright-bass piano acoustic-guitar choir | Hymns with country harmony singing.
Cowpunk = country punk | 160-210 | train-beat | rock-kit picked-bass twang-guitar crunch-guitar | Country songs played with punk speed and dirt.
Yodeling = yodel, cowboy yodel | 90-150 | waltz | acoustic-guitar accordion upright-bass voice violin | I-IV-V in major with a melody that leaps between chest and head voice in sixths and octaves.
`),
  family({
    name: 'Folk and singer-songwriter', sounds: 'acoustic-guitar violin upright-bass piano',
    about: 'Songs and dance tunes on acoustic instruments, handed down or written in that spirit.',
    harmony: 'Simple diatonic chords, often modal (dorian, mixolydian). Drones on the root and fifth.',
    bass: 'Light, root and fifth, or only the guitar\'s low strings.', melody: 'Strophic: the same tune for each verse with small variations.',
    form: 'Verses with a refrain, or dance tunes of two 8-bar parts, each repeated.', mix: 'natural',
    avoid: 'Drum machines, heavy compression, complex jazz harmony.',
  }, `
Folk = traditional folk, contemporary folk | 80-130 | none | acoustic-guitar violin harmonica upright-bass | Fingerpicked or strummed guitar carrying a story.
Singer-songwriter = acoustic | 70-120 | brush-ballad | acoustic-guitar piano brush-kit upright-bass cello | Voice and one instrument first, others support quietly.
Indie folk = | 75-130 | folk-stomp | acoustic-guitar banjo piano choir brush-kit cello trumpet | Layered harmonies, warm and wistful.
Chamber folk = | 65-110 | none | acoustic-guitar cello violin flute harp | Folk songs with small classical ensemble.
Celtic = irish folk, irish traditional | 100-130 | reel | violin recorder flute world-kit acoustic-guitar harp accordion bagpipes | Reels in 4/4, all play the tune together with ornaments, dorian and mixolydian.
Irish jig = jig | 110-130 | jig | violin flute accordion world-kit acoustic-guitar | 6/8 dance, running eighths, AABB.
Scottish folk = highland | 90-130 | march | bagpipes violin orchestral-kit accordion | Pipes with drones, snare drum, strathspeys with dotted rhythm.
Sea shanty = shanty | 85-120 | folk-stomp | choir accordion violin world-kit | A leader sings and the crew answers, stomps.
Celtic ballad = | 60-80 | none | harp flute violin voice pad | Slow air in free time.
Medieval = medieval folk, bardcore, tavern music | 80-130 | reel | recorder strumstick psaltery world-kit bagpipes harp | Dorian or mixolydian tune with drone fifths, hand drums, no modern chords.
Nordic folk = scandinavian folk, viking, viking folk | 60-120 | taiko | psaltery violin world-kit voice choir strumstick | Dark drones, deep drums, minor modes, ritual feeling.
Swedish folk = polska | 90-115 | waltz | violin accordion clarinet strumstick | Polska in 3/4 with weight on 1 and 3, minor fiddle tunes in parallel harmony.
Polka = | 110-130 | polka | accordion tuba clarinet trumpet studio-kit | Oom-pah in 2/4, happy major, parts of 16 bars.
Balkan folk = balkan, balkan brass | 110-180 | balkan-brass | brass trumpet tuba clarinet accordion world-kit | Hot-tempered brass in phrygian dominant, odd meters such as 7/8 (balkan-seven) and 9/8.
Klezmer = jewish folk | 90-180 | polka | clarinet violin accordion upright-bass trumpet studio-kit | Laughing and crying clarinet in freygish (phrygian dominant), speeding up.
Russian folk = slavic folk, kalinka | 70-160 | polka | accordion guitar choir tremolo-strings | Minor melody that starts slow and accelerates.
Greek folk = sirtaki, laika | 70-160 | polka | acoustic-guitar strumstick violin accordion | Plucked tremolo melody in thirds, gradual speeding up.
Italian folk = tarantella | 80-160 | jig | accordion guitar violin world-kit | 6/8 tarantella with tambourine, or romantic serenade.
French chanson = musette, paris cafe | 80-180 | waltz | accordion guitar upright-bass clarinet piano | Waltzing accordion in minor with chromatic runs.
Fado = | 60-90 | none | guitar acoustic-guitar voice | Portuguese longing: ornate steel-string lines around the voice, minor, rubato.
Flamenco = | 80-180 | tangos-flamenco | guitar world-kit voice | Andalusian cadence iv-III-II-I in phrygian, hand claps, rapid strums. Bulerías use the buleria pattern in 12.
Rumba flamenca = gipsy kings, catalan rumba | 100-125 | tangos-flamenco | guitar world-kit bass voice | Percussive strumming, happy minor chords, claps.
Alpine folk = volksmusik | 90-130 | waltz | accordion tuba clarinet acoustic-guitar | Major triads, waltzes and ländler, yodelling leaps.
Hungarian folk = csardas, romani music | 60-200 | polka | violin clarinet zither upright-bass | Slow passionate part (lassú) then ever faster (friss), harmonic minor with raised fourth.
Neofolk = dark folk | 60-110 | march | acoustic-guitar cello world-kit chamber-organ | Sombre acoustic guitar with martial drums.
Freak folk = psychedelic folk | 70-120 | none | acoustic-guitar flute zither recorder world-kit | Dreamy and odd.
Sami joik = joik | 60-110 | taiko | voice world-kit dark-pad | Circular wordless chant in pentatonic with a frame drum.
Campfire = strum along | 80-120 | none | acoustic-guitar ukulele harmonica | Four easy chords everybody can sing.
Swedish visa = visa, visor, trubadur | 65-120 | none | guitar acoustic-guitar flute cello accordion | Poetic Scandinavian song with fingerpicked guitar, often in 3/4 and minor. Words come first.
Hambo = | 120-135 | waltz | violin accordion psaltery contrabass | Swedish couple dance in 3/4 with weight on the first beat, eight-bar phrases, fiddle in thirds.
Humppa = finnish humppa | 200-260 | polka | accordion tuba studio-kit clarinet acoustic-guitar | Frantic Finnish oom-pah in minor.
Rembetika = rebetiko, rebetika, greek blues | 60-130 | none | strumstick guitar accordion violin | Greek urban songs with bouzouki-like tremolo, hijaz scale. Zeibekiko is in slow 9/4.
Chalga = pop-folk, bulgarian pop folk | 90-130 | maqsum | club-kit world-kit clarinet accordion synth-bass string-machine | Balkan dance pop with fast ornaments and phrygian dominant melodies.
Manele = | 85-120 | maqsum | club-kit world-kit clarinet accordion synth-bass violin | Romanian and Roma pop: virtuosic synth or accordion ornaments, minor with raised fourth and seventh.
Jota = | 120-180 | waltz-viennese | guitar strumstick accordion world-kit | Spanish dance in fast 3/4 with castanets, alternating I and V7.
Sardana = cobla | 100-115 | none | oboe trumpet trombone flute contrabass world-kit | Catalan circle dance in 6/8 with bright reed band.
`),
  family({
    name: 'Classical and orchestral', sounds: 'strings violin cello french-horn flute oboe piano timpani',
    about: 'Composed music where themes are developed and dynamics shape the form.',
    harmony: 'Functional harmony with voice leading: move each part by step, avoid parallel fifths. Modulate to the dominant or relative key.',
    bass: 'Cello and double bass, clearly independent from the melody.', melody: 'Themes in 4 or 8-bar phrases, varied, sequenced and passed between instruments.',
    form: 'Ternary ABA, rondo, theme with variations or sonata form. Use velocity for crescendos.',
    mix: 'natural with Concert hall reverb. Never loud.', avoid: 'Drum kits, loops copied without change, constant velocity.',
  }, `
Classical = classical period, mozart style, viennese classical | 60-160 | none | piano strings violin oboe french-horn timpani | Balanced 4+4 bar phrases, broken-chord (Alberti) accompaniment, clear cadences, elegance.
Baroque = bach style, handel | 60-130 | none | harpsichord strings violin cello oboe recorder trumpet chamber-organ | Constant motion, counterpoint, sequences in circle of fifths, one mood per piece, no gradual dynamics.
Fugue = counterpoint | 60-110 | none | organ harpsichord strings | A subject enters alone, is answered at the fifth, voices enter one by one, episodes, stretto.
Renaissance = madrigal, early music | 60-100 | none | choir recorder chamber-organ strumstick | Four or five equal voices that imitate each other, modal, smooth.
Gregorian chant = plainchant | 50-70 | none | choir chamber-organ | One unaccompanied line in a church mode, free rhythm, much reverb.
Romantic = chopin style, romantic era | 50-160 | none | piano strings cello french-horn harp | Long singing melody, chromatic chords, rubato, big climaxes.
Impressionism = impressionist, debussy style, ravel | 50-110 | none | piano harp flute strings celesta | Whole-tone and pentatonic scales, parallel ninth chords, colour before direction.
Twentieth-century modern = modernist, stravinsky | 60-160 | none | orchestral-kit strings bassoon trumpet piano clarinet | Changing meters, dissonance, sharp accents.
Minimalism = minimal classical, reich, glass | 90-160 | none | marimba piano strings clarinet vibraphone | Short patterns repeated and shifted slowly out of phase, steady eighths, slow harmony.
Neoclassical = modern classical piano, contemporary classical, neo-classical | 55-100 | none | felt-piano cello violin strings air-pad | Intimate felt piano with repeating arpeggios and slow strings.
Piano solo = | 50-120 | none | piano felt-piano | Left hand arpeggios, right hand melody, pedal through long notes.
String quartet = chamber music | 60-150 | none | violin cello strings | Four voices in conversation. Use two violin tracks, strings for viola and cello.
Symphony = symphonic | 50-160 | none | strings french-horn trumpet trombone flute oboe clarinet bassoon timpani orchestral-kit | Full orchestra: strings carry, winds colour, brass and timpani for climaxes.
Concerto = | 60-160 | none | violin piano strings french-horn oboe timpani | A soloist in dialogue with the orchestra, with cadenza.
Opera = aria | 50-140 | none | voice strings french-horn clarinet harp timpani | Orchestra supports a dramatic voice.
Waltz = viennese waltz, ballroom waltz | 150-190 | waltz-viennese | strings violin french-horn flute harp orchestral-kit | Bass on 1, chords on 2 and 3, flowing melody. Slow waltz 84-90.
March = military march, marching band | 110-125 | march | brass trumpet piccolo tuba clarinet orchestral-kit | Oom-pah bass, piccolo countermelody, trio in the subdominant.
Choral = hymn, sacred, choir music | 55-90 | none | choir organ chamber-organ | Four-part harmony, a chord on each beat, plagal ending.
Ballet = | 60-160 | none | strings celesta harp flute clarinet pizzicato | Light characteristic dances with clear phrases.
Lullaby = | 55-80 | none | music-box celesta harp felt-piano voice | Rocking 3/4 or 6/8 with two or three chords.
Requiem = funeral, sacred orchestral | 45-80 | none | choir strings trombone organ timpani | Slow minor, solemn choir, storms for the Dies irae.
Expressionism = atonal, schoenberg style | 50-120 | none | piano violin cello clarinet | No key. Wide leaps, sharp contrasts and tense seconds and sevenths.
Serialism = twelve-tone, dodecaphonic | 50-120 | none | piano violin cello clarinet flute vibraphone | Order all twelve notes in a row, and use it forwards, backwards and inverted without repeating a note early.
Spectralism = spectral music | 40-70 | none | strings flute french-horn vibraphone glass-harmonica tubular-bells | Chords built from the overtone series of a low note, changing extremely slowly.
`),
  family({
    name: 'Film, games and moods', sounds: 'strings french-horn choir piano orchestral-kit dark-pad',
    about: 'Music that serves a picture, game or mood.',
    harmony: 'Minor and modal with chords a third apart (Cm-Ab-Fm, or C-E-Ab), pedal notes, sus chords.',
    bass: 'Contrabass, cello, synth sub.', melody: 'Short memorable motif of 3 to 6 notes that returns in new clothes.',
    form: 'Build in intensity by adding layers each 8 bars. For games, make the end lead back to the start.',
    mix: 'natural for score, loud for trailers', avoid: 'Verse and chorus form, vocals with lyrics.',
  }, `
Cinematic = film score, movie score, soundtrack | 60-130 | trailer | strings french-horn staccato-strings choir piano orchestral-kit | Ostinato in short strings, horns with the theme, swelling chords.
Epic = epic orchestral, trailer music, battle music | 80-150 | trailer | orchestral-kit staccato-strings french-horn trombone choir impact riser tremolo-strings | Huge drums, brass on i-VI-III-VII, choir, three acts of rising intensity, hard stop.
Action score = chase music | 130-170 | taiko | orchestral-kit staccato-strings trombone bright-bass reese-bass | Driving sixteenth ostinatos, irregular brass accents.
Horror = horror score, scary | 50-90 | none | tremolo-strings dark-pad music-box glass-harmonica contrabass impact | Clusters of semitones, silence, sudden hits, innocent music box.
Suspense = thriller, tension | 70-120 | minimal | dark-pad pizzicato tremolo-strings contrabass sub-bass | A pulse and one held note that never resolves.
Fantasy = adventure, rpg | 70-130 | none | french-horn strings harp flute choir celesta | Lydian and mixolydian wonder, heroic horn theme.
Sci-fi = space score, futuristic | 60-120 | none | synth-choir glass-pad sub-bass whistle-lead string-machine | Vast synths, slow arpeggios, unusual chord jumps.
Cyberpunk = | 90-130 | industrial | hard-kit reese-bass growl-bass dark-pad saw-lead | Dirty synth bass in sixteenths, neon and menace.
Romantic score = love theme | 55-80 | none | piano strings cello oboe harp | Tender melody with major sevenths and suspensions.
Sad = emotional, melancholic | 50-80 | none | felt-piano cello violin strings air-pad | Slow minor chords, falling melody, much space.
Comedy = quirky, sneaky, cartoon | 100-150 | none | pizzicato bassoon clarinet xylophone tuba | Tiptoeing pizzicato, wrong notes, pauses.
Corporate = advertising, inspirational, uplifting background | 100-125 | pop | piano clean-guitar muted-guitar strings bells studio-kit | Muted guitar eighths, I-V-vi-IV, optimistic and neutral.
Video game music = vgm, game soundtrack | 90-170 | chiptune | chip-lead strings bells square-lead piano studio-kit | Strong loopable melody that suits its scene.
Boss battle = | 140-190 | metal | rock-kit distorted-guitar choir strings organ staccato-strings | Metal and orchestra, diminished chords, relentless.
Documentary = nature | 60-110 | none | piano strings marimba air-pad harp | Curious, unobtrusive patterns.
Noir = detective | 60-90 | brush-ballad | muted-trumpet upright-bass vibraphone brush-kit piano | Minor sixth chords and smoke.
Lo-fi game cozy = cozy, farm game | 75-110 | none | ukulele clarinet marimba felt-piano recorder | Gentle major pentatonic tunes.
Circus = carnival | 100-160 | polka | brass accordion tuba piccolo xylophone orchestral-kit | Chromatic runs and oom-pah.
`),
  family({
    name: 'Latin', sounds: 'latin-kit bass piano guitar brass',
    about: 'Dance music of Latin America and Spain, built on interlocking percussion.',
    harmony: 'Minor i-iv-V7 or major I-IV-V7, montuno patterns, dominant sevenths.',
    bass: 'Often leaves out beat one: tumbao plays on the "and" of 2 and on 4.',
    melody: 'Call and response between singer, chorus and horns.',
    form: 'Verses, then a long open section over two chords (montuno) with responses and solos, breaks in unison.',
    mix: 'bright or punchy', avoid: 'Rock backbeat, ignoring the clave: every part must fit the same 3-2 or 2-3 clave.',
  }, `
Reggaeton = perreo, reguetón | 88-100 | reggaeton | club-kit sub-bass guitar dark-bell pluck pad | Dembow snare in 3-3-2 above a four kick, minor loop of four chords, sub on the kick.
Old school reggaeton = classic reggaeton | 90-98 | reggaeton-old | club-kit synth-bass strings square-lead | Harder dembow, simple synth strings, claps.
Neoperreo = | 90-105 | dembow | club-kit growl-bass dark-pad | Dark, digital underground reggaeton.
Dominican dembow = dembow | 110-125 | dembow | club-kit 808-bass square-lead | Fast, minimal and repeating, few notes besides the beat.
Moombahton pop = | 95-108 | moombahton | club-kit pluck sub-bass muted-guitar | Pop songs over a softened dembow.
Salsa = salsa dura | 160-220 | salsa | latin-kit piano bass trumpet trombone | Clave rules. Piano montuno in octaves, tumbao bass, horn lines (moñas), coro and soneo.
Salsa romántica = | 160-190 | salsa | latin-kit piano bass strings trumpet | Softer salsa with love ballad harmony.
Timba = | 170-210 | salsa | latin-kit studio-kit piano synth-brass bass trumpet | Cuban salsa with funk, sudden bass breaks and complex horns.
Son cubano = son | 80-120 | rumba | latin-kit guitar upright-bass trumpet voice | Plucked guajeo, clave and trumpet, the root of salsa.
Mambo = | 170-210 | mambo | latin-kit brass alto-sax piano upright-bass trumpet | Big band riffs layered, shouts and breaks.
Cha-cha-chá = cha cha | 110-128 | cha-cha | latin-kit flute violin piano upright-bass | Cowbell on each beat, "cha-cha-chá" on 4-and-1, flute and violins.
Bolero = | 70-100 | bolero | latin-kit guitar piano upright-bass strings trumpet | Romantic slow songs with rich chords and requinto guitar.
Rumba = afro-cuban rumba, guaguancó | 90-130 | rumba | latin-kit voice | Only percussion and voices.
Cumbia = cumbia colombiana | 85-110 | cumbia | latin-kit accordion bass clarinet guitar | Scraping guiro "chu-cu-chu", bass on 1, 3 and 4, simple minor I-V.
Cumbia sonidera = mexican cumbia, cumbia rebajada | 75-100 | cumbia | latin-kit synth-bass accordion square-lead | Synth hooks and slowed groove.
Cumbia villera = digital cumbia, electrocumbia | 85-105 | cumbia | latin-kit club-kit synth-bass square-lead | Keytar melodies, electronic and streetwise.
Chicha = peruvian cumbia, psychedelic cumbia | 95-115 | cumbia | latin-kit twang-guitar rock-organ bass | Surf guitar with wah and Andean pentatonic tunes.
Merengue = | 130-165 | merengue | latin-kit studio-kit alto-sax accordion bass piano | Fast two-beat, sax riffs in arpeggios, guira.
Bachata = | 115-135 | bachata | latin-kit clean-guitar bass acoustic-guitar | Arpeggiated electric guitar with chorus, bongo with accent on beat 4, i-VII-VI-V.
Vallenato = | 90-150 | cumbia | latin-kit accordion bass guitar | Accordion-led Colombian stories.
Samba = samba enredo | 95-110 | samba | latin-kit guitar bass flute trombone choir | Surdo on 2, constant sixteenth shakers, sung chorus, felt in two.
Pagode = samba pagode | 80-100 | partido-alto | latin-kit guitar banjo bass | Intimate samba with banjo-like cavaquinho and pandeiro.
MPB = brazilian popular music, tropicália | 75-125 | bossa-nova | brush-kit guitar bass flute rhodes strings | Sophisticated harmony with Brazilian rhythms.
Forró = baião, xote | 80-130 | tangos-flamenco | latin-kit accordion bass guitar | Accordion, triangle and zabumba, mixolydian with raised fourth.
Sertanejo = brazilian country | 80-130 | pop | studio-kit accordion acoustic-guitar bass | Duets in thirds, romantic pop country.
Axé = | 110-145 | samba | latin-kit studio-kit muted-guitar brass bass | Bahian carnival pop.
Tango = argentine tango | 110-135 | none | accordion violin piano contrabass | Sharp marcato quarters or 3-3-2, dramatic minor, no drums, bandoneon phrases (accordion).
Nuevo tango = piazzolla | 60-140 | none | accordion violin piano contrabass jazz-guitar | 3-3-2 accents, jazz chords and counterpoint.
Electrotango = | 100-125 | house | house-kit accordion violin upright-bass piano | Tango phrases over downtempo or house.
Milonga = | 95-120 | habanera | guitar accordion violin contrabass | Habanera rhythm, playful or rural.
Habanera = | 55-70 | habanera | piano guitar strings | Dotted bass rhythm from Cuba to opera.
Mariachi = ranchera | 90-200 | waltz | trumpet violin guitar acoustic-guitar | Trumpets in thirds, violins, strums. Ranchera in 3/4 or 2/4, no drums.
Son jarocho = | 90-130 | jig | harp guitar ukulele world-kit | Rapid strums mixing 6/8 and 3/4 (La Bamba in 4/4).
Norteño = norteno, conjunto | 100-150 | norteno | studio-kit accordion bass acoustic-guitar | Polka bass, accordion fills in thirds, corridos.
Corridos tumbados = corridos bélicos, sad sierreño, trap corridos | 100-150 | none | guitar acoustic-guitar tuba trombone bass | Virtuosic requinto guitar fills, thumping tuba or bass, 3/4 or 4/4, little percussion, trap attitude.
Banda = banda sinaloense, quebradita | 100-180 | banda | orchestral-kit tuba clarinet trombone trumpet | Brass band with clarinet and tuba, polka and waltz.
Andean = huayno, el condor pasa | 80-120 | reel | ocarina recorder guitar ukulele world-kit | Minor pentatonic panpipe tunes with charango strums.
Nueva canción = trova | 70-120 | none | guitar voice flute world-kit cello | Poetic political songs on guitar.
Bossa pop = | 110-130 | bossa-nova | studio-kit guitar bass rhodes flute | Light pop with bossa guitar.
Latin rock = santana style | 100-135 | cha-cha | rock-kit latin-kit crunch-guitar rock-organ bass | Singing lead guitar in dorian (i7-IV7), congas and organ.
Boogaloo = latin soul | 115-140 | soul | latin-kit studio-kit piano bass trumpet | Soul backbeat with Latin piano riff.
Guaracha = zapateo, aleteo | 126-130 | tech-house | latin-kit club-kit hard-lead brass | Electronic Colombian club music with tribal drums and brass.
Reparto = cubatón | 90-105 | dembow | club-kit latin-kit square-lead 808-bass | Cuban reggaeton with clave.
Champeta = | 90-140 | soukous | studio-kit muted-guitar bass | Colombian coast music with Congolese guitars.
Bachaton = bachata reggaeton | 100-125 | reggaeton | latin-kit club-kit clean-guitar guitar 808-bass | Bachata guitar arpeggios over a reggaeton beat, romantic minor chords.
Trapeton = trap-reggaeton | 85-100 | reggaeton | trap-kit latin-kit 808-bass dark-pad pluck | Dembow snare with trap hats and 808s.
Brega = brega funk, tecnobrega | 90-170 | baile-funk | club-kit synth-bass square-lead synth-brass accordion | Romantic and kitschy Brazilian pop. Brega funk has metallic syncopated snares at about 160.
Candombe = | 95-130 | rumba | world-kit latin-kit bass piano guitar | Uruguayan: three interlocking drums over a 3-2 clave.
Cueca = zamacueca | 110-140 | six-eight | guitar accordion harp world-kit | Chilean dance that mixes 6/8 and 3/4, major key, claps.
Duranguense = pasito duranguense | 120-150 | polka | studio-kit synth-brass accordion tuba tenor-sax | Fast banda for keyboards with synthetic tuba and rolling drums.
Narcocorrido = corrido, corrido belico | 100-160 | none | guitar strumstick accordion tuba trombone | A story in long verses over a waltz or polka, requinto runs between the lines.
`),
  family({
    name: 'Caribbean', sounds: 'studio-kit bass muted-guitar jazz-organ brass',
    about: 'Island styles with weight on the offbeats and heavy bass.',
    harmony: 'Two to four simple chords, I-IV, I-V-vi-IV or i-VII.', bass: 'Melodic, loud and full of rests.',
    melody: 'Relaxed, repeated chants and horn lines.', form: 'Verse and chorus with instrumental dub sections where parts drop out.',
    mix: 'warm with heavy bass', avoid: 'Accents on beats 1 and 3 from guitar or keys, busy cymbals.',
  }, `
Reggae = roots reggae | 65-85 | one-drop | studio-kit vintage-bass muted-guitar jazz-organ trombone | One drop: kick and rim on 3. Guitar chop on 2 and 4, bubbling organ, bass melody.
Dub = | 65-80 | steppers | studio-kit vintage-bass muted-guitar jazz-organ harmonica | A reggae song taken apart: only drums and bass, echoes of the other parts coming and going.
Lovers rock = | 70-85 | rockers | studio-kit bass rhodes muted-guitar strings | Romantic, smooth reggae with soul chords.
Rocksteady = | 75-100 | one-drop | studio-kit vintage-bass muted-guitar piano choir | Slower ska with singing bass lines and vocal trios.
Ska = first wave ska | 110-140 | ska | studio-kit upright-bass clean-guitar piano trumpet trombone tenor-sax | Offbeat eighths on guitar and piano, walking bass, horn themes.
2 tone = two tone, second wave ska | 125-155 | ska | studio-kit picked-bass clean-guitar rock-organ trombone | Ska with punk edge.
Dancehall = ragga, bashment | 90-108 | dancehall | club-kit 808-bass sub-bass pluck rave-stab | Kick pattern in 3-3-2, sparse digital riddim, minor hook of two bars.
Modern dancehall = trap dancehall | 80-105 | dancehall | trap-kit 808-bass dark-bell dark-pad | Dark trap melodies on dancehall drums.
Reggae fusion = reggae pop | 80-110 | one-drop | studio-kit bass muted-guitar piano pad | Pop hooks with an offbeat chop.
Steppers dub = uk dub | 120-145 | steppers | house-kit sub-bass harmonica jazz-organ | Four kicks a bar, colossal bass, sirens.
Soca = | 110-165 | soca | studio-kit world-kit brass bass steel-drums square-lead | Carnival energy, constant drive, brass and chants. Groovy soca 110-120, power soca 155-165.
Calypso = | 90-130 | calypso | studio-kit steel-drums upright-bass trumpet guitar | Witty songs over I-IV-V, syncopated and sunny.
Steelpan = steel band | 90-140 | calypso | steel-drums studio-kit bass world-kit | Rolls on long notes, all parts on pans.
Zouk = | 90-115 | zouk | eighties-kit digital-bass fm-piano clean-guitar brass | French Antilles dance music, romantic and polished.
Kompa = compas, konpa | 95-125 | kompa | studio-kit bass clean-guitar synth-brass rhodes | Haitian: steady cowbell and hats, bubbling guitar, long groove section.
Kizomba = | 80-100 | zouk | trap-kit sub-bass rhodes clean-guitar pad | Slow, sensual zouk with R&B sound.
Bouyon = | 140-165 | soca | club-kit synth-bass square-lead | Fast Dominican party music.
Mento = | 90-120 | calypso | banjo acoustic-guitar upright-bass world-kit | Rural Jamaican acoustic ancestor of ska.
Reggae gospel = | 70-90 | one-drop | studio-kit bass jazz-organ choir muted-guitar | Hymns on the one drop.
Hawaiian = island music, hula | 70-115 | none | ukulele guitar steel-drums voice upright-bass | Gentle strums, sixths and slides, major key.
Junkanoo = | 110-140 | samba | world-kit brass trombone | Bahamian goatskin drums, cowbells and brass.
Shatta = | 95-110 | dancehall | club-kit sub-bass square-lead | Martinique dancehall: almost only heavy bass and drums, one small hook.
Dennery segment = lucian kuduro | 130-150 | soca | club-kit synth-bass hard-lead steel-drums | Raw party soca from Saint Lucia with kuduro drums and chants.
Chutney = chutney soca | 110-160 | soca | world-kit studio-kit accordion synth-bass brass | Indian-Caribbean: dholak and harmonium (accordion) melodies over a soca beat.
`),
  family({
    name: 'African', sounds: 'world-kit studio-kit muted-guitar bass balafon',
    about: 'Styles where interlocking rhythms carry the song.',
    harmony: 'Few chords, I-IV-V or a two-chord vamp, pentatonic and mixolydian.', bass: 'Short repeating melodic pattern with rests.',
    melody: 'Overlapping short guitar or keyboard loops, call and response singing.', form: 'Long grooves, parts enter one at a time, the last section speeds up in energy.',
    mix: 'punchy', avoid: 'A plain rock beat, treating "African" as one style: pick the country or style.',
  }, `
Afrobeats = afro pop, afropop, naija | 95-115 | afrobeats | world-kit trap-kit muted-guitar sub-bass kalimba soft-pluck tenor-sax | Soft kick, 3-2 rim pattern, shakers, gentle minor or major loop of two bars, sweet melody, log drum optional.
Afrobeat = fela, 70s afrobeat | 95-125 | afrobeat | studio-kit world-kit bass muted-guitar brass bari-sax rock-organ | Ten-minute funk in one minor mode: interlocking tenor guitars, heavy horn riffs, organ solo.
Alté = alte | 85-110 | afrobeats | trap-kit rhodes clean-guitar sub-bass | Nigerian alternative with R&B and indie.
Afroswing = afro bashment | 95-110 | dancehall | trap-kit 808-bass marimba soft-pluck muted-guitar | British mix of afrobeats, dancehall and rap.
Highlife = | 100-130 | highlife | studio-kit world-kit clean-guitar muted-guitar brass bass | Two sparkling guitars in thirds, happy I-IV-V, horns.
Palm-wine = | 90-115 | none | acoustic-guitar world-kit | Relaxed fingerpicked ancestor of highlife.
Jùjú = juju music | 100-125 | highlife | world-kit clean-guitar muted-guitar bass | Talking drums and layers of guitar.
Fuji = | 110-140 | bell-12-8 | world-kit voice | Yoruba percussion orchestra with singing.
Hiplife = azonto | 95-130 | afrobeats | club-kit synth-bass muted-guitar | Ghanaian rap and dance pop.
Soukous = congolese rumba, ndombolo, lingala | 110-160 | soukous | studio-kit clean-guitar muted-guitar bass brass | Slow sung part, then fast seben: endless shimmering guitar loops over I-IV-V.
Makossa = | 105-130 | disco | studio-kit bass muted-guitar brass | Cameroonian funk with a strong slapped bass.
Bikutsi = | 120-160 | bell-12-8 | studio-kit clean-guitar bass | Rapid 6/8 with guitars played like a balafon.
Mbalax = | 100-130 | bell-12-8 | world-kit studio-kit muted-guitar bass synth-brass | Senegalese sabar drums in complex cross-rhythm.
Mandé music = griot, malian | 70-120 | bell-12-8 | balafon harp guitar world-kit voice | Flowing kora patterns (harp), heptatonic, praise singing.
Desert blues = tuareg, tishoumaren | 80-130 | keherwa | world-kit crunch-guitar clean-guitar bass | Hypnotic pentatonic guitar over camel-walk rhythm and claps.
Township jive = mbaqanga | 110-135 | disco | studio-kit bass clean-guitar accordion alto-sax choir | Bouncing I-IV-I64-V loop, active bass, groaning lead and female chorus.
Marabi = kwela, south african jazz | 110-150 | swing | brush-kit upright-bass piano alto-sax recorder | I-IV-I64-V loop with pennywhistle or sax.
Isicathamiya = zulu choir, mbube | 60-100 | none | choir voice | Soft male choir, I-IV-V, call and response.
Kwaito = | 95-115 | house | house-kit synth-bass piano rave-stab | Slowed house with chants, South Africa in the 90s.
Maskandi = | 100-125 | highlife | studio-kit acoustic-guitar bass accordion violin | Zulu fingerpicked guitar and driving bass.
Shangaan electro = | 170-190 | kuduro | world-kit marimba chip-lead | Frantic marimba-like synth loops, no bass.
Singeli = | 200-300 | kuduro | club-kit chip-lead square-lead | Tanzanian music at extreme speed.
Bongo flava = | 85-105 | afrobeats | trap-kit muted-guitar kalimba sub-bass strings | Tanzanian pop with R&B and taarab colours.
Gengetone = kenyan | 90-105 | dembow | club-kit 808-bass square-lead | Street party music related to dancehall.
Benga = | 130-170 | soukous | studio-kit clean-guitar bass | Kenyan quick guitar conversing with voice.
Taarab = | 70-110 | maqsum | world-kit violin accordion zither strings | Swahili coast poetry with Arab orchestra.
Ethio-jazz = ethiopian jazz | 80-120 | trip-hop | studio-kit bass rhodes vibraphone tenor-sax brass | Dark pentatonic scales with semitones (C Db F G Ab), slinky 6/8 or funk.
Gnawa = | 80-140 | bell-12-8 | world-kit upright-bass voice choir | Moroccan trance: low plucked lute riff, metal castanets.
Raï = rai | 90-125 | maqsum | studio-kit world-kit synth-bass accordion string-machine | Algerian pop with Arabic melody and synths.
Chaabi and shaabi = mahraganat, egyptian street | 95-125 | maqsum | world-kit club-kit square-lead 808-bass accordion | Loud autotuned street music on maqsum rhythm.
Marrabenta = | 110-140 | highlife | studio-kit muted-guitar bass brass | Mozambican festive guitar pop.
Semba = | 100-130 | samba | world-kit studio-kit muted-guitar bass accordion | Angolan roots of samba and kizomba.
Sega = maloya | 90-130 | six-eight | world-kit voice bass accordion | Indian Ocean 6/8 dance.
Morna = coladeira, cape verde | 60-120 | bolero | guitar ukulele violin piano | Minor key longing with cavaquinho.
African percussion = djembe ensemble | 100-140 | bell-12-8 | world-kit balafon | Layers of drums in 12/8 with a bell pattern that all follow.
Coupe-decale = | 120-140 | soukous | world-kit club-kit clean-guitar synth-bass pluck | Ivorian dance: rolling snares, looping guitar or synth, shouts.
Mchiriku = | 160-220 | kuduro | world-kit chip-lead square-lead | Tanzanian street music: cheap distorted keyboard loops over furious drums.
Apala = sakara | 90-120 | bell-12-8 | world-kit kalimba voice choir | Yoruba talking drums, thumb piano, praise singing without chords.
Chimurenga = mbira music | 100-130 | bell-12-8 | kalimba clean-guitar muted-guitar bass world-kit | Zimbabwean mbira patterns moved to guitar, rolling 12/8, cyclic four-phrase harmony.
Funana = | 110-160 | merengue | accordion world-kit bass clean-guitar | Cape Verdean accordion dance with scraped iron, two alternating chords.
`),
  family({
    name: 'Middle Eastern and Asian', sounds: 'world-kit zither violin flute strings',
    about: 'Melody-centred traditions, each with its own scales and rhythm cycles.',
    harmony: 'Usually a drone or unison melody instead of chords. Modern pop adds simple minor chords.',
    bass: 'Drone on the root, or following the rhythm cycle.', melody: 'Ornamented single line, moving mostly by step, with repeated notes and turns.',
    form: 'Slow free introduction, then rhythm enters and tempo increases.', mix: 'natural or bright',
    avoid: 'Western chord progressions under traditional melodies, mixing instruments from unrelated countries.',
  }, `
Arabic pop = khaleeji, middle eastern pop | 85-125 | maqsum | world-kit club-kit strings violin zither synth-bass | Unison string answers to the voice, hijaz scale (D Eb F# G A Bb C), darbuka.
Arabic classical = tarab, maqam | 60-110 | maqsum | violin zither flute cello world-kit | Orchestra in unison, maqam modulation, improvised taqsim.
Belly dance = raqs sharqi | 90-140 | saidi | world-kit violin accordion zither flute | Entrance piece, slow part, drum solo.
Dabke = levantine | 110-130 | malfuf | world-kit square-lead bagpipes synth-bass | Line dance with reedy leads and stomps.
Turkish pop = arabesque, arabesk | 85-125 | maqsum | world-kit studio-kit strings clarinet zither synth-bass | Phrygian dominant melodies, dramatic strings.
Turkish folk = anatolian | 80-140 | balkan-seven | strumstick world-kit clarinet violin | Saz-like strings, meters of 5, 7 and 9.
Anatolian rock = turkish psychedelia | 95-125 | rock | rock-kit vintage-bass crunch-guitar rock-organ strumstick | Folk melodies with fuzz and organ.
Persian = iranian, persian classical | 60-130 | six-eight | zither violin flute world-kit | Subtle microtonal modes, tremolo plucking, lively 6/8 in pop.
Israeli pop = mizrahi | 95-130 | maqsum | world-kit house-kit synth-bass clarinet guitar | Mediterranean dance pop.
Bollywood = filmi, hindi film | 85-135 | keherwa | world-kit studio-kit strings flute zither synth-bass brass | Catchy raga-based melody, string interludes, big dance chorus.
Indian classical = raga, hindustani, carnatic | 50-180 | dadra | zither flute violin world-kit voice | One raga over a drone, slow alap without rhythm, then tala and accelerating improvisation.
Bhangra = punjabi | 90-110 | bhangra | world-kit club-kit strumstick synth-bass square-lead | Swinging dhol, tumbi riff of one or two notes, shouts.
Punjabi hip-hop = desi hip-hop | 85-105 | trap | trap-kit 808-bass strumstick flute | Trap drums with tumbi loops.
Qawwali = sufi | 70-140 | keherwa | world-kit accordion choir voice | Harmonium (accordion), claps, chorus and rising ecstasy.
Tamil and Telugu film music = kollywood, kuthu | 100-150 | keherwa | world-kit club-kit brass violin synth-bass | Explosive folk drums with brass and electronic bass.
Chinese traditional = guzheng, chinese folk | 50-100 | none | zither erhu flute harp | Pentatonic melodies with slides, sparse and flowing like nature.
Guofeng = china wind, zhongguo feng | 70-100 | pop | studio-kit zither erhu flute piano strings | Pentatonic pop with ancient imagery.
Japanese traditional = koto, shakuhachi, gagaku | 50-90 | none | zither flute world-kit | In scale (D Eb G A Bb), silence as important as sound.
Taiko = japanese drums | 90-140 | taiko | orchestral-kit world-kit flute | Massive unison drum patterns with shouts.
Enka = | 65-100 | bolero | studio-kit strings zither tenor-sax guitar | Japanese sentimental ballad, pentatonic minor, strong vibrato.
Japanese trap = asian trap | 130-150 | trap | trap-kit 808-bass zither flute | Koto-like loops in the in scale with trap drums.
Trot = korean trot | 110-140 | disco-polo | studio-kit accordion synth-brass bass string-machine | Two-beat rhythm with bent sentimental vocals.
Korean traditional = gugak | 50-120 | six-eight | zither flute world-kit erhu | Swaying 12/8, deep vibrato.
Gamelan = balinese, javanese | 60-160 | none | vibraphone tubular-bells marimba balafon orchestral-kit | Interlocking bronze patterns in five-note scales, gongs mark long cycles.
Dangdut = koplo | 90-140 | keherwa | world-kit studio-kit bass flute synth-brass clean-guitar | Indonesian dance pop with tabla-like drums and Indian colour.
Vinahouse = vietnamese house | 130-145 | bounce | club-kit fm-bass hard-lead zither | Very fast bouncing EDM with sharp leads.
Vietnamese traditional = | 50-90 | none | zither flute world-kit | Dan tranh with bent notes, pentatonic.
Thai molam = luk thung, isan | 80-130 | funk | studio-kit bass strumstick accordion clean-guitar | Khaen-like drones and rolling lute riffs on funk drums.
Budots = filipino | 135-150 | tech-house | club-kit square-lead synth-bass | Filipino street techno with whistling hook.
OPM ballad = filipino ballad | 60-80 | sixteen-beat-ballad | studio-kit piano strings acoustic-guitar bass | Big emotional ballad with key change.
Mongolian = throat singing, hunnu rock | 70-130 | gallop | world-kit cello dark-pad distorted-guitar | Galloping rhythm, horsehead fiddle (cello), deep drones, pentatonic.
Central Asian = kazakh, uzbek | 80-130 | six-eight | strumstick world-kit violin | Strummed two-string lutes at a gallop.
Meditation raga = yoga, kirtan, mantra | 50-90 | dadra | zither flute handpan air-pad world-kit | Long drone, soft repeated phrase.
Oriental chillout = buddha bar | 85-110 | trip-hop | world-kit lofi-kit zither flute violin dark-pad sub-bass | Eastern melodies over slow lounge beats.
Ghazal = | 60-90 | keherwa | accordion strumstick violin world-kit voice | Urdu love poetry in semi-classical melody, harmonium (accordion) answers each line.
Bhajan = kirtan song, aarti | 70-130 | keherwa | accordion flute world-kit bells choir voice | Hindu devotional: simple raga tune, leader and answering group, slowly faster.
Lavani = | 100-150 | keherwa | world-kit accordion violin voice | Marathi dance song with fast dholki and flirting phrases.
Baul = bengali folk | 80-130 | dadra | strumstick flute world-kit voice | Wandering Bengali mystics: one-stringed drone, dotara, free soaring melody.
Mugham = azerbaijani | 50-120 | none | strumstick violin world-kit voice | Improvised modal suite, free sections between rhythmic dances.
`),
];
