//! How notes map to the drums of a kit.

pub(super) const PADS: usize = 16;

/// Which pad a General MIDI drum note plays. The order matches `PADS` in
/// `apps/web/src/model/instruments.ts`.
pub(super) fn pad_for(pitch: u8) -> Option<usize> {
    Some(match pitch {
        35 | 36 => 0,
        38 | 40 => 1,
        39 => 2,
        42 | 44 => 3,
        46 => 4,
        37 => 5,
        41 | 43 => 6,
        45 | 47 => 7,
        48 | 50 => 8,
        49 | 52 | 55 | 57 => 9,
        51 | 53 | 59 => 10,
        54 | 58 => 11,
        56 => 12,
        69 | 70 | 82 => 13,
        75..=77 => 14,
        60..=64 => 15,
        _ => return None,
    })
}
