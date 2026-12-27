use super::*;
use std::f32::consts::TAU;

const RATE: f32 = 48_000.0;

/// Sensible settings for every effect, in the order of its number.
const TYPICAL: [&[f32]; 10] = [
    &[80.0, 3.0, -2.0, 1000.0, 3.0],
    &[-20.0, 4.0, 10.0, 120.0, 4.0],
    &[-45.0, 120.0, -80.0],
    &[2.0, 0.5, 0.5, 15.0, 0.25],
    &[0.35, 0.35, 0.6, 0.0, 0.3],
    &[0.8, 0.5, 0.5],
    &[18.0, 0.0, 0.6, 0.0, 1.0],
    &[0.4, 0.0, 0.0, 0.0, 0.0, 0.0],
    &[6000.0, 0.5, 8.0],
    &[0.0, 1.0, -1.0, 1.0, 0.5, 0.3, 1.15, 6.0, -1.0],
];
const HIGHEST: [&[f32]; 10] = [
    &[1000.0, 24.0, 24.0, 12_000.0, 24.0],
    &[-60.0, 30.0, 0.05, 5.0, 24.0],
    &[0.0, 2000.0, 0.0],
    &[20.0, 1.0, 1.0, 240.0, 1.0],
    &[4.0, 0.95, 1.0, 1.0, 1.0],
    &[12.0, 1.0, 1.0],
    &[60.0, 2.0, 1.0, 24.0, 1.0],
    &[1.0, 24.0, 24.0, 24.0, 2.0, 24.0],
    &[12_000.0, 1.0, 24.0],
    &[60.0, 12.0, 12.0, 12.0, 1.0, 1.0, 2.0, 36.0, 0.0],
];

fn params(values: &[f32]) -> Params {
    let mut p = [0.0; MAX_PARAMS];
    p[..values.len()].copy_from_slice(values);
    p
}

fn make(kind: u32, values: &[f32]) -> Box<dyn Effect> {
    create(kind, &params(values), RATE).unwrap()
}

fn sine(hz: f32, level: f32, frames: usize) -> Vec<f32> {
    (0..frames).map(|i| (i as f32 * hz / RATE * TAU).sin() * level).collect()
}

fn noise(frames: usize) -> Vec<f32> {
    let mut seed = 1u32;
    (0..frames).map(|_| {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        seed as f32 / u32::MAX as f32 * 2.0 - 1.0
    }).collect()
}

fn through(effect: &mut dyn Effect, input: &[f32]) -> (Vec<f32>, Vec<f32>) {
    let (mut l, mut r) = (input.to_vec(), input.to_vec());
    l.chunks_mut(CHUNK).zip(r.chunks_mut(CHUNK)).for_each(|(l, r)| effect.process(l, r));
    (l, r)
}

fn rms(s: &[f32]) -> f32 {
    (s.iter().map(|v| v * v).sum::<f32>() / s.len() as f32).sqrt()
}

fn to_db(v: f32) -> f32 {
    20.0 * v.log10()
}

/// How much louder a tone gets, in dB, once the effect has settled.
fn gain_at(effect: &mut dyn Effect, hz: f32, level: f32) -> f32 {
    let input = sine(hz, level, 48_000);
    to_db(rms(&through(effect, &input).0[24_000..]) / rms(&input[24_000..]))
}

/// Level of one frequency in a sound.
fn tone(s: &[f32], hz: f32) -> f32 {
    let (mut a, mut b) = (0.0, 0.0);
    for (i, v) in s.iter().enumerate() {
        let window = 0.5 - 0.5 * (i as f32 / s.len() as f32 * TAU).cos();
        let phase = (i as f64 * hz as f64 / RATE as f64).fract() as f32 * TAU;
        a += v * window * phase.cos();
        b += v * window * phase.sin();
    }
    (a * a + b * b).sqrt() * 4.0 / s.len() as f32
}

#[test]
fn every_effect_stays_stable_and_goes_quiet() {
    for rate in [44_100.0, 48_000.0, 192_000.0] {
        for (i, (typical, highest)) in TYPICAL.iter().zip(HIGHEST).enumerate() {
            for values in [*typical, highest, &[0.0; 8][..]] {
                let mut e = create(i as u32 + 1, &params(values), rate).unwrap();
                let (l, r) = through(&mut *e, &noise(rate as usize));
                let loudest = l.iter().chain(&r).fold(0f32, |m, v| if v.is_finite() { m.max(v.abs()) } else { f32::INFINITY });
                assert!(loudest < 600.0, "effect {} at {rate}: {loudest} with {values:?}", i + 1);
                e.reset();
                let (l, _) = through(&mut *e, &[0.0; 9600]);
                assert!(l.iter().all(|v| v.abs() < 1e-3), "effect {} makes sound from nothing", i + 1);
            }
        }
    }
    assert!(create(99, &params(&[]), RATE).is_none());
}

#[test]
fn eq_moves_the_right_frequencies() {
    let flat = &[20.0, 0.0, 0.0, 1000.0, 0.0];
    for hz in [50.0, 1000.0, 12_000.0] {
        assert!(gain_at(&mut *make(1, flat), hz, 0.5).abs() < 0.01);
    }
    assert!((gain_at(&mut *make(1, &[20.0, 0.0, 6.0, 1000.0, 0.0]), 1000.0, 0.1) - 6.0).abs() < 0.05);
    assert!((gain_at(&mut *make(1, &[20.0, 6.0, 0.0, 1000.0, 0.0]), 30.0, 0.1) - 6.0).abs() < 0.3);
    assert!((gain_at(&mut *make(1, &[20.0, 0.0, 0.0, 1000.0, -6.0]), 18_000.0, 0.1) + 6.0).abs() < 0.3);
    assert!((gain_at(&mut *make(1, &[200.0, 0.0, 0.0, 1000.0, 0.0]), 200.0, 0.1) + 3.0).abs() < 0.1);
    assert!(gain_at(&mut *make(1, &[200.0, 0.0, 0.0, 1000.0, 0.0]), 50.0, 0.1) < -20.0);
}

#[test]
fn compressor_evens_out_and_gate_closes() {
    let settings = &[-20.0, 4.0, 1.0, 300.0, 0.0];
    assert!(gain_at(&mut *make(2, settings), 1000.0, 0.02).abs() < 0.05);
    // 20 dB over at 4:1 comes out about 15 dB lower.
    let loud = gain_at(&mut *make(2, settings), 1000.0, 1.0);
    assert!((loud + 15.0).abs() < 1.0, "{loud}");

    let gate = &[-40.0, 50.0, -80.0];
    assert!(gain_at(&mut *make(3, gate), 200.0, 0.1).abs() < 0.05);
    assert!(gain_at(&mut *make(3, gate), 200.0, 0.002) < -60.0);
}

#[test]
fn delay_repeats_on_time() {
    let mut input = vec![0.0; 30_000];
    input[0] = 1.0;
    let (l, _) = through(&mut *make(5, &[0.1, 0.5, 1.0, 0.0, 0.5]), &input);
    let loudest = |from: usize, to: usize| (from..to).max_by(|a, b| l[*a].abs().total_cmp(&l[*b].abs())).unwrap();
    assert_eq!(l[0], 1.0);
    assert_eq!((loudest(1, 7000), loudest(7000, 12_000)), (4800, 9600));
    // The first echo goes left and the second right.
    let (l, r) = through(&mut *make(5, &[0.1, 0.5, 1.0, 1.0, 1.0]), &input);
    assert!(l[4800].abs() > 0.5 && r[4800].abs() < 1e-3);
    assert!(r[9600].abs() > 0.2 && l[9600].abs() < 1e-3);
}

#[test]
fn reverb_lasts_as_long_as_it_says() {
    for seconds in [0.6, 2.0, 5.0] {
        let mut input = noise(4800);
        input.resize((RATE * (seconds + 1.0)) as usize, 0.0);
        let (l, r) = through(&mut *make(4, &[seconds, 0.5, 1.0, 0.0, 1.0]), &input);
        // Real rooms lose the highest notes sooner, so listen to the middle.
        let mut middle = blocks::Filter::new(blocks::Shape::low_pass(1500.0, 0.7, RATE));
        let heard: Vec<f32> = l.iter().map(|v| middle.run(0, *v)).collect();
        let level = |t: f32| {
            let at = (t * RATE) as usize;
            to_db(rms(&heard[at..at + 4800]))
        };
        // Measured over the first half of the decay.
        let fall = level(0.2) - level(0.2 + seconds / 2.0);
        assert!((25.0..36.0).contains(&fall), "{seconds} s falls {fall} dB halfway");
        let same: f32 = l.iter().zip(&r).map(|(a, b)| a * b).sum::<f32>() / (rms(&l) * rms(&r) * l.len() as f32);
        assert!(same.abs() < 0.4, "too alike left and right: {same}");
    }
}

#[test]
fn distortion_adds_overtones_without_false_notes() {
    let input = sine(5000.0, 0.5, 48_000);
    for character in [0.0, 1.0, 2.0] {
        let (l, _) = through(&mut *make(7, &[24.0, character, 1.0, 0.0, 1.0]), &input);
        let l = &l[9600..];
        let root = tone(l, 5000.0);
        assert!(tone(l, 15_000.0) > root * 0.02);
        // Without oversampling, the 7th overtone would fold back to 13 kHz, and so on.
        for false_note in [13_000.0, 3000.0, 7000.0] {
            let heard = to_db(tone(l, false_note) / root);
            assert!(heard < -35.0, "character {character}: {false_note} Hz at {heard} dB");
        }
    }
}

#[test]
fn switching_and_turning_knobs_never_clicks() {
    let input = sine(200.0, 0.5, 48_000);
    // The biggest step the sine itself makes.
    let natural = 0.5 * TAU * 200.0 / RATE;
    for kind in [1u32, 4, 5, 6, 9] {
        let values = TYPICAL[kind as usize - 1];
        let mut other = params(values);
        other.iter_mut().for_each(|v| *v *= 0.6);
        let slot = |on, p| Slot { id: 1, kind, on, params: p, effect: create(kind, &p, RATE), wet: if on { 1.0 } else { 0.0 } };
        let mut chain = Chain { slots: vec![slot(true, params(values))], quiet: 0 };
        let (mut l, mut r) = (input.clone(), input.clone());
        for (i, (l, r)) in l.chunks_mut(CHUNK).zip(r.chunks_mut(CHUNK)).enumerate() {
            if i % 20 == 19 {
                let mut next = Chain { slots: vec![slot(i % 40 == 19, if i % 80 > 40 { other } else { params(values) })], quiet: 0 };
                next.take_over(&mut chain);
                chain = next;
            }
            chain.process(l, r, RATE);
        }
        let step = l.windows(2).map(|w| (w[1] - w[0]).abs()).fold(0f32, f32::max);
        assert!(step < natural * 3.0, "effect {kind} jumps {step}, the tone only {natural}");
    }
}

#[test]
fn master_never_passes_its_ceiling() {
    // Loud noise bursts, and a tone whose real peaks fall between the samples.
    let bursts: Vec<f32> = noise(96_000).iter().enumerate().map(|(i, v)| if i / 6000 % 3 == 0 { v * 3.0 } else { v * 0.05 }).collect();
    let between: Vec<f32> = (0..96_000).map(|i| (i as f32 * TAU / 4.0 + TAU / 8.0).sin() * 0.9).collect();
    for input in [bursts, between] {
        let (l, _) = through(&mut *make(10, &[0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 12.0, -1.0]), &input);
        let mut up = blocks::Oversampled::new(RATE);
        let highest = std::cell::Cell::new(0f32);
        for v in &l[9600..] {
            assert!(v.abs() <= blocks::db(-1.0) + 1e-6);
            up.run(0, *v, |x| { highest.set(highest.get().max(x.abs())); x });
        }
        assert!(to_db(highest.get()) < 0.0, "{} dB between samples", to_db(highest.get()));
    }
}

#[test]
fn neutral_master_only_delays() {
    let neutral = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0];
    for hz in [60.0, 140.0, 1000.0, 3000.0, 12_000.0] {
        assert!(gain_at(&mut *make(10, &neutral), hz, 0.3).abs() < 0.15, "{hz}");
    }
    let mut click = vec![0.0; 4800];
    click[0] = 0.5;
    let (l, _) = through(&mut *make(10, &neutral), &click);
    let loudest = (0..l.len()).max_by(|a, b| l[*a].abs().total_cmp(&l[*b].abs())).unwrap();
    // The split between the bands smears a click by a sample.
    assert!(loudest.abs_diff(master::delay_frames(RATE)) <= 1, "{loudest}");
    // Glue turns loud parts down more than quiet ones.
    let glued = [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0];
    let (loud, quiet) = (gain_at(&mut *make(10, &glued), 1000.0, 0.5), gain_at(&mut *make(10, &glued), 1000.0, 0.02));
    assert!(quiet.abs() < 0.2 && (-9.0..-4.0).contains(&loud), "{quiet} {loud}");
}

#[test]
fn de_esser_only_turns_down_harsh_sounds() {
    let settings = &[6000.0, 0.5, 8.0];
    assert!(gain_at(&mut *make(9, settings), 400.0, 0.3).abs() < 0.05);
    for level in [0.3, 0.01] {
        let hiss = gain_at(&mut *make(9, settings), 9000.0, level);
        assert!((-9.0..-5.0).contains(&hiss), "{hiss}");
    }
}

/// Prints what each effect costs and does to the level.
/// Run with `cargo test --release -- --ignored --nocapture effects`.
#[test]
#[ignore = "only prints measurements"]
fn effects_cost_and_loudness() {
    let input: Vec<f32> = sine(220.0, 0.2, 480_000).iter().zip(sine(660.0, 0.1, 480_000)).map(|(a, b)| a + b).collect();
    for (i, values) in TYPICAL.iter().enumerate() {
        let mut e = make(i as u32 + 1, values);
        let start = std::time::Instant::now();
        let (l, _) = through(&mut *e, &input);
        let cost = start.elapsed().as_secs_f32() / 10.0 * 100.0;
        println!("effect {}: {cost:.2}% of real time, {:+.1} dB", i + 1, to_db(rms(&l) / rms(&input)));
    }
}
