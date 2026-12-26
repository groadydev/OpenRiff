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
    let mut v = vec![VERSION, 120.0, 1.0, 4.0, 1.0, tracks.len() as f64];
    v.extend(tracks.iter().flatten());
    v
}

fn audio(gain: f64, pan: f64, audible: f64, regions: &[[f64; 9]]) -> Vec<f64> {
    let mut v = vec![7.0, 0.0, gain, pan, audible, regions.len() as f64];
    v.extend(regions.iter().flatten());
    v
}

fn midi(region: [f64; 5], notes: &[[f64; 4]]) -> Vec<f64> {
    play(0, region, notes)
}

fn play(instrument: u32, region: [f64; 5], notes: &[[f64; 4]]) -> Vec<f64> {
    let mut v = vec![9.0, 1.0, 1.0, 0.0, 1.0, instrument as f64, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    v.extend(region);
    v.push(notes.len() as f64);
    v.extend(notes.iter().flatten());
    v
}

fn decode(data: &[f64], sample: &Arc<Sample>) -> Arrangement {
    Arrangement::decode(data, RATE, |_| Some(sample.clone())).unwrap()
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

const MELODIC: std::ops::RangeInclusive<u32> = 0..=17;
const KITS: std::ops::RangeInclusive<u32> = 100..=103;
const PAD_NOTES: [u8; 16] = [36, 38, 39, 42, 46, 37, 41, 45, 50, 49, 51, 54, 56, 70, 75, 63];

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
    for id in MELODIC {
        for (pitch, hz) in [(45.0, 110.0), (69.0, 440.0), (81.0, 880.0)] {
            let data = song(&[play(id, [0.0, 2.0, 0.0, 2.0, 0.0], &[[pitch, 0.0, 2.0, 0.9]])]);
            let (l, r) = run(&data, &s, 0.0, 48000 * 13);
            let p = peak(&l).max(peak(&r));
            assert!(p > 0.08 && p < 0.8, "instrument {id} pitch {pitch} peaks at {p}");
            assert!(l.iter().all(|x| x.is_finite()));
            assert!(peak(&l[48000 * 12..]) < 2e-3, "instrument {id} never ends");
            // Plucks and marimba are short, so measure early.
            let off = cents_off(&l[2000..26000], hz);
            assert!(off.abs() <= 12.0, "instrument {id} at {hz} Hz is {off} cents off");
        }
    }
}

#[test]
fn every_drum_sounds_and_ends() {
    let s = ramp(1, RATE);
    for id in KITS {
        for pitch in PAD_NOTES {
            let data = song(&[play(id, [0.0, 4.0, 0.0, 4.0, 0.0], &[[pitch as f64, 0.0, 0.1, 1.0]])]);
            let (l, r) = run(&data, &s, 0.0, 48000 * 12);
            let p = peak(&l).max(peak(&r));
            assert!(p > 0.08 && p < 1.2, "kit {id} note {pitch} peaks at {p}");
            assert!(peak(&l[48000 * 11..]) < 1e-3, "kit {id} note {pitch} never ends");
        }
        let data = song(&[play(id, [0.0, 4.0, 0.0, 4.0, 0.0], &[[20.0, 0.0, 1.0, 1.0]])]);
        assert_eq!(peak(&run(&data, &s, 0.0, 9000).0), 0.0, "notes without a drum are silent");
    }
}

#[test]
fn closed_hat_chokes_open_hat() {
    let s = ramp(1, RATE);
    let open = [46.0, 0.0, 0.1, 1.0];
    let region = [0.0, 4.0, 0.0, 4.0, 0.0];
    let (alone, _) = run(&song(&[play(101, region, &[open])]), &s, 0.0, 24000);
    let (choked, _) = run(&song(&[play(101, region, &[open, [42.0, 0.25, 0.1, 0.1]])]), &s, 0.0, 24000);
    assert!(peak(&choked[9000..12000]) < 0.3 * peak(&alone[9000..12000]));
}

#[test]
fn knobs_change_the_sound_and_notes_survive_edits() {
    let s = ramp(1, RATE);
    let base = song(&[play(11, [0.0, 8.0, 0.0, 8.0, 0.0], &[[60.0, 0.0, 8.0, 0.8]])]);
    let mut slow = base.clone();
    slow[6 + 7] = 1.0; // attack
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
    other[6 + 5] = 1.0;
    e.set_arrangement(decode(&other, &s));
    e.process(&mut l[..2000], &mut r[..2000]);
    assert_eq!(peak(&l[..2000]), 0.0, "a new instrument starts silent");
}

#[test]
fn heavy_chords_stay_bounded_and_fast() {
    let s = ramp(1, RATE);
    let notes: Vec<_> = (0..64).map(|i| [30.0 + i as f64, i as f64 / 32.0, 4.0, 1.0]).collect();
    for id in MELODIC {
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
    for id in MELODIC {
        let row: Vec<_> = [36.0, 48.0, 60.0, 72.0, 84.0].iter().map(|&p| {
            let (l, _) = run(&song(&[play(id, [0.0, 4.0, 0.0, 4.0, 0.0], &[[p, 0.0, 2.0, 0.8]])]), &s, 0.0, 48000);
            format!("{:.2}/{:.3}", peak(&l), rms(&l[..24000]))
        }).collect();
        println!("{id:>3} {}", row.join("  "));
    }
    for id in KITS {
        let row: Vec<_> = PAD_NOTES.iter().map(|&p| {
            let (l, _) = run(&song(&[play(id, [0.0, 4.0, 0.0, 4.0, 0.0], &[[p as f64, 0.0, 1.0, 1.0]])]), &s, 0.0, 48000);
            format!("{:.2}", peak(&l))
        }).collect();
        println!("{id} {}", row.join(" "));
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
    assert!(matches!(Arrangement::decode(&[1.0], RATE, none), Err(DecodeError::BadVersion)));
    assert!(matches!(Arrangement::decode(&[VERSION, 120.0], RATE, none), Err(DecodeError::Truncated)));
    assert!(matches!(Arrangement::decode(&[VERSION, 0.0], RATE, none), Err(DecodeError::BadValue)));
}
