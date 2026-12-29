use super::arrangement::VERSION;
use super::*;
use std::sync::Arc;

const RATE: f64 = 48000.0;

/// A sample whose value at each frame is that frame's number.
fn ramp(frames: usize, rate: f64) -> Arc<Sample> {
    Arc::new(Sample { rate, channels: vec![(0..frames).map(|i| i as f32).collect()] })
}

/// 120 bpm in 4/4, so one beat is 24000 frames.
fn song(tracks: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![VERSION, 120.0, 1.0, 4.0, 1.0, 0.0, tracks.len() as f64];
    v.extend(tracks.iter().flatten());
    v
}

fn audio(gain: f64, pan: f64, audible: f64, regions: &[[f64; 9]]) -> Vec<f64> {
    let mut v = vec![7.0, 0.0, gain, pan, audible, 0.0, regions.len() as f64];
    v.extend(regions.iter().flatten());
    v
}

fn midi(region: [f64; 5], notes: &[[f64; 4]]) -> Vec<f64> {
    play(0, region, notes)
}

fn play(instrument: u32, region: [f64; 5], notes: &[[f64; 4]]) -> Vec<f64> {
    let mut v = vec![9.0, 1.0, 1.0, 0.0, 1.0, instrument as f64, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    v.extend(region);
    v.push(notes.len() as f64);
    v.extend(notes.iter().flatten());
    v
}

fn decode(data: &[f64], sample: &Arc<Sample>) -> Arrangement {
    Arrangement::decode(data, RATE, |_| Some(sample.clone()), |_, _| false).unwrap()
}

fn run(data: &[f64], sample: &Arc<Sample>, start: f64, frames: usize) -> (Vec<f32>, Vec<f32>) {
    render(decode(data, sample), RATE, start, frames)
}

fn peak(s: &[f32]) -> f32 {
    s.iter().fold(0.0, |a, b| a.max(b.abs()))
}

#[test]
fn region_plays_bit_exact_at_its_position() {
    let s = ramp(48000, RATE);
    // Starts at beat 1, plays 0.1 s from 0.5 s into the file.
    let data = song(&[audio(1.0, 0.0, 1.0, &[[0.0, 1.0, 0.1, 0.5, 0.1, 0.0, 1.0, 0.0, 0.0]])]);
    let (l, r) = run(&data, &s, 0.0, 40000);
    assert_eq!(l[23999], 0.0);
    assert_eq!(l[24000], 24000.0);
    assert_eq!(l[24000 + 4799], 24000.0 + 4799.0);
    assert_eq!(l[24000 + 4800], 0.0);
    assert_eq!(l, r);
}

#[test]
fn looped_region_repeats_its_clip_from_the_phase() {
    let s = ramp(48000, RATE);
    // Clip is frames 100..200, starting 25 frames in, lasting 300 frames.
    let f = 1.0 / RATE;
    let data = song(&[audio(1.0, 0.0, 1.0,
        &[[0.0, 0.0, 300.0 * f, 100.0 * f, 100.0 * f, 25.0 * f, 1.0, 0.0, 0.0]])]);
    let (l, _) = run(&data, &s, 0.0, 400);
    for i in 0..300 {
        assert_eq!(l[i], 100.0 + ((25 + i) % 100) as f32, "frame {i}");
    }
    assert_eq!(l[300], 0.0);
}

#[test]
fn other_sample_rates_play_at_the_right_speed() {
    let s = ramp(24000, 24000.0);
    let data = song(&[audio(1.0, 0.0, 1.0, &[[0.0, 0.0, 0.5, 0.0, 0.5, 0.0, 1.0, 0.0, 0.0]])]);
    let (l, _) = run(&data, &s, 0.0, 10000);
    assert!((l[5001] - 2500.5).abs() < 0.01, "{}", l[5001]);
}

#[test]
fn gain_pan_mute_and_fades() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![vec![1.0; 48000]] });
    let region = [0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0];
    let (l, r) = run(&song(&[audio(0.5, 1.0, 1.0, &[region])]), &s, 0.0, 100);
    assert_eq!((l[50], r[50]), (0.0, 0.5));
    let (l, _) = run(&song(&[audio(1.0, 0.0, 0.0, &[region])]), &s, 0.0, 100);
    assert_eq!(peak(&l), 0.0);
    let faded = [0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.5, 0.25];
    let (l, _) = run(&song(&[audio(1.0, 0.0, 1.0, &[faded])]), &s, 0.0, 48000);
    assert_eq!(l[0], 0.0);
    assert!((l[12000] - 0.5).abs() < 1e-3);
    assert_eq!(l[30000], 1.0);
    assert!((l[42000] - 0.5).abs() < 1e-3);
}

#[test]
fn midi_loops_and_drops_notes_outside_the_clip() {
    let s = ramp(1, RATE);
    // One-beat clip from beat 1, looped for 2.5 beats from phase 0.5.
    let data = song(&[midi([4.0, 2.5, 1.0, 1.0, 0.5],
        &[[60.0, 1.5, 4.0, 1.0], [62.0, 0.0, 1.0, 1.0], [64.0, 2.0, 1.0, 1.0]])]);
    let a = decode(&data, &s);
    let got: Vec<_> = a.tracks[0].notes.iter().map(|n| (n.pitch, n.start, n.length)).collect();
    assert_eq!(got, vec![(60, 96000, 12000), (60, 120000, 12000), (60, 144000, 12000)]);
}

#[test]
fn synth_sounds_at_pitch_then_goes_quiet() {
    let s = ramp(1, RATE);
    let data = song(&[midi([0.0, 4.0, 0.0, 4.0, 0.0], &[[69.0, 0.0, 1.0, 1.0]])]);
    let (l, _) = run(&data, &s, 0.0, 96000);
    assert!(peak(&l[..24000]) > 0.05 && peak(&l) < 1.0);
    assert!(peak(&l[72000..]) < 1e-3);
    // Correlate against sine waves: A4 must beat its neighbours.
    let power = |hz: f64| {
        let (mut re, mut im) = (0.0, 0.0);
        for (i, x) in l[4000..20000].iter().enumerate() {
            let w = i as f64 * hz / RATE * std::f64::consts::TAU;
            re += *x as f64 * w.cos();
            im += *x as f64 * w.sin();
        }
        re.hypot(im)
    };
    assert!(power(440.0) > 10.0 * power(415.3) && power(440.0) > 10.0 * power(466.2));
}

#[test]
fn block_size_does_not_change_the_result() {
    let s = ramp(48000, RATE);
    let data = song(&[
        audio(0.7, 0.2, 1.0, &[[0.0, 0.3, 0.4, 0.0, 0.17, 0.0, 1.0, 0.0, 0.0]]),
        midi([0.0, 4.0, 0.0, 1.0, 0.0], &[[60.0, 0.25, 0.5, 0.8]]),
    ]);
    let whole = run(&data, &s, 0.0, 48000).0;
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(&data, &s));
    e.play(0.0, 0.0);
    let mut parts = vec![0.0; 48000];
    let mut r = vec![0.0; 48000];
    for (a, b) in parts.chunks_mut(128).zip(r.chunks_mut(128)) {
        e.process(a, b);
    }
    let worst = whole.iter().zip(&parts).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
    assert!(worst < 1e-4, "{worst}");
}

/// The synthesizers that play notes, and then those that only make noise.
const SYNTHS: [u32; 30] = [
    0, 7, 8, 9, 10, 11, 12, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82,
];
const NOISES: [u32; 4] = [83, 84, 85, 86];

/// Turns a track from `play` into one that plays recordings.
fn sampled(mut track: Vec<f64>, release: f64, zones: &[[f64; 9]]) -> Vec<f64> {
    let mut bank = vec![zones.len() as f64, 1.0, release];
    bank.extend(zones.iter().flatten());
    track.splice(11..12, bank);
    track
}

/// The pitch of a steady tone near `hz`, in cents away from it.
fn cents_off(sound: &[f32], hz: f64) -> f64 {
    let power = |hz: f64| {
        let (mut re, mut im) = (0.0, 0.0);
        for (i, x) in sound.iter().enumerate() {
            let window = 0.5 - 0.5 * (i as f64 / sound.len() as f64 * std::f64::consts::TAU).cos();
            let w = i as f64 * hz / RATE * std::f64::consts::TAU;
            re += *x as f64 * window * w.cos();
            im += *x as f64 * window * w.sin();
        }
        re.hypot(im)
    };
    (-60..=60)
        .map(|c| c as f64)
        .max_by(|a, b| power(hz * 2f64.powf(a / 1200.0)).total_cmp(&power(hz * 2f64.powf(b / 1200.0))))
        .unwrap()
}

#[test]
fn every_instrument_is_in_tune_and_ends() {
    let s = ramp(1, RATE);
    for id in SYNTHS {
        for (pitch, hz) in [(45.0, 110.0), (69.0, 440.0), (81.0, 880.0)] {
            let data = song(&[play(id, [0.0, 2.0, 0.0, 2.0, 0.0], &[[pitch, 0.0, 2.0, 0.9]])]);
            let (l, r) = run(&data, &s, 0.0, 48000 * 13);
            let p = peak(&l).max(peak(&r));
            assert!(p > 0.08 && p < 0.8, "instrument {id} pitch {pitch} peaks at {p}");
            assert!(l.iter().all(|x| x.is_finite()));
            assert!(peak(&l[48000 * 12..]) < 2e-3, "instrument {id} never ends");
            // Plucks and marimba are short, so measure early.
            let off = cents_off(&l[2000..26000], hz);
            // Stacks of detuned oscillators drift around the note, which is what makes them wide.
            assert!(off.abs() <= if id >= 60 { 20.0 } else { 12.0 }, "instrument {id} at {hz} Hz is {off} cents off");
        }
    }
}

#[test]
fn noises_are_heard_and_end() {
    let s = ramp(1, RATE);
    for id in NOISES {
        let data = song(&[play(id, [0.0, 12.0, 0.0, 12.0, 0.0], &[[60.0, 0.0, 8.0, 0.9]])]);
        let (l, r) = run(&data, &s, 0.0, 48000 * 13);
        let p = peak(&l).max(peak(&r));
        assert!(p > 0.02 && p < 0.8, "instrument {id} peaks at {p}");
        assert!(l.iter().all(|x| x.is_finite()));
        assert!(peak(&l[48000 * 12..]) < 2e-3, "instrument {id} never ends");
    }
}

/// One second of a 441 Hz tone recorded at another rate, then one second of silence.
fn tone() -> Arc<Sample> {
    let wave = |i: usize| if i < 44100 { (i as f32 / 100.0 * std::f32::consts::TAU).sin() } else { 0.0 };
    Arc::new(Sample { rate: 44100.0, channels: vec![(0..88200).map(wave).collect()] })
}

const A4: f64 = 69.034_6; // 441 Hz

#[test]
fn recordings_play_in_tune_and_repeat_while_held() {
    let s = tone();
    // The repeated part is a whole number of waves.
    let zone = [0.0, 127.0, A4, 1.0, 0.0, 1.0, 0.5, 11000.0 / 44100.0, 0.5];
    for (pitch, hz) in [(57.0, 220.0), (69.0, 440.0), (74.0, 587.33)] {
        let track = play(1, [0.0, 8.0, 0.0, 8.0, 0.0], &[[pitch, 1.0, 5.0, 1.0]]);
        let (l, r) = run(&song(&[sampled(track, 0.2, &[zone])]), &s, 0.0, 48000 * 4);
        assert_eq!(l, r);
        assert_eq!(peak(&l[..24000]), 0.0);
        // Far past the end of the recording.
        let late = &l[24000 + 90000..24000 + 115000];
        assert!((peak(late) - 0.5).abs() < 0.02, "{}", peak(late));
        assert!(cents_off(late, hz).abs() <= 3.0);
        // The seam must not click: a sine never moves faster than this.
        let steepest = hz / RATE * std::f64::consts::TAU * 0.5 * 1.1;
        assert!(l[24100..24000 + 119000].windows(2).all(|w| ((w[1] - w[0]).abs() as f64) < steepest));
        assert!(peak(&l[24000 + 120000 + 9600..]) < 2e-3, "it must end after its release");
    }
}

#[test]
fn recordings_are_chosen_by_key_and_velocity() {
    // Three constant levels in a row, one tenth of a second each.
    let level = |i: usize| [0.1, 0.2, 0.4][i / 4800];
    let s = Arc::new(Sample { rate: RATE, channels: vec![(0..14400).map(level).collect()] });
    let zone = |low, high, velocity, at: f64| [low, high, low, velocity, at * 0.1, 0.1, 0.0, 0.0, 1.0];
    let zones = [zone(40.0, 59.0, 0.5, 0.0), zone(40.0, 59.0, 1.0, 1.0), zone(60.0, 80.0, 1.0, 2.0)];
    let level = |pitch: f64, velocity: f64| {
        let track = play(1, [0.0, 4.0, 0.0, 4.0, 0.0], &[[pitch, 0.0, 1.0, velocity]]);
        let v = velocity as f32;
        peak(&run(&song(&[sampled(track, 0.2, &zones)]), &s, 0.0, 4000).0) / (v * (0.55 + 0.45 * v))
    };
    for (pitch, velocity, want) in [(40.0, 0.4, 0.1), (40.0, 0.5, 0.1), (59.0, 0.6, 0.2), (60.0, 0.2, 0.4)] {
        assert!((level(pitch, velocity) - want).abs() < 0.01, "{pitch} at {velocity}");
    }
    assert_eq!(level(39.0, 1.0), 0.0, "no recording covers it");
}

#[test]
fn drums_land_on_the_beat_and_ignore_note_length() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![vec![1.0; 48000]] });
    let pads: Vec<_> = (0..16).map(|p| [p as f64, p as f64, p as f64, 1.0, 0.0, 0.1, 0.0, 0.0, 0.9]).collect();
    let steps: Vec<_> = (0..16).map(|i| [[36.0, 38.0, 42.0][i % 3], i as f64 * 0.25, 0.01, 1.0]).collect();
    let track = play(100, [0.0, 8.0, 0.0, 4.0, 0.0], &steps);
    let data = song(&[sampled(track, 1.0, &pads)]);
    let (l, _) = run(&data, &s, 0.0, 96000 * 2);
    // Also in the second round of the loop.
    for step in 0..32 {
        let at = step * 6000;
        assert!(l[at] > 0.85, "step {step} is late");
        assert!(l[at + 4000] > 0.85, "a drum rings out even if its note is short");
        assert_eq!(peak(&l[at + 4900..at + 6000]), 0.0);
    }
    let note = |pitch| song(&[sampled(play(100, [0.0, 4.0, 0.0, 4.0, 0.0], &[[pitch, 0.0, 1.0, 1.0]]), 1.0, &pads)]);
    assert_eq!(peak(&run(&note(20.0), &s, 0.0, 9000).0), 0.0, "notes without a drum are silent");
}

#[test]
fn closed_hat_chokes_open_hat() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![vec![1.0; 48000]] });
    let zone = |pad: f64| [pad, pad, pad, 1.0, 0.0, 0.9, 0.0, 0.0, 1.0];
    let notes = [[46.0, 0.0, 0.1, 1.0], [42.0, 0.25, 0.1, 0.1]];
    let track = play(101, [0.0, 4.0, 0.0, 4.0, 0.0], &notes);
    let (l, _) = run(&song(&[sampled(track, 1.0, &[zone(3.0), zone(4.0)])]), &s, 0.0, 24000);
    assert!((l[5999] - 1.0).abs() < 1e-3);
    assert!((l[7000] - 0.0595).abs() < 1e-3, "only the closed hat is left: {}", l[7000]);
}

#[test]
fn notes_play_once_their_recordings_arrive() {
    let s = tone();
    let zone = [0.0, 127.0, A4, 1.0, 0.0, 1.0, 0.0, 0.0, 0.5];
    let data = song(&[sampled(play(1, [0.0, 8.0, 0.0, 8.0, 0.0], &[]), 0.2, &[zone])]);
    let mut e = Engine::new(RATE);
    e.set_arrangement(Arrangement::decode(&data, RATE, |_| None, |_, _| false).unwrap());
    let (mut l, mut r) = (vec![0.0; 2000], vec![0.0; 2000]);
    e.note_on(9, 69, 1.0);
    e.process(&mut l, &mut r);
    assert_eq!(peak(&l), 0.0);
    e.set_arrangement(decode(&data, &s));
    e.note_on(9, 69, 1.0);
    e.process(&mut l, &mut r);
    assert!(peak(&l) > 0.4);
}

#[test]
fn knobs_change_the_sound_and_notes_survive_edits() {
    let s = ramp(1, RATE);
    let base = song(&[play(11, [0.0, 8.0, 0.0, 8.0, 0.0], &[[60.0, 0.0, 8.0, 0.8]])]);
    let mut slow = base.clone();
    slow[7 + 7] = 1.0; // attack
    let quick = run(&base, &s, 0.0, 24000).0;
    assert!(peak(&run(&slow, &s, 0.0, 24000).0) < 0.6 * peak(&quick));

    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(&base, &s));
    e.play(0.0, 0.0);
    let (mut l, mut r) = (vec![0.0; 48000], vec![0.0; 48000]);
    e.process(&mut l, &mut r);
    e.set_arrangement(decode(&slow, &s));
    e.process(&mut l[..2000], &mut r[..2000]);
    assert!(peak(&l[..2000]) > 0.05, "a knob must not cut the note");
    let mut other = base.clone();
    other[7 + 5] = 1.0;
    e.set_arrangement(decode(&other, &s));
    e.process(&mut l[..2000], &mut r[..2000]);
    assert_eq!(peak(&l[..2000]), 0.0, "a new instrument starts silent");
}

#[test]
fn heavy_chords_stay_bounded_and_fast() {
    let s = ramp(1, RATE);
    let notes: Vec<_> = (0..64).map(|i| [30.0 + i as f64, i as f64 / 32.0, 4.0, 1.0]).collect();
    for id in SYNTHS {
        let data = song(&[play(id, [0.0, 8.0, 0.0, 8.0, 0.0], &notes)]);
        let clock = std::time::Instant::now();
        let (l, _) = run(&data, &s, 0.0, 96000);
        println!("instrument {id}: {:.1}% of real time", clock.elapsed().as_secs_f64() / 2.0 * 100.0);
        assert!(l.iter().all(|x| x.is_finite() && x.abs() < 16.0));
    }
}

/// Prints levels, for balancing the instruments: `cargo test levels -- --ignored --nocapture`
#[test]
#[ignore]
fn levels() {
    let s = ramp(1, RATE);
    let rms = |x: &[f32]| (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt();
    for id in SYNTHS.into_iter().chain(NOISES) {
        let row: Vec<_> = [36.0, 48.0, 60.0, 72.0, 84.0].iter().map(|&p| {
            let (l, _) = run(&song(&[play(id, [0.0, 4.0, 0.0, 4.0, 0.0], &[[p, 0.0, 2.0, 0.8]])]), &s, 0.0, 48000);
            format!("{:.2}/{:.3}", peak(&l), rms(&l[..24000]))
        }).collect();
        println!("{id:>3} {}", row.join("  "));
    }
}

#[test]
fn cycle_wraps_exactly() {
    let s = ramp(48000, RATE);
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(
        &song(&[audio(1.0, 0.0, 1.0, &[[0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0]])]), &s));
    e.set_cycle(Some((0.25, 0.5)));
    e.play(0.25, 0.0);
    let (mut l, mut r) = (vec![0.0; 13000], vec![0.0; 13000]);
    e.process(&mut l, &mut r);
    for i in 0..13000 {
        assert_eq!(l[i], 6000.0 + (i % 6000) as f32, "frame {i}");
    }
}

#[test]
fn count_in_clicks_then_plays() {
    let s = ramp(48000, RATE);
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(
        &song(&[audio(1.0, 0.0, 1.0, &[[0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0]])]), &s));
    e.play(0.0, 4.0);
    assert_eq!(e.position_beats(), -4.0);
    let (mut l, mut r) = (vec![0.0; 96000 + 24000], vec![0.0; 96000 + 24000]);
    e.process(&mut l, &mut r);
    for beat in 0..4 {
        let at = beat * 24000;
        assert!(peak(&l[at..at + 500]) > 0.2, "click {beat}");
        assert!(peak(&l[at + 12000..at + 24000]) < 1e-3);
    }
    assert!((l[96000 + 5000] - 5000.0).abs() < 0.01);
}

#[test]
fn stop_fades_and_tempo_change_keeps_the_beat() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![vec![1.0; 480000]] });
    let data = song(&[audio(1.0, 0.0, 1.0, &[[0.0, 0.0, 10.0, 0.0, 10.0, 0.0, 1.0, 0.0, 0.0]])]);
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(&data, &s));
    e.play(0.0, 0.0);
    let (mut l, mut r) = (vec![0.0; 24000], vec![0.0; 24000]);
    e.process(&mut l, &mut r);
    let mut slower = data.clone();
    slower[1] = 60.0;
    e.set_arrangement(decode(&slower, &s));
    assert!((e.position_beats() - 1.0).abs() < 1e-6);
    e.stop();
    e.seek(100.0); // silent there, but the fade must still finish
    e.process(&mut l, &mut r);
    assert!((e.position_beats() - 100.0).abs() < 1e-6);
    assert_eq!(l[0], 1.0);
    assert!(l.windows(2).all(|w| (w[0] - w[1]).abs() < 0.01), "no click");
    assert_eq!(l[1000], 0.0);
}

#[test]
fn bad_data_is_refused() {
    let none = |_| None;
    assert!(matches!(Arrangement::decode(&[1.0], RATE, none, |_, _| false), Err(DecodeError::BadVersion)));
    assert!(matches!(Arrangement::decode(&[VERSION, 120.0], RATE, none, |_, _| false), Err(DecodeError::Truncated)));
    assert!(matches!(Arrangement::decode(&[VERSION, 0.0], RATE, none, |_, _| false), Err(DecodeError::BadValue)));
}

/// Gives a track from `audio` one echo of 0.1 s.
fn with_echo(mut track: Vec<f64>, on: f64) -> Vec<f64> {
    track.splice(5..6, [1.0, 3.0, 5.0, on, 5.0, 0.1, 0.0, 1.0, 0.0, 0.5]);
    track
}

#[test]
fn effects_keep_ringing_through_edits_and_stops() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![vec![1.0; 48000]] });
    let click = [0.0, 0.0, 100.0 / RATE, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0];
    let data = song(&[with_echo(audio(1.0, 0.0, 1.0, &[click]), 1.0)]);
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(&data, &s));
    e.play(0.0, 0.0);
    let (mut l, mut r) = (vec![0.0; 2000], vec![0.0; 2000]);
    e.process(&mut l, &mut r);
    assert!(e.has_effect(7, 3) && !e.has_effect(7, 4));

    // The new arrangement carries no effect of its own, so this proves it's handed over.
    let next = Arrangement::decode(&data, RATE, |_| Some(s.clone()), |t, x| e.has_effect(t, x)).unwrap();
    let old = e.set_arrangement(next);
    assert!(old.tracks[0].state.chain.slots[0].effect.is_none());
    e.stop();
    let (mut l, mut r) = (vec![0.0; 4000], vec![0.0; 4000]);
    e.process(&mut l, &mut r);
    assert!(peak(&l[2790..2910]) > 0.5, "the echo is gone");
    assert_eq!(peak(&l[1000..2790]), 0.0);
}

#[test]
fn live_input_plays_through_the_chosen_track() {
    let s = ramp(10, RATE);
    let data = song(&[with_echo(audio(0.5, 0.0, 1.0, &[]), 1.0)]);
    let mut e = Engine::new(RATE);
    e.set_arrangement(decode(&data, &s));
    let mut input = vec![0.0; 6000];
    input[..100].fill(0.8);
    let (mut l, mut r) = (vec![0.0; 6000], vec![0.0; 6000]);
    e.process_with_input(&mut l, &mut r, Some((&input, &input)));
    assert_eq!(peak(&l), 0.0, "no track is chosen yet");
    e.set_input_track(Some(7));
    e.process_with_input(&mut l, &mut r, Some((&input, &input)));
    assert!((l[50] - 0.4).abs() < 1e-3);
    assert!(peak(&l[4800..4900]) > 0.3);
}

/// Puts a master on a song made by `song`.
fn mastered(mut data: Vec<f64>, on: f64, params: [f64; 9]) -> Vec<f64> {
    data[5] = 1.0;
    data.splice(6..6, [3.0, 10.0, on, 9.0].into_iter().chain(params));
    data
}

#[test]
fn master_keeps_the_song_in_time() {
    let s = Arc::new(Sample { rate: RATE, channels: vec![(0..48000).map(|i| if i == 0 { 0.5 } else { 0.0 }).collect()] });
    let plain = song(&[audio(1.0, 0.0, 1.0, &[[0.0, 1.0, 0.1, 0.0, 0.1, 0.0, 1.0, 0.0, 0.0]])]);
    let neutral = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0];
    let (l, _) = run(&mastered(plain.clone(), 1.0, neutral), &s, 0.0, 40000);
    assert_eq!(l.len(), 40000);
    let loudest = (0..l.len()).max_by(|a, b| l[*a].abs().total_cmp(&l[*b].abs())).unwrap();
    assert!((23999..=24001).contains(&loudest), "{loudest}");
    // Switched off, it changes nothing.
    assert_eq!(run(&mastered(plain.clone(), 0.0, neutral), &s, 0.0, 40000), run(&plain, &s, 0.0, 40000));
}

#[test]
fn clicks_wait_for_the_master() {
    let neutral = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0];
    let first = |data: &[f64]| {
        let mut e = Engine::new(RATE);
        e.set_arrangement(decode(data, &ramp(10, RATE)));
        e.set_metronome(true);
        e.play(0.0, 0.0);
        let (mut l, mut r) = (vec![0.0; 30000], vec![0.0; 30000]);
        e.process(&mut l, &mut r);
        [0, 20000].map(|from| from + l[from..].iter().position(|v| *v != 0.0).unwrap())
    };
    let empty = song(&[]);
    let [a, b] = first(&empty);
    assert_eq!(first(&mastered(empty, 1.0, neutral)), [a + 240, b + 240]);
}
