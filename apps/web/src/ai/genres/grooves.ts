/**
 * Drum patterns, ready for write_beat. Each line has an id, time signature, steps per beat,
 * bars and swing, and then a letter for each drum with its steps.
 */
const DRUMS: Record<string, string> = {
  K: 'Kick', S: 'Snare', C: 'Clap', H: 'Closed hat', O: 'Open hat', R: 'Rimshot', L: 'Low tom', M: 'Mid tom', T: 'High tom',
  X: 'Crash', D: 'Ride', B: 'Tambourine', W: 'Cowbell', A: 'Shaker', V: 'Claves', G: 'Conga',
};

const LINES = `
house 4/4 4 1 0 | K X...X...X...X... | C ....x.......x... | O ..x...x...x...x. | H o..oo..oo..oo..o
deep-house 4/4 4 1 0.15 | K x...x...x...x... | C ....x.......x... | O ..x...x...x...x. | R ...o......o..o.. | A oxooxoooxoxooxoo
tech-house 4/4 4 1 0.1 | K X...X...X...X... | C ....x.......x... | H ..x...x...x...x. | A oooxoooxoooxooox | G ...x..x....x..o. | W ......o.......o.
garage-house 4/4 4 1 0.25 | K X...X...X...X... | S ....x..o....x..o | O ..x...x...x...x. | A x.xxx.xxx.xxx.xx
afro-house 4/4 4 1 0.08 | K x...x...x...x... | R x..x..x...x.x... | A xooxxooxxooxxoox | G ..o..xx...o..xx. | O ..o...o...o...o.
techno 4/4 4 1 0 | K X...X...X...X... | H ..x...x...x...x. | C ....o.......o... | R ...o..o....o..o.
minimal 4/4 4 1 0.12 | K x...x...x...x... | H ..x...x...x..ox. | R .......o..o..... | V ...o..........o.
hard-techno 4/4 4 1 0 | K X...X...X...X... | O ..x...x...x...x. | C ....x.......x... | H xoxoxoxoxoxoxoxo | D ..o...o...o...o.
acid 4/4 4 1 0.08 | K X...X...X...X... | C ....x.......x... | O ..x...x...x...x. | H xoxxxoxxxoxxxoxx
trance 4/4 4 1 0 | K X...X...X...X... | C ....x.......x... | O ..x...x...x...x. | H xoooxoooxoooxooo
psytrance 4/4 4 1 0 | K X...X...X...X... | O ..x...x...x...x. | S ....o.......o... | H xoxoxoxoxoxoxoxo
hardstyle 4/4 4 1 0 | K X...X...X...X... | C ....x.......x... | O ..x...x...x...x.
hardcore 4/4 4 1 0 | K X...X...X...X... | O ..x...x...x...x. | S ....x.......x..x
edm 4/4 4 1 0 | K X...X...X...X... | C ....X.......X... | O ..x...x...x...x. | S ....x.......x...
bounce 4/4 4 1 0 | K X...X...X...X... | C ....x.......x... | H ..x...x...x...x. | T ..x..x....x..x..
disco 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | O ..x...x...x...x. | H x.o.x.o.x.o.x.o. | B xoxoxoxoxoxoxoxo
nu-disco 4/4 4 1 0.06 | K X...X...X...X... | C ....x.......x... | O ..x...x...x...x. | H xoo.xoo.xoo.xoo. | G ......x..x....xx
synth-pop 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | H x.x.x.x.x.x.x.x. | C ....o.......o...
synthwave 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | H xoxoxoxoxoxoxoxo
electro 4/4 4 1 0 | K X.....X...x..... | S ....X.......X... | H xoxxxoxxxoxxxoxx | W ..x..x....x.x...
freestyle 4/4 4 1 0 | K X.....x...X..... | S ....X.......X... | H xoxoxoxoxoxoxoxo | W x..x..x...x.x... | T ..............xx
2-step 4/4 4 1 0.25 | K X.........x..... | S ....X.......X... | H x.xxx.x.x.xxx.x. | R ...o...o.x.....o | A ..x...x...x...x.
bassline 4/4 4 1 0.2 | K X...X...X...X... | S ....X.......X... | H ..x...x...x...x. | R ...x......x..x..
dubstep 4/4 4 2 0 | K X...............X.....x......... | S ........X...............X....... | H x..ox..ox..ox..ox..ox..ox.x.xoxo | R .....o....o...........o......o..
brostep 4/4 4 2 0 | K X.....X.............X...X....... | S ........X...............X....... | H x...x...x...x...x...x...x...x.x.
future-bass 4/4 4 1 0 | K X.....x...x..... | S ........X....... | C ........X....... | H x.x.x.x.x.xxx.x.
drum-and-bass 4/4 4 1 0 | K X.........X..... | S ....X.......X... | H x.x.x.x.x.x.x.x. | D o.o.o.o.o.o.o.o. | A oooooooooooooooo
liquid 4/4 4 2 0 | K X.........x.....X.........x..x.. | S ....X..o....X..o....X..o.o..X... | H xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo | A ..x...x...x...x...x...x...x...x.
jungle 4/4 4 2 0.05 | K x.x.......xx....x.x.......x..... | S ....X..o.o..X..o....X..o.o....X. | D x.x.x.x.x.x.x.x.x.x.x.x.x.xx..x. | O ..........................x.....
halftime-dnb 4/4 4 1 0 | K X..x......x..... | S ........X....... | H x.xox.xox.xox.xo | R .....o......o...
breaks 4/4 4 1 0.05 | K X.x.......x..... | S ....X..o....X..o | H x.x.x.x.x.x.x.x. | O ..............x.
big-beat 4/4 4 2 0.05 | K X.x....x..x.....X.x....x..x...x. | S ....X.......X.......X..x....X..x | H x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x. | X X...............................
trap 4/4 4 2 0 | K X.....x.......x.X.........x..x.. | S ........X...............X....... | C ........x...............x....... | H x.x.x.x.x.xxx.x.x.x.x.x.xxx.xxxx | O ..............x.................
trap-soul 4/4 4 2 0.05 | K X.........x.....X..x......x..... | S ........x...............x....... | H x...x...x.x.x...x...x...x.xxx... | R ...o..o......o.....o..o......o..
drill 4/4 4 2 0 | K X.....x...x.....X..x......x..... | S ........X...................X... | H x..x..x.x..x..x.x..x..x.x..xx.x. | R ...........o..............o.....
rage 4/4 4 2 0 | K X..x..X...x.....X..x..X...x..x.. | S ........X...............X....... | H x.x.x.x.x.x.x.x.x.x.x.x.x.xxx.x. | O ....x.......x.......x.......x...
plugg 4/4 4 2 0.08 | K X......x..x.....X..x...x..x..... | S ........x...............x....... | H x.x.x.x.x.x.x.xxx.x.x.x.x.xxx.x. | R ......x.......x.......x.......x.
phonk 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | H x.x.x.x.x.x.x.x. | W X..x..x.x..x..x.
memphis 4/4 4 2 0.08 | K X.....x...x.....X..x......x.x... | S ....X.......X.......X.......X... | H xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx | W ..x...x...x...x...x...x...x...x.
crunk 4/4 4 1 0 | K X.....X...X..... | S ....X.......X... | C ....X.......X... | H x.x.x.x.x.x.x.xx
bounce-rap 4/4 4 2 0 | K X..x..X.....x...X..x..X...x..... | C ....x..x....x.x.....x..x....x.x. | H xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo | W x...x...x...x...x...x...x...x...
boom-bap 4/4 4 2 0.2 | K X......x..x.....X..x...x..x..... | S ....X.......X.......X.......X..o | H x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x. | O ..............................x.
lo-fi 4/4 4 2 0.25 | K x......x..x.....x.......x.x..... | S ....x.......x.......x.......x... | H x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.oo | R .......o...............o........
west-coast 4/4 4 1 0.12 | K X.....x.x.x..... | S ....X.......X... | C ....X.......X... | H x.x.x.x.x.x.x.x. | B ..x...x...x...x.
hyphy 4/4 4 1 0 | K X.....x...x..x.. | C ....X.......X... | H ..x...x...x...x. | W x...x...x...x...
trip-hop 4/4 4 2 0.15 | K X......x........X......x..x..... | S ....X.......X.......X..o....X... | H x.o.x.o.x.o.x.o.x.o.x.o.x.oox.o.
jersey-club 4/4 4 1 0 | K X...X...X..X..X. | C ....x.......x... | H ..x...x...x...x. | R ...o..o....o..o.
baltimore-club 4/4 4 1 0 | K X...X...X..X..X. | S ....X..o.o..X..o | H x.x.x.x.x.x.x.x.
footwork 4/4 4 1 0 | K X..X..X.X..X..X. | C ............X... | H ..x...x...x...x. | R .o..o.o..o.o.o.o | T ......x.......xx
baile-funk 4/4 4 1 0 | K X.......X..x.... | C ...x..x.....x... | T ......x...x...x. | G x..x..x...x.x...
moombahton 4/4 4 1 0 | K X...X...X...X... | S ...x..x....x..x. | H ..x...x...x...x. | T ..............xx
reggaeton 4/4 4 1 0 | K X...X...X...X... | S ...x..x....x..x. | H x.x.x.x.x.x.x.x.
reggaeton-old 4/4 4 2 0 | K X...X...X...X...X...X...X...X... | S ...x..x....x..x....x..x....x.xxx | R ...x..x....x..x....x..x....x..x. | T ..............................xx
dembow 4/4 4 1 0 | K X...X...X...X... | S ...X..X....X..X. | H xoxoxoxoxoxoxoxo | R ...x..x....x..x.
dancehall 4/4 4 1 0 | K X..x....X..x.... | S ......X.......X. | H x.x.x.x.x.x.x.x. | R ......o....o..o.
one-drop 4/4 4 1 0.15 | K ........X....... | R ........X....... | H o.x.o.x.o.x.o.x. | O ..............o.
steppers 4/4 4 1 0.1 | K X...X...X...X... | R ........X....... | H o.x.o.x.o.x.o.x. | S ..............o.
rockers 4/4 4 1 0.1 | K X.......X....... | R ....x.......x..o | H o.x.o.x.o.x.o.x.
ska 4/4 4 1 0 | K ....X.......X... | S ....X.......X... | H ..x...x...x...x.
ska-punk 4/4 4 1 0 | K X...X...X...X... | S ..X...X...X...X. | H ..x...x...x...x.
soca 4/4 4 1 0 | K X...X...X...X... | S ...x..x....x..x. | W x.x.x.x.x.x.x.x. | A xoxxxoxxxoxxxoxx
calypso 4/4 4 1 0 | K X.......X....... | S ...x..x....x..x. | A x.xxx.xxx.xxx.xx | W ..x...x...x...x.
zouk 4/4 4 1 0 | K X...X...X...X... | R x..x..x...x..x.. | A x.xxx.xxx.xxx.xx | S ......x.......x.
kompa 4/4 4 1 0 | K X.......X....... | W x..x..x.x..x..x. | H x.xxx.xxx.xxx.xx | G ......x.......xx
afrobeat 4/4 4 2 0.05 | K x.....x...x...x.x.....x...x..... | S ....o..x....x..o....o..x..o.x... | H x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x. | A xoxxxoxxxoxxxoxxxoxxxoxxxoxxxoxx | V x.....x...x...x...x...x.........
afrobeats 4/4 4 1 0.08 | K X.......X..x.... | R x..x..x...x.x... | S ......o.....x... | A xooxxooxxooxxoox | H ..x...x...x...x.
amapiano 4/4 4 2 0.12 | K x...x...x...x...x...x...x...x... | R ...o..x....o..x....o..x....o.xx. | A xoxxxoxxxoxxxoxxxoxxxoxxxoxxxoxx | C ........................o....... | G ......x....x..........x....x.x..
gqom 4/4 4 1 0 | K X..X..X...X..X.. | C ..........x...x. | T ....x.......x..x | A x.x.x.x.x.x.x.x.
kuduro 4/4 4 1 0 | K X..X..X.X..X..X. | S ....x..x....x.x. | H xxxxxxxxxxxxxxxx
highlife 4/4 4 1 0 | K X...X...X...X... | R x..x..x...x.x... | H ..x...x...x...x. | G ..x..xx...x..xx.
soukous 4/4 4 1 0 | K X...X...X...X... | S x..x..x...x.x... | H xoxxxoxxxoxxxoxx
bell-12-8 12/8 2 1 0 | W x.x.xx.x.x.x | K x.....x..... | A xoxxoxxoxxox | G ..xx....xx.. | S ......x...o.
rock 4/4 4 1 0 | K X.......X.x..... | S ....X.......X... | H x.x.x.x.x.x.x.x.
rock-ride 4/4 4 1 0 | K X.x.......X...x. | S ....X.......X... | D X.x.X.x.X.x.X.x. | X X...............
rock-halftime 4/4 4 1 0 | K X.........x..... | S ........X....... | H x...x...x...x...
hard-rock 4/4 4 1 0 | K X..x....X.x..... | S ....X.......X... | O x...x...x...x...
rock-and-roll 4/4 3 1 0 | K X.....X.x... | S ...X.....X.. | D X.xX.xX.xX.x
motorik 4/4 4 1 0 | K X.x...x.x.x...x. | S ....X.......X... | H x.x.x.x.x.x.x.x.
new-wave 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | H xoxoxoxoxoxoxoxo | O ..............x.
post-punk 4/4 4 1 0 | K X.......X.x..... | S ....X.......X... | H xoxoxoxoxoxoxoxo | L ......x.......x.
indie-dance 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | O ..X...X...X...X. | H x.o.x.o.x.o.x.o.
surf 4/4 4 1 0 | K X.......X....... | S ....X.X.....X... | D x.x.x.x.x.x.x.x. | L ............x.x.
bo-diddley 4/4 4 1 0 | K X..x..x...x.x... | L X..x..x...x.x... | A xxxxxxxxxxxxxxxx | S ....o.......o...
punk 4/4 4 1 0 | K X...X.X.X...X.X. | S ..X...X...X...X. | O x...x...x...x...
pop-punk 4/4 4 1 0 | K X..x..x.X..x..x. | S ....X.......X... | O x...x...x...x...
d-beat 4/4 4 1 0 | K X.....X...X..... | S ....X.......X... | O x...x...x...x...
metal 4/4 4 1 0 | K XxxxxxxxXxxxxxxx | S ....X.......X... | D X...X...X...X...
gallop 4/4 4 1 0 | K X.xxX.xxX.xxX.xx | S ....X.......X... | D X...X...X...X...
thrash 4/4 4 1 0 | K X...X...X...X... | S ..X...X...X...X. | H x.x.x.x.x.x.x.x.
blast-beat 4/4 4 1 0 | K X.X.X.X.X.X.X.X. | S .X.X.X.X.X.X.X.X | D X.X.X.X.X.X.X.X.
breakdown 4/4 4 2 0 | K X..X..X.....X.X.X..X..X.....XX.. | S ........X...............X....... | X X...X...X...X...X...X...X...X...
doom 4/4 4 2 0 | K X.........x.....X.....x...x..... | S ........X...............X....... | D X...x...X...x...X...x...X...x...
odd-seven 7/8 4 1 0 | K X...X.....X... | S ....X.......X. | H x.x.x.x.x.x.x.
five-four 5/4 4 1 0 | K X.....x...X......... | S ....X.......X...X... | D x.x.x.x.x.x.x.x.x.x.
blues-shuffle 4/4 3 1 0 | K X.....X..... | S ...X.....X.. | H x.xx.xx.xx.x
slow-blues 12/8 2 1 0 | K X.....X....x | S ...X.....X.. | D X.xx.xX.xx.x
swing 4/4 3 1 0 | D X..X.xX..X.x | H ...x.....x.. | K o..o..o..o.. | R ...........o
jazz-waltz 3/4 3 1 0 | D X..X.xX.x | H ...x..... | K o........ | S .....o...
brush-ballad 4/4 3 1 0 | S x.oo.ox.oo.o | H ...x.....x.. | K o.....o.....
bossa-nova 4/4 4 1 0 | R x..x..x...x..x.. | K x..xx..xx..xx..x | H xoxoxoxoxoxoxoxo
samba 4/4 4 1 0 | K x..Xx..Xx..Xx..X | L ....X.......X... | A XoxXXoxXXoxXXoxX | B x.xx.x.xx.x.xx.x | S o.xo.xo.xo.xo.xx
partido-alto 4/4 4 1 0 | R .x..x..x.x.x..x. | K x..xx..xx..xx..x | H xoxoxoxoxoxoxoxo
funk 4/4 4 2 0.06 | K X.x....x..x..x..X.x....x..x..... | S ....X..o.o..X..o....X..o.o..X.oo | H xoxoxoxoxoxoxoxoxoxoxoxoxoxoxo.. | O ..............................x.
soul 4/4 4 1 0.05 | K X..x....x.x..... | S ....X.......X... | H x.x.x.x.x.x.x.x. | B ....x.......x...
motown 4/4 4 1 0 | K X.....x.X.....x. | S X...X...X...X... | B x.x.x.x.x.x.x.x. | H x.x.x.x.x.x.x.x.
neo-soul 4/4 4 2 0.3 | K X......x..x.....X..x......x..... | S ....x..o....x.......x..o....x..o | H x.xox.xox.xox.xox.xox.xox.xox.o. | R ..............................o.
r-and-b 4/4 4 1 0.12 | K X..x..x...x..... | S ....X.......X... | H x.x.x.xxx.x.x.x. | C ....x.......x...
new-jack-swing 4/4 4 1 0.33 | K X..x..x...xx.... | S ....X..o....X.o. | H xoxxxoxxxoxxxoxx | C ....X.......X...
gospel-shout 4/4 4 1 0 | K X.X.X.X.X.X.X.X. | C ....X.......X... | S ..X...X...X...X. | B xxxxxxxxxxxxxxxx
six-eight 6/8 4 1 0 | K X.........x. | S ......X..... | H x.x.x.x.x.x.
train-beat 4/4 4 1 0 | K X...X...X...X... | S ooXoooXoooXoooXo | H ....x.......x...
country 4/4 4 1 0 | K X.......X.x..... | S ....X.......X... | H x.x.x.x.x.x.x.x. | B ....o.......o...
two-step 4/4 4 1 0 | K X.......X....... | R ....X.......X... | H ..x...x...x...x.
waltz 3/4 4 1 0 | K X........... | S ....x...x... | H x...x...x...
waltz-viennese 3/4 2 1 0 | K X..... | S ..o.o.
second-line 4/4 4 2 0.2 | K X.....X.....X...X.....X...X..... | S x.xx.xx.x.xxX.xxx.xx.xx.x.xxX.x. | W x..x..x...x.x...x..x..x...x.x...
march 4/4 4 1 0 | K X...X...X...X... | S X..oX..oX..oX.oo | X X.......x.......
polka 2/4 4 1 0 | K X...X... | S ..x...x. | H ..x...x.
folk-stomp 4/4 4 1 0 | K X...X...X...X... | C ....X.......X... | B ..x...x...x...x.
reel 4/4 4 1 0 | K X...x...X...x... | R x.xxx.xxx.xxx.xx | B ..x...x...x...x.
jig 6/8 4 1 0 | K X.....x..... | R x.x.xxx.x.xx | B ....x.....x.
salsa 4/4 2 2 0 | V x..x..x...x.x... | W x.xxx.xxx.xxx.xx | G ..x...xx..x...xx | K ...x.......x....
mambo 4/4 2 2 0 | V ..x.x...x..x..x. | W x.x.xx.xx.xx.xx. | G ..x...xx..x...xx | R x.xx.xx.x.xx.xx.
cha-cha 4/4 4 1 0 | W x...x...x...x... | G ........x...x.x. | O x...x.x.x...x.x. | S ............o...
rumba 4/4 4 1 0 | V x..x...x..x.x... | G ..x..x....x..x.. | A x..x..x.x..x..x.
bolero 4/4 4 1 0 | A x.x.x.x.x.x.x.x. | L ............x.x. | H x.xxx.x.x.x.x.x. | K x.......x.......
cumbia 4/4 4 1 0 | A x.xxx.xxx.xxx.xx | K X...x...X...x... | G ..x...x...x...xx | O x...x...x...x...
merengue 4/4 4 1 0 | K X...X...X...X... | A x.xxx.xxx.xxx.xx | G x..x..x...xxxxxx | R ......x.......x.
bachata 4/4 4 1 0 | G x.x.x.x.x.x.X.x. | K X.......x...x... | A x.xxx.xxx.xxx.xx | L ............x...
norteno 2/4 4 1 0 | K X...x... | S ..x...x. | H ..x...x.
banda 4/4 4 1 0 | K X...X...X...X... | S ..x.xxx...x.xxx. | X x.......x.......
habanera 4/4 4 1 0 | K X..xx.x.X..xx.x. | B ..o...o...o...o.
buleria 12/8 2 1 0 | C X..X..X.X.X. | K x..x..x..... | T ....x...x.xx
tangos-flamenco 4/4 4 1 0 | C ....X...X...X... | K X.......x..x.... | T ..x...x...x..xx.
maqsum 4/4 4 1 0 | K X.......X....... | S ..X...X.....X... | R x.oxx.oxx.oxx.ox | B ....o.......o...
saidi 4/4 4 1 0 | K X.....X.X....... | S ..X.........X... | B x.xxx.xxx.xxx.xx
malfuf 2/4 4 1 0 | K X....... | S ...x..x. | B xoxxxoxx
balkan-seven 7/8 4 1 0 | K X.....X...X... | S ....x...x...x. | B x.x.x.x.x.x.x.
balkan-brass 4/4 4 1 0 | K X.....X...X..... | S ..x.x..xx..xx.x. | X X...............
bhangra 4/4 4 1 0.25 | K X.....x...X..... | S ..x.x..x..x.x..x | B x...x...x...x... | C ....X.......X...
keherwa 4/4 4 1 0 | K X.....x.....x... | G ..x.x...x.x...x. | B x...x...x...x... | S ....o...x....o..
dadra 6/8 4 1 0 | K X.....x..... | G ..x.x...x.x. | B x.....x.....
sixteen-beat-ballad 4/4 4 1 0 | K X.......x.x..... | S ....X.......X... | H xoxoxoxoxoxoxoxo
pop 4/4 4 1 0 | K X.......X.x..... | S ....X.......X... | C ....x.......x... | H x.x.x.x.x.x.x.x.
dance-pop 4/4 4 1 0 | K X...X...X...X... | C ....X.......X... | O ..x...x...x...x. | A xoxoxoxoxoxoxoxo
hyperpop 4/4 4 2 0 | K X.....X...X..X..X..X..X...X..... | S ....X.......X.......X.......X.XX | H x.x.x.x.x.xxx.x.x.x.x.x.xxxxxxxx
chiptune 4/4 4 1 0 | K X.....x.X....... | S ....X.......X.x. | H x.xxx.xxx.xxx.xx
taiko 4/4 4 1 0 | K X..x..x.X..x..x. | L ..xx..xx..xx.xxx | M .x..x....x..x... | X X...............
trailer 4/4 4 2 0 | K X.......X.......X.......X..X..X. | L ....x.xx....x.xx....x.xx..x.xxxx | S ............................xxxx | X X...............................
industrial 4/4 4 1 0 | K X..xX...X..xX... | S ....X.......X..x | H x.xxx.xxx.xxx.xx | L ..x.....x.x.....
disco-polo 4/4 4 1 0 | K X...X...X...X... | S ....X.......X... | O ..X...X...X...X. | C ....x.......x...
`;

export interface Groove {
  id: string;
  /** Such as 4/4. */
  meter: string;
  stepsPerBeat: number;
  bars: number;
  swing: number;
  rows: { drum: string; steps: string }[];
}

export const GROOVES = new Map(LINES.trim().split('\n').map((line): [string, Groove] => {
  const [head, ...rows] = line.split('|').map((x) => x.trim());
  const [id, meter, steps, bars, swing] = head.split(' ');
  return [id, {
    id, meter, stepsPerBeat: Number(steps), bars: Number(bars), swing: Number(swing),
    rows: rows.map((r) => ({ drum: DRUMS[r[0]], steps: r.slice(2) })),
  }];
}));
