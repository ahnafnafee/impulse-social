use rune::{Color, ColorScheme};
use serde::{Deserialize, Serialize};
use std::cell::Cell;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Theme {
    #[default]
    System,
    Light,
    Dark,
    Github,
    Slack,
    ContrastLight,
    ContrastDark,
    Material,
}

#[derive(Clone, Copy, Serialize)]
pub struct Palette {
    pub dark: bool,
    pub background: u32,
    pub surface: u32,
    pub soft: u32,
    pub highlight: u32,
    pub ink: u32,
    pub secondary: u32,
    pub accent: u32,
    pub on_accent: u32,
}

impl Palette {
    const fn new(
        dark: bool,
        [
            background,
            surface,
            soft,
            highlight,
            ink,
            secondary,
            accent,
            on_accent,
        ]: [u32; 8],
    ) -> Self {
        Self {
            dark,
            background,
            surface,
            soft,
            highlight,
            ink,
            secondary,
            accent,
            on_accent,
        }
    }
}

const LIGHT: Palette = Palette::new(
    false,
    [
        0xf4f8f4, 0xffffff, 0xe3efe7, 0xc2f1d9, 0x123930, 0x406056, 0x006b50, 0xffffff,
    ],
);
const DARK: Palette = Palette::new(
    true,
    [
        0x0d1613, 0x182520, 0x22372e, 0x174737, 0xeffaf3, 0xbad5c8, 0x81dfb9, 0x003829,
    ],
);

impl Theme {
    pub const CHOICES: [(Self, &'static str); 8] = [
        (Self::System, "Follow system"),
        (Self::Light, "Light"),
        (Self::Dark, "Dark"),
        (Self::Material, "Material You"),
        (Self::Github, "GitHub dark"),
        (Self::Slack, "Slack aubergine"),
        (Self::ContrastLight, "High contrast light"),
        (Self::ContrastDark, "High contrast dark"),
    ];

    pub fn name(self) -> &'static str {
        Self::CHOICES
            .iter()
            .find(|(theme, _)| *theme == self)
            .unwrap()
            .1
    }

    pub fn scheme(self) -> ColorScheme {
        match self {
            Self::System | Self::Material => ColorScheme::System,
            Self::Light | Self::ContrastLight => ColorScheme::Light,
            _ => ColorScheme::Dark,
        }
    }

    pub fn palette(self, dark: bool) -> Palette {
        let system = if dark { DARK } else { LIGHT };
        match self {
            Self::System => system,
            Self::Light => LIGHT,
            Self::Dark => DARK,
            Self::Github => Palette::new(
                true,
                [
                    0x0d1117, 0x161b22, 0x212830, 0x122f50, 0xf0f6fc, 0xb6c2cf, 0x79c0ff, 0x081d31,
                ],
            ),
            Self::Slack => Palette::new(
                true,
                [
                    0x310f34, 0x47164c, 0x55225b, 0x61235b, 0xfff7ff, 0xf1d4ef, 0x5de2c6, 0x142e2d,
                ],
            ),
            Self::ContrastLight => Palette::new(
                false,
                [
                    0xe8e8e8, 0xffffff, 0xe2e2e2, 0xffffb5, 0, 0x121212, 0x002470, 0xffffff,
                ],
            ),
            Self::ContrastDark => Palette::new(
                true,
                [
                    0, 0x101010, 0x242424, 0x192236, 0xffffff, 0xffffff, 0xffeb36, 0,
                ],
            ),
            Self::Material => material(dark).unwrap_or(system),
        }
    }
}

// The Android host supplies both tone sets before starting Rune.
fn material(dark: bool) -> Option<Palette> {
    static COLORS: std::sync::OnceLock<Option<[[u32; 8]; 2]>> = std::sync::OnceLock::new();
    let colors =
        COLORS.get_or_init(|| serde_json::from_str(&std::env::var("IMPULSE_COLORS").ok()?).ok());
    Some(Palette::new(dark, colors.as_ref()?[dark as usize]))
}

// Rune composes one view at a time on the UI thread. Resolve the colors once per frame.
thread_local! { static CURRENT: Cell<Palette> = const { Cell::new(LIGHT) }; }
pub fn apply(palette: Palette) {
    CURRENT.set(palette);
}
pub fn current() -> Palette {
    CURRENT.get()
}
pub fn ink() -> Color {
    Color::srgb(current().ink)
}
pub fn sub() -> Color {
    Color::srgb(current().secondary)
}
pub fn pine() -> Color {
    Color::srgb(current().accent)
}
pub fn on_accent() -> Color {
    Color::srgb(current().on_accent)
}
pub fn bg() -> Color {
    Color::srgb(current().background)
}
pub fn soft() -> Color {
    Color::srgb(current().soft)
}
pub fn mint() -> Color {
    Color::srgb(current().highlight)
}
pub fn surface() -> Color {
    Color::srgb(current().surface)
}
pub fn error() -> Color {
    Color::srgb(if current().dark { 0xffb4ab } else { 0xa62616 })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn luminance(rgb: u32) -> f64 {
        let channel = |shift: u32| {
            let v = ((rgb >> shift) & 255) as f64 / 255.;
            if v <= 0.04045 {
                v / 12.92
            } else {
                ((v + 0.055) / 1.055).powf(2.4)
            }
        };
        0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
    }

    #[test]
    fn readable_theme_pairs() {
        for (theme, name) in Theme::CHOICES {
            for dark in [false, true] {
                let p = theme.palette(dark);
                let check = |fg, bg| {
                    let (a, b) = (luminance(fg), luminance(bg));
                    let ratio = (a.max(b) + 0.05) / (a.min(b) + 0.05);
                    let minimum = if matches!(theme, Theme::ContrastDark | Theme::ContrastLight) {
                        7.
                    } else {
                        4.5
                    };
                    assert!(ratio >= minimum, "{name} {fg:x} on {bg:x}: {ratio}");
                };
                for bg in [p.surface, p.background, p.highlight, p.soft] {
                    check(p.ink, bg);
                    check(p.secondary, bg);
                }
                check(p.accent, p.background);
                check(p.on_accent, p.accent);
            }
        }
    }
}
