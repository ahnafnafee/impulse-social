use crate::{HOME, SITES, State};
use chrono::{Duration, Local};
use rune::{
    Color, Cx, El, LineCap::Round, ScrollSpec, Shape, TextStyle, canvas, col, el, row, text,
    tok::motion,
};

use crate::theme::*;
fn sun() -> Color {
    Color::srgb(0xffb634)
}

fn label(t: impl Into<String>, sz: f32, w: f32, c: Color) -> El {
    text(t.into()).font(TextStyle::new(sz, w)).color(c)
}
fn space() -> El {
    el().grow(1.)
}
fn tap(e: El, k: &str, title: &str) -> El {
    #[cfg(debug_assertions)]
    let e = {
        let key = k.to_owned();
        let reported = std::cell::Cell::new(false);
        e.on_layout_any(move |[_, _, w, h], tx| {
            tx.live_only();
            let small = w < 47.5 || h < 47.5;
            if !reported.replace(small) && small {
                eprintln!("ImpulseUiAudit: {key} touch target {w:.1} x {h:.1} dp");
            }
        })
    };
    e.key(k)
        .role("button")
        .label(title)
        .hit()
        .focusable(true)
        .hover(ink().alpha(0.07))
        .press_scale(0.97)
}
// Lucide 0.468.0, see assets/LUCIDE-LICENSE.txt.
const HOUSE: &str = "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8 M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const ACTIVITY: &str = "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2";
const SETTINGS_2: &str =
    "M20 7h-9 M14 17H5 M14 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M4 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0";
const SLIDERS_HORIZONTAL: &str = "M21 4L14 4 M10 4L3 4 M21 12L12 12 M8 12L3 12 M21 20L16 20 M12 20L3 20 M14 2L14 6 M8 10L8 14 M16 18L16 22";
const ARROW_LEFT: &str = "m12 19-7-7 7-7 M19 12H5";
const CHEVRON_RIGHT: &str = "m9 18 6-6-6-6";
const CHECK: &str = "M20 6 9 17l-5-5";
const SEARCH: &str = "m21 21-4.34-4.34 M19 11a8 8 0 1 1-16 0a8 8 0 1 1 16 0";
const X: &str = "M18 6 6 18 M6 6l12 12";
fn line(d: &str, c: Color) -> El {
    canvas(Shape::new().stroke_svg(d, 2., Round, c).view_box(24., 24.)).size(24., 24.)
}
fn flower(mut sh: Shape, x: f32, y: f32, r: f32, c: Color) -> Shape {
    for i in 0..10 {
        let a = i as f32 * std::f32::consts::TAU / 10.;
        let (u, v) = (x + r * 0.66 * a.cos(), y + r * 0.66 * a.sin());
        let h = r * 0.34;
        sh = sh.rounded_rect([u - h, v - h, h * 2., h * 2.], h, c);
    }
    sh.rounded_rect(
        [x - r * 0.52, y - r * 0.52, r * 1.04, r * 1.04],
        r * 0.52,
        c,
    )
}
fn garden(size: f32, left: f32, phase: f32) -> El {
    // Bend the stem around its root. The blossom follows its tip and settles
    // after each interaction. The resting pose depends on today's remaining time.
    let wave = (phase * std::f32::consts::TAU * 1.5).sin() * (1. - phase).powi(2);
    let lift = (phase * std::f32::consts::PI).sin().powi(2);
    let rest = (1. - left).powi(3);
    let x = 95. + 10. * rest + 19. * wave;
    let y = 57. + 20. * rest - 6. * lift;
    let face = Color::srgb(0x123930);
    let stem = format!(
        "M84 174 Q{} 111 {x} {y} M82 163 Q98 130 135 113 M81 161 Q55 126 30 113",
        67. + wave * 8.
    );
    let mut sh = Shape::new()
        .fill_svg(
            "M85 175 Q58 142 19 149 Q42 118 84 141 Q88 93 157 100 Q151 154 85 175",
            Color::srgb(0x309763),
        )
        .fill_svg("M85 171 Q71 97 8 94 Q12 153 85 171", pine())
        .stroke_svg(&stem, 4., Round, ink());
    for (sx, sy, r) in [(29., 46., 14.), (151., 88., 10.)] {
        let r = r * (0.45 + 0.55 * left + lift * 0.35);
        let star = format!(
            "M{} {sy} Q{sx} {sy} {sx} {} Q{sx} {sy} {} {sy} Q{sx} {sy} {sx} {} Q{sx} {sy} {} {sy}Z",
            sx - r,
            sy - r * 1.3,
            sx + r,
            sy + r * 1.3,
            sx - r
        );
        sh = sh.fill_svg(&star, Color::WHITE);
    }
    let petals = if left <= 0.2 {
        Color::srgb(0xff9965)
    } else {
        sun()
    };
    sh = flower(sh, x, y, 52. + 2. * lift, petals).rounded_rect(
        [x - 30., y - 30., 60., 60.],
        30.,
        Color::srgb(0xffea93),
    );
    for side in [-1., 1.] {
        let eye = x + side * 10.;
        let closed = left == 0. || (side > 0. && (0.18..0.42).contains(&phase));
        let path = if closed {
            format!("M{} {} q4 4 8 0", eye - 4., y - 3.)
        } else {
            format!("M{eye} {} v6", y - 6.)
        };
        sh = sh.stroke_svg(&path, 4., Round, face).rounded_rect(
            [x + side * 19. - 3., y + 4., 7., 4.],
            2.,
            Color::srgb(0xff8053),
        );
    }
    let smile = format!(
        "M{} {} q8 {} 16 0",
        x - 8.,
        y + 9.,
        if left == 0. { 5. } else { 12. + lift * 4. }
    );
    canvas(sh.stroke_svg(&smile, 4., Round, face).view_box(170., 180.)).size(size, size * 18. / 17.)
}
fn brand() -> El {
    let sh = flower(Shape::new(), 18., 18., 18., pine()).stroke_svg(
        "M12 18 L16 22 L24 14",
        3.,
        Round,
        on_accent(),
    );
    canvas(sh.view_box(36., 36.)).size(34., 34.)
}
fn logo(i: usize) -> El {
    let w = Color::WHITE;
    let sh = Shape::new();
    let sh = match i {
        0 => sh
            .rounded_rect([1., 1., 38., 38.], 11., Color::srgb(0xe53473))
            .stroke_svg(
                "M14 8 H26 Q32 8 32 14 V26 Q32 32 26 32 H14 Q8 32 8 26 V14 Q8 8 14 8Z",
                2.6,
                Round,
                w,
            )
            .rounded_rect([13., 13., 14., 14.], 7., w)
            .rounded_rect([15.5, 15.5, 9., 9.], 4.5, Color::srgb(0xe53473))
            .rounded_rect([25.5, 11., 3.5, 3.5], 1.75, w),
        1 => sh
            .rounded_rect([0., 6., 40., 28.], 8., Color::srgb(0xfa1428))
            .fill_svg("M16 13 L28 20 L16 27Z", w),
        2 => {
            let c = Color::srgb(0xff4a0c);
            sh.rounded_rect([0., 0., 40., 40.], 20., c)
                .stroke_svg("M20 17 L23 8 L30 10", 1.7, Round, w)
                .rounded_rect([27., 7., 6., 6.], 3., w)
                .rounded_rect([5., 16., 7., 7.], 3.5, w)
                .rounded_rect([28., 16., 7., 7.], 3.5, w)
                .fill_svg("M7 23 C7 11 33 11 33 23 C33 35 7 35 7 23", w)
                .rounded_rect([12., 19., 5., 5.], 2.5, c)
                .rounded_rect([23., 19., 5., 5.], 2.5, c)
                .stroke_svg("M15 27 Q20 30 25 27", 1.5, Round, c)
        }
        4 => sh.rounded_rect([0.,0.,40.,40.],20.,Color::srgb(0xe60023))
            .fill_svg("M13 38 Q12 34 13 30 L16 20 C11 8 24 10 21 18 C20 22 18 26 22 26 C30 26 32 8 20 8 C11 8 8 17 12 21 L11 24 C3 20 7 5 20 5 C38 5 35 29 22 29 Q19 29 17 27 Q16 35 13 38Z",w),
        5 => sh.rounded_rect([0.,0.,40.,40.],12.,Color::BLACK)
            .stroke_svg("M32 15 C30 2 9 2 8 18 C6 38 30 39 32 27 C34 17 14 16 15 23 C16 30 27 28 25 18 Q23 10 16 15",2.8,Round,w),
        6 => {
            let note="M24 8 V26 A7 7 0 1 1 17 19 M24 8 Q25 15 32 15";
            sh.rounded_rect([0.,0.,40.,40.],11.,Color::BLACK)
              .stroke_svg("M22 7 V25 A7 7 0 1 1 15 18 M22 7 Q23 14 30 14",4.6,Round,Color::srgb(0x23e5ed))
              .stroke_svg("M25 10 V28 A7 7 0 1 1 18 21 M25 10 Q26 17 33 17",4.6,Round,Color::srgb(0xff205a))
              .stroke_svg(note,4.6,Round,w)
        }
        7 => sh.rounded_rect([0.,0.,40.,40.],11.,Color::srgb(0x24354b))
            .fill_svg("M18 6 H23 V13 H29 V18 H23 V26 Q23 31 29 28 L30 33 Q16 38 16 26 V18 H12 V14 Q17 13 18 6Z",w),
        8 => sh.fill_svg("M20 1 C-1 1 -5 23 7 32 L8 39 L15 35 C43 41 49 1 20 1Z", Color::srgb(0x1674fb))
              .fill_svg("M6 24 L17 12 L24 17 L34 12 L23 25 L16 20Z",w),
        _ => sh
            .rounded_rect([0., 0., 40., 40.], 20., Color::srgb(0x1469ef))
            .fill_svg(
                "M17 40 V25 H12 V19 H17 V15 Q17 5 29 8 V13 Q23 12 23 16 V19 H29 L28 25 H23 V40Z",
                w,
            ),
    };
    canvas(sh.view_box(40., 40.)).size(38., 38.)
}
fn group(i: usize, n: usize) -> El {
    let a = if i == 0 { 26. } else { 7. };
    let b = if i + 1 == n { 26. } else { 7. };
    row()
        .w_full()
        .h(82.)
        .px(20.)
        .gap(16.)
        .center_y()
        .corners([a, a, b, b])
        .fill(surface())
}
fn title(t: &str) -> El {
    label(t, 23., 620., ink())
}
fn clear_search(s: &mut State, tx: &mut rune::Tx) {
    s.filter_query = rune::TextEdit::new("");
    tx.scroll_to_instant(format!("page-{}", s.page), 0., 0.);
}

pub(crate) fn go_back(s: &mut State, tx: &mut rune::Tx) {
    tx.blur();
    if matches!(s.page, 3 | 7 | 8) && !s.filter_query.text.is_empty() {
        clear_search(s, tx);
    } else if let Some(page) = s.back_target() {
        s.page = page;
    }
}

fn header(s: &State) -> El {
    let head = row().w_full().h(48.).gap(10.).center_y();
    if matches!(s.page, 3 | 5..=12) {
        return head
            .child(
                tap(
                    el().size(48., 48.).radius(24.).center().fill(soft()),
                    "back",
                    "Go back",
                )
                .on_press(go_back)
                .child(line(ARROW_LEFT, ink())),
            )
            .child(if s.page == 8 {
                label(format!("{} filters", SITES[s.selected]), 22., 620., ink())
            } else {
                title(match s.page {
                    5 => "Custom rules",
                    6 => "Muted words",
                    7 => "Advanced filters",
                    9 => "Shown on Home",
                    10 => "Appearance",
                    11 => "Start page",
                    12 => "Custom daily goal",
                    _ => "Space settings",
                })
            });
    }
    head.child(brand())
        .child(label(
            [
                "Impulse",
                "Activity",
                "Settings",
                "New session",
                "In session",
            ][s.page],
            26.,
            700.,
            ink(),
        ))
        .child(space())
        .child(label(
            Local::now().format("%a, %b %-d").to_string(),
            14.,
            540.,
            sub(),
        ))
}
fn daily_status(goal: u32, used: u32) -> (&'static str, String, f32) {
    let limit = goal.saturating_mul(60);
    let left = limit.saturating_sub(used);
    let fraction = left as f32 / limit.max(1) as f32;
    let (heading, value) = if used > limit {
        ("Over today's goal", short_time(used - limit))
    } else if left == 0 {
        ("Daily goal reached", "0 min".into())
    } else {
        (
            "Time left today",
            if left < 60 {
                short_time(left)
            } else {
                format!("{} min", left.div_ceil(60))
            },
        )
    };
    (heading, value, fraction)
}

fn short_time(seconds: u32) -> String {
    if seconds > 0 && seconds < 60 {
        format!("{seconds} sec")
    } else {
        format!("{} min", seconds / 60)
    }
}

fn budget(s: &State, width: f32, reduced: bool) -> El {
    let used = s.today.iter().sum::<u32>();
    let (heading, value, left) = daily_status(s.goal, used);
    let phase = if reduced {
        1.
    } else {
        s.bloom
            .map_or(1., |start| (start.elapsed().as_secs_f32() / 0.85).min(1.))
    };
    let compact = width < 375.;
    let size = (width - 244.).clamp(0., 160.);
    let hint = if s.expanded {
        "Collapse daily goal"
    } else {
        "Show daily goal and activity"
    };
    let mut card = tap(
        col()
            .w_full()
            .h(196.)
            .padding(20.)
            .gap(5.)
            .fill(mint())
            .radius(32.),
        "daily-card",
        &format!("{heading}, {value}. {hint}"),
    )
    .on_press(move |s: &mut State, tx: &mut rune::Tx| {
        // Move the underlying site hit targets out of the detail panel immediately.
        tx.instant();
        s.expanded = !s.expanded;
        s.bloom = (!reduced).then(std::time::Instant::now);
    });
    if size >= 64. {
        card = card.child(garden(size, left, phase).pin(None, None, Some(9.), Some(12.)));
    }
    let arrow = if s.expanded {
        "m6 15 6-6 6 6"
    } else {
        "m6 9 6 6 6-6"
    };
    let mut dots = Shape::new();
    for i in 0..12 {
        let x = (i * 13) as f32;
        let amount = (left * 12. - i as f32).clamp(0., 1.);
        dots = dots.rounded_rect([x, 0., 10., 10.], 5., ink().alpha(0.16));
        if amount > 0. {
            let w = (amount * 10.).max(1.);
            dots = dots.rounded_rect([x, 0., w, 10.], w * 0.5, pine());
        }
    }
    let value_size = if value.len() >= 8 {
        34.
    } else if value.len() > 6 || compact {
        40.
    } else {
        50.
    };
    let caption = if used > s.goal * 60 {
        format!("{} used today", short_time(used))
    } else if used > 0 && used < 60 {
        format!("{used} sec used")
    } else {
        format!("{} of {} min used", used / 60, s.goal)
    };
    card = card
        .child(
            row()
                .center_y()
                .gap(4.)
                .child(label(heading, if compact { 15. } else { 16. }, 600., ink()))
                .child(line(arrow, ink()).size(18., 18.)),
        )
        .child(label(value, value_size, 690., ink()))
        .child(space())
        .child(canvas(dots.view_box(153., 10.)).size(153., 10.))
        .child(label(caption, 14., 500., ink()));
    let panel = col().key("budget-panel").w_full().gap(6.).child(card);
    if !s.expanded {
        return panel;
    }
    let mut details = col()
        .key("budget-details")
        .w_full()
        .padding(16.)
        .gap(12.)
        .radius(24.)
        .fill(surface())
        .child(label("Daily goal", 18., 620., ink()))
        .child(goal_controls(s));
    let summary = if let Some((i, &seconds)) = s
        .today
        .iter()
        .enumerate()
        .max_by_key(|(_, sec)| **sec)
        .filter(|(_, v)| **v > 0)
    {
        format!("Most time today · {} · {}", SITES[i], short_time(seconds))
    } else {
        "No time used today".into()
    };
    details = details.child(label(summary, 15., 550., ink()).w_full().wrap());
    let history: Vec<_> = s.week[..6].iter().copied().filter(|v| *v > 0).collect();
    let context = if !history.is_empty() {
        format!(
            "Average on previous active days · {}",
            short_time(history.iter().sum::<u32>() / history.len() as u32)
        )
    } else {
        "Your goal resets at midnight. You can still open sites after reaching it.".into()
    };
    details = details
        .child(label(context, 14., 470., sub()).w_full().wrap())
        .child(
            tap(
                row()
                    .w_full()
                    .h(48.)
                    .center_y()
                    .px(14.)
                    .radius(24.)
                    .fill(soft()),
                "daily-activity",
                "View weekly activity",
            )
            .on_press(|s: &mut State| s.page = 1)
            .child(label("View weekly activity", 16., 600., ink()).grow(1.))
            .child(line(CHEVRON_RIGHT, ink())),
        );
    panel.child(details)
}
fn visible_spaces(s: &State) -> impl Iterator<Item = usize> + '_ {
    (0..SITES.len()).filter(|&i| !s.hidden_spaces.contains(SITES[i]))
}

fn home(s: &State, w: f32, reduced: bool) -> El {
    let count = visible_spaces(s).count();
    let rows = visible_spaces(s).enumerate().map(|(position, i)| {
        let target = destination(s, i);
        let launch = move |s: &mut State| {
            s.selected = i;
            s.start();
        };
        let site = tap(el().size(48., 64.).center(), &format!("logo-{i}"), SITES[i])
            .on_press(launch)
            .child(logo(i));
        let open = col()
            .grow(1.)
            .shrink()
            .child(
                tap(
                    row().h(48.).w_full().center_y().pt(14.),
                    &format!("site-{i}"),
                    &format!("Open {} to {target}", SITES[i]),
                )
                .on_press(launch)
                .child(label(SITES[i], 19., 620., ink())),
            )
            .child(
                tap(
                    row().h(48.).w_full().center_y().pb(14.).gap(3.),
                    &format!("destination-{i}"),
                    &format!("Change {} start page, currently {target}", SITES[i]),
                )
                .on_press(move |s: &mut State| edit_start(s, i))
                .child(
                    label(format!("Opens to {target}"), 14., 500., pine())
                        .single_line()
                        .truncate_fade()
                        .shrink(),
                )
                .child(line("m6 9 6 6 6-6", pine()).size(16., 16.)),
            );
        let tune = tap(
            el().size(48., 48.).center().radius(24.).fill(soft()),
            &format!("tune-{i}"),
            &format!("{} filters and timer", SITES[i]),
        )
        .on_press(move |s: &mut State| {
            s.selected = i;
            s.page = 3;
        })
        .child(line(SLIDERS_HORIZONTAL, pine()));
        group(position, count)
            .h(96.)
            .px(12.)
            .gap(10.)
            .child(site)
            .child(open)
            .child(tune)
    });
    col()
        .w_full()
        .gap(18.)
        .child(budget(s, w, reduced))
        .child(
            row()
                .w_full()
                .center_y()
                .child(title("Your spaces"))
                .child(space())
                .child(
                    tap(
                        el().h(48.).px(14.).center().radius(24.).fill(soft()),
                        "manage-spaces",
                        "Manage spaces on Home",
                    )
                    .on_press(|s: &mut State| {
                        s.previous_page = 0;
                        s.page = 9;
                    })
                    .child(label("Manage", 15., 600., pine())),
                ),
        )
        .child(if count == 0 {
            label("Choose Manage to add spaces to Home.", 16., 480., sub())
                .w_full()
                .wrap()
        } else {
            col().w_full().gap(4.).children(rows)
        })
}
fn set_daily_goal(s: &mut State, minutes: u32) {
    s.goal = minutes;
    if s.page == 0 {
        s.bloom = Some(std::time::Instant::now());
    }
    s.save();
}

fn goal_controls(s: &State) -> El {
    let presets = [15, 30, 45, 60];
    let custom = !presets.contains(&s.goal);
    let mut edit = tap(
        row()
            .w_full()
            .h(48.)
            .center_y()
            .px(14.)
            .gap(8.)
            .radius(16.)
            .fill(if custom { mint() } else { soft() }),
        "custom-goal",
        &format!("Custom daily goal, currently {} minutes", s.goal),
    )
    .on_press(|s: &mut State, tx: &mut rune::Tx| {
        tx.instant();
        s.previous_page = s.page;
        s.goal_editor = rune::TextEdit::new(&s.goal.to_string());
        s.page = 12;
        tx.focus_when_shown("goal-minutes", false);
        tx.select_all_text("goal-minutes");
    })
    .child(label("Custom goal", 15., 600., ink()).grow(1.));
    if custom {
        edit = edit.child(label(format!("{} min", s.goal), 15., 600., ink()));
    }
    col()
        .w_full()
        .gap(6.)
        .child(segments(&presets, s.goal, true))
        .child(edit.child(line(CHEVRON_RIGHT, ink())))
}

fn goal_minutes(text: &str) -> Option<u32> {
    let value = text.trim();
    if !value.bytes().all(|c| c.is_ascii_digit()) {
        return None;
    }
    value.parse().ok().filter(|m| (1..=1440).contains(m))
}

fn goal_picker(s: &State) -> El {
    let value = goal_minutes(&s.goal_editor.text);
    let mut save = row().w_full().h(52.).center().radius(26.).fill(soft());
    let hint = if let Some(minutes) = value {
        save = tap(save.fill(pine()), "save-goal", "Save daily goal").on_press(
            move |s: &mut State, tx: &mut rune::Tx| {
                go_back(s, tx);
                set_daily_goal(s, minutes);
            },
        );
        let (status, amount, _) = daily_status(minutes, s.today.iter().sum());
        label(format!("{status} · {amount}"), 15., 540., sub())
    } else {
        label("Enter a whole number from 1 to 1,440.", 15., 540., error())
    };
    col()
        .w_full()
        .gap(14.)
        .child(label("Minutes per day", 17., 600., ink()))
        .child(
            rune::text_input(&s.goal_editor, TextStyle::new(24., 600.))
                .key("goal-minutes")
                .label("Daily goal in minutes")
                .input_mode(rune::InputMode::Numeric)
                .placeholder("1–1440", sub())
                .w_full()
                .h(64.)
                .padding(14.)
                .radius(18.)
                .border(2., pine())
                .fill(surface())
                .color(ink())
                .on_edit(|s: &mut State| &mut s.goal_editor),
        )
        .child(hint.w_full().wrap())
        .child(save.child(label(
            "Save goal",
            16.,
            600.,
            if value.is_some() { on_accent() } else { sub() },
        )))
}

fn segments(values: &[u32], current: u32, goal: bool) -> El {
    row()
        .w_full()
        .gap(5.)
        .children(values.iter().copied().map(|v| {
            let on = v == current;
            tap(
                el().grow(1.)
                    .h(48.)
                    .center()
                    .radius(if on { 24. } else { 14. })
                    .fill(if on { pine() } else { soft() }),
                &format!("minute-{v}"),
                &format!("{v} minutes"),
            )
            .on_press(move |s: &mut State| {
                if goal {
                    set_daily_goal(s, v);
                } else {
                    s.minutes = v;
                    s.save()
                }
            })
            .child(label(
                if v == 0 {
                    "Off".to_owned()
                } else {
                    format!("{v} min")
                },
                15.,
                600.,
                if on { on_accent() } else { ink() },
            ))
        }))
}

const DEST: [&[&str]; SITES.len()] = [
    &["Direct", "Activity", "Search"],
    &["Subscriptions", "Watch later", "History"],
    &["Messages", "Saved", "Chat"],
    &["Messages", "Marketplace", "Events", "Groups"],
    &["Search", "Updates", "Inbox"],
    &["Search", "Activity", "Saved"],
    &["Inbox", "Following", "Search"],
    &["Inbox", "Likes", "Following"],
    &["Chats", "Requests", "Archived"],
];
fn destination(s: &State, i: usize) -> &str {
    if !s.filters[i].start_path.is_empty() {
        return &s.filters[i].start_path;
    }
    let d = DEST[i];
    match (i, s.filters[i].landing) {
        (8, HOME) => "Chats",
        (_, HOME) => "Home",
        (0, 0) => "Direct messages",
        (_, k) => d.get(k).copied().unwrap_or(d[0]),
    }
}
fn choice(key: String, name: &str, on: bool) -> El {
    tap(
        el().grow(1.)
            .h(48.)
            .center()
            .radius(if on { 24. } else { 14. })
            .fill(if on { pine() } else { soft() }),
        &key,
        name,
    )
    .child(label(name, 14., 600., if on { on_accent() } else { ink() }))
}
fn edit_start(s: &mut State, i: usize) {
    s.selected = i;
    s.previous_page = s.page;
    s.path_editor = rune::TextEdit::new(&s.filters[i].start_path);
    s.page = 11;
}

fn start_path(i: usize, raw: &str) -> Option<String> {
    let domain = SITES[i].to_ascii_lowercase();
    let input = raw.trim();
    let path = input
        .strip_prefix(&format!("https://www.{domain}.com"))
        .or_else(|| input.strip_prefix(&format!("https://{domain}.com")))
        .unwrap_or(input);
    if !path.starts_with('/')
        || path.starts_with("//")
        || path.len() > 1024
        || path
            .bytes()
            .any(|b| b.is_ascii_control() || b" \"<>\\^\x60{|}".contains(&b))
    {
        return None;
    }
    for (index, _) in path.match_indices('%') {
        if !path
            .as_bytes()
            .get(index + 1..index + 3)
            .is_some_and(|pair| pair.iter().all(u8::is_ascii_hexdigit))
        {
            return None;
        }
    }
    Some(path.to_owned())
}

fn start_picker(s: &State) -> El {
    let i = s.selected;
    let origin = format!("https://www.{}.com", SITES[i].to_ascii_lowercase());
    let path = start_path(i, &s.path_editor.text);
    let mut page = col()
        .w_full()
        .gap(12.)
        .child(label(format!("Open {} to", SITES[i]), 19., 620., ink()))
        .child(landing(s))
        .child(label("Custom page", 17., 600., ink()))
        .child(
            label(
                format!("Enter a path or paste a link from {origin}."),
                15.,
                470.,
                sub(),
            )
            .w_full()
            .wrap(),
        )
        .child(
            rune::text_input(&s.path_editor, TextStyle::new(16., 480.))
                .key("start-path")
                .label("Custom page path or link")
                .placeholder(if i == 2 { "/r/Android/" } else { "/page" }, sub())
                .w_full()
                .h(56.)
                .padding(14.)
                .radius(16.)
                .border(1., pine())
                .fill(surface())
                .color(ink())
                .on_edit(|s: &mut State| &mut s.path_editor),
        );
    if path.is_none() && !s.path_editor.text.is_empty() {
        page = page.child(
            label(
                "Use a path starting with / or an HTTPS link on this site.",
                14.,
                540.,
                error(),
            )
            .w_full()
            .wrap(),
        );
    }
    let mut save = row()
        .w_full()
        .h(50.)
        .center()
        .radius(25.)
        .fill(if path.is_some() { pine() } else { soft() });
    if let Some(path) = path {
        save = tap(save, "save-path", "Save custom page")
            .on_press(move |s: &mut State, tx: &mut rune::Tx| {
                tx.blur();
                s.filters[i].start_path.clone_from(&path);
                s.page = s.previous_page;
                s.save();
            })
            .child(label("Save custom page", 16., 600., on_accent()));
    } else {
        save = save.child(label("Save custom page", 16., 600., sub()));
    }
    page.child(save).child(
        label(
            "Saved on this device. Avoid links containing sign-in codes. Your filters still apply.",
            14.,
            450.,
            sub(),
        )
        .w_full()
        .wrap(),
    )
}

fn landing(s: &State) -> El {
    let i = s.selected;
    let choices = DEST[i];
    let selected = if i == 8 && s.filters[i].landing == HOME {
        0
    } else {
        s.filters[i].landing
    };
    let button = |k: usize| {
        choice(
            format!("landing-{k}"),
            if k == HOME { "Home" } else { choices[k] },
            selected == k && s.filters[i].start_path.is_empty(),
        )
        .on_press(move |s: &mut State, tx: &mut rune::Tx| {
            s.filters[i].landing = k;
            if k == HOME {
                s.filters[i].feed = false;
            }
            s.filters[i].start_path.clear();
            if s.page == 11 {
                tx.blur();
                s.page = s.previous_page;
            }
            s.save();
        })
    };
    if i == 8 {
        row()
            .w_full()
            .gap(5.)
            .children((0..choices.len()).map(button))
    } else if choices.len() == 4 {
        col()
            .w_full()
            .gap(5.)
            .child(row().w_full().child(button(HOME)))
            .child(row().w_full().gap(5.).child(button(0)).child(button(1)))
            .child(row().w_full().gap(5.).child(button(2)).child(button(3)))
    } else {
        col()
            .w_full()
            .gap(5.)
            .child(row().w_full().gap(5.).child(button(HOME)).child(button(0)))
            .child(row().w_full().gap(5.).child(button(1)).child(button(2)))
    }
}
fn preset_options(f: &crate::Options, k: usize) -> crate::Options {
    let mut next = crate::Options::default();
    next.landing = f.landing;
    next.background_play = f.background_play;
    next.auto_pip = f.auto_pip;
    next.start_path.clone_from(&f.start_path);
    next.website_colors = f.website_colors;
    next.reader = f.reader;
    next.muted = f.muted.clone();
    next.custom = f.custom.clone();
    if k == 0 {
        next.feed = true;
        next.stories = true;
        next.counts = true;
        next.autoplay = true;
        next.advanced = ["suggestions", "badges", "no_loop", "clean_links"]
            .into_iter()
            .map(String::from)
            .collect();
    } else if k == 1 {
        next.feed = false;
        next.short = false;
        next.autoplay = true;
    }
    next
}
fn preset(s: &mut State, k: usize) {
    s.filters[s.selected] = preset_options(&s.filters[s.selected], k);
    s.save()
}
fn detail(page: usize, key: &str, name: &str, count: usize) -> El {
    tap(group(0, 1).h(58.).px(16.).gap(8.).fill(mint()), key, name)
        .on_press(move |s: &mut State, tx: &mut rune::Tx| {
            tx.blur();
            if page == 7 {
                s.advanced_origin = s.page;
            } else {
                s.previous_page = s.page;
            }
            s.page = page;
        })
        .child(label(name, 16., 600., ink()).grow(1.).shrink().wrap())
        .child(label(count.to_string(), 16., 600., pine()))
        .child(line(CHEVRON_RIGHT, pine()))
}
fn search_field(s: &State) -> El {
    let mut field = row()
        .w_full()
        .h(52.)
        .pl(16.)
        .radius(26.)
        .fill(surface())
        .border(1., soft())
        .center_y()
        .child(line(SEARCH, sub()))
        .child(
            rune::text_input(&s.filter_query, TextStyle::new(16., 480.))
                .key("filter-search")
                .label(format!("Search {} filters", SITES[s.selected]))
                .placeholder("Search filters", sub())
                .color(ink())
                .grow(1.)
                .shrink()
                .h(50.)
                .padding(12.)
                .on_edit(|s: &mut State| &mut s.filter_query)
                .on_input_change(|s: &mut State, tx| {
                    tx.scroll_to_instant(format!("page-{}", s.page), 0., 0.);
                })
                .on_submit(|_: &mut State, tx| tx.blur()),
        );
    if !s.filter_query.text.is_empty() {
        field = field.child(
            tap(
                el().size(48., 48.).center().radius(24.),
                "clear-search",
                "Clear search",
            )
            .on_press(clear_search)
            .child(line(X, ink())),
        );
    }
    field
}

// Both the normal view and search bind directly to the same option.
enum Binding {
    Standard(usize, bool, fn(&mut crate::Options)),
    Advanced(&'static str),
}
struct Filter {
    name: &'static str,
    aliases: &'static str,
    binding: Binding,
}
type Section = (&'static str, Vec<Filter>);

fn matches_filter(query: &str, heading: &str, name: &str, aliases: &str) -> bool {
    if query.is_empty() {
        return true;
    }
    let terms = format!("{name} {heading} {aliases}").to_ascii_lowercase();
    let multi = query.split_whitespace().nth(1).is_some();
    query.split_whitespace().all(|word| {
        multi
            && matches!(
                word,
                "disable" | "remove" | "hide" | "block" | "stop" | "turn" | "off"
            )
            || terms.contains(word)
    })
}

fn switch_group(s: &State, heading: &str, rows: Vec<Filter>) -> El {
    let site = s.selected;
    let count = rows.len();
    let mut panel = col().w_full().gap(8.);
    if !heading.is_empty() {
        panel = panel.child(label(heading, 17., 640., pine()).w_full().wrap());
    }
    panel.child(
        col()
            .w_full()
            .gap(4.)
            .children(rows.into_iter().enumerate().map(|(i, filter)| {
                let (key, on) = match filter.binding {
                    Binding::Standard(id, on, _) => (format!("filter-{site}-{id}"), on),
                    Binding::Advanced(key) => (
                        format!("advanced-{key}"),
                        s.filters[site].advanced.contains(key),
                    ),
                };
                let name = filter.name;
                group(i, count)
                    .px(16.)
                    .gap(10.)
                    .h(62.)
                    .key(key.clone())
                    .label(name)
                    .role("switch")
                    .hit()
                    .checked(on)
                    .focusable(true)
                    .hover(ink().alpha(0.05))
                    .on_press(move |s: &mut State| {
                        let options = &mut s.filters[site];
                        match filter.binding {
                            Binding::Standard(_, _, toggle) => toggle(options),
                            Binding::Advanced(key) => {
                                if !options.advanced.remove(key) {
                                    options.advanced.insert(key.into());
                                }
                            }
                        }
                        s.save();
                    })
                    .child(label(name, 16., 540., ink()).grow(1.).shrink().wrap())
                    .child(knob(format!("knob-{key}"), on))
            })),
    )
}

fn knob(key: String, on: bool) -> El {
    el().size(52., 32.)
        .radius(16.)
        .fill(if on { pine() } else { soft() })
        .child(
            el().key(key)
                .motion(motion::SNAPPY)
                .size(24., 24.)
                .radius(12.)
                .fill(if on { on_accent() } else { sub() })
                .absolute(if on { 24. } else { 4. }, 4.),
        )
}

#[derive(serde::Deserialize)]
struct ControlGroup {
    title: String,
    items: Vec<ControlItem>,
}
#[derive(serde::Deserialize)]
struct ControlItem {
    key: String,
    label: String,
}
type Catalog = std::collections::BTreeMap<String, Vec<ControlGroup>>;

fn site_groups(site: usize) -> &'static [ControlGroup] {
    static CONTROLS: std::sync::OnceLock<Catalog> = std::sync::OnceLock::new();
    CONTROLS
        .get_or_init(|| {
            serde_json::from_str(include_str!("controls.json"))
                .expect("invalid embedded controls.json")
        })
        .get(SITES[site])
        .map(Vec::as_slice)
        .unwrap_or_default()
}
fn advanced_sections(i: usize) -> Vec<Section> {
    let mut sections = Vec::new();
    let mut add = |heading: &'static str, rows: &[(&'static str, &'static str)]| {
        let items = rows
            .iter()
            .map(|&(key, name)| Filter {
                name,
                aliases: match key {
                    "suggestions" => "suggested recommendations recommended",
                    "hide_images" => "photos pictures",
                    "badges" => "alerts",
                    "mute" => "silent audio sound",
                    "clean_links" => "url trackers",
                    "sponsored_market" => "sponsored",
                    "youtube_join" => "join",
                    "youtube_merch" => "merchandise shopping",
                    _ => "",
                },
                binding: Binding::Advanced(key),
            })
            .collect();
        sections.push((heading, items));
    };
    if i == 3 {
        add(
            "Reels",
            &[
                ("reels_rows", "Hide Reels in feed"),
                ("reels_tab", "Hide Reels tab"),
                ("reels_badge", "Hide Reels badge"),
            ],
        );
        add(
            "Tabs to hide",
            &[
                ("watch_tab", "Watch"),
                ("marketplace_tab", "Marketplace"),
                ("groups_tab", "Groups"),
                ("gaming_tab", "Gaming"),
                ("friends_tab", "Friends"),
                ("notifications_tab", "Notifications"),
            ],
        );
        add(
            "Facebook suggestions to hide",
            &[
                ("memories", "Memories"),
                ("people", "People you may know"),
                ("suggested_groups", "Suggested groups"),
                ("suggested_pages", "Suggested pages"),
                ("surveys", "Polls and surveys"),
                ("birthdays", "Birthdays"),
                ("sponsored_market", "Marketplace ads"),
            ],
        );
        add(
            "Facebook controls to hide",
            &[
                ("composer", "Post composer"),
                ("contacts", "Chat sidebar"),
                ("share", "Share buttons"),
                ("reactions", "Reaction buttons"),
                ("comments_box", "Comment box"),
            ],
        );
    }

    for group in site_groups(i) {
        let switches: Vec<_> = group
            .items
            .iter()
            .map(|v| (v.key.as_str(), v.label.as_str()))
            .collect();
        add(&group.title, &switches);
    }
    if i >= 8 {
        add(
            "Chats",
            &[
                ("suggestions", "Hide suggested chats"),
                ("badges", "Hide notification badges"),
                ("clean_links", "Clean tracking from links"),
            ],
        );
        add(
            "Media",
            &[
                ("mute", "Start videos muted"),
                ("no_loop", "Stop video loops"),
                ("hide_images", "Hide images"),
                ("hide_video", "Hide videos"),
            ],
        );
        return sections;
    }
    add(
        "Discovery",
        &[
            ("suggestions", "Hide suggestions"),
            ("badges", "Hide notification badges"),
            ("live", "Hide live streams"),
            ("shopping", "Hide shopping promotions"),
        ],
    );
    add(
        "Media",
        &[
            ("mute", "Start videos muted"),
            ("no_loop", "Stop video loops"),
            ("hide_images", "Hide post images"),
            ("hide_video", "Hide videos"),
        ],
    );
    add(
        "Actions",
        &[
            ("confirm_like", "Confirm likes"),
            ("confirm_follow", "Confirm follows"),
            ("clean_links", "Clean tracking from links"),
        ],
    );
    sections
}
fn timer(s: &State) -> El {
    col()
        .w_full()
        .gap(12.)
        .child(title("Timer for all spaces"))
        .child(segments(&[0, 5, 10, 15, 30], s.minutes, false))
        .child(
            label(
                if s.minutes == 0 {
                    "The browser stays open until you close it."
                } else {
                    "The browser closes when time runs out."
                },
                15.,
                430.,
                sub(),
            )
            .w_full()
            .wrap(),
        )
}
fn standard_sections(s: &State, android: bool) -> Vec<Section> {
    let site = s.selected;
    let f = &s.filters[site];
    let short = [
        "Block Reels",
        "Block Shorts",
        "Hide video posts",
        "Block Reels",
        "Hide video pins",
        "Hide video posts",
        "Block video clips",
        "Hide video posts",
        "",
    ][site];
    let stories = [
        "Hide stories",
        "Hide related videos",
        "Hide suggested groups",
        "Hide stories",
        "Hide Idea Pins",
        "Hide trending topics",
        "Hide stories",
        "Hide Radar",
        "Hide stories",
    ][site];
    macro_rules! switch {
        ($field:ident, $name:expr, $id:expr, $aliases:expr) => {
            Filter {
                name: $name,
                aliases: $aliases,
                binding: Binding::Standard($id, f.$field, |options| {
                    options.$field = !options.$field
                }),
            }
        };
    }
    let mut adblock = vec![switch!(
        ads,
        if android {
            "Adblock"
        } else {
            "Hide sponsored posts"
        },
        3,
        "adblock ads sponsored posts promotions advertisements tracking"
    )];
    if android && f.ads {
        adblock.push(switch!(
            cosmetic,
            "Cosmetic filtering",
            11,
            "adblock ads elements"
        ));
    }
    let mut sections = vec![
        ("", vec![switch!(paused, "Pause all filters", 10, "resume")]),
        ("", adblock),
    ];
    let autoplay = switch!(autoplay, "Stop autoplay", 7, "auto play");
    let compact = switch!(compact, "Shrink media", 9, "compact small");
    let gray = switch!(
        gray,
        "Grayscale",
        2,
        "grey greyscale black white monochrome"
    );
    let stories = switch!(
        stories,
        stories,
        6,
        match site {
            0 | 3 | 6 | 8 => "story",
            1 => "recommendations suggested",
            _ => "",
        }
    );
    if site == 8 {
        sections.push((
            "Chats and media",
            vec![
                stories,
                switch!(nav, "Hide discovery links", 8, "navigation"),
                autoplay,
                compact,
                gray,
            ],
        ));
    } else {
        sections.push((
            "Feeds and video",
            vec![
                switch!(
                    short,
                    short,
                    0,
                    match site {
                        0 | 1 | 3 | 6 => "short videos clips",
                        _ => "",
                    }
                ),
                switch!(feed, "Hide home feed", 1, "timeline"),
                stories,
                autoplay,
            ],
        ));
        sections.push((
            "Posts and reactions",
            vec![
                switch!(comments, "Hide comments", 4, "replies"),
                switch!(
                    counts,
                    "Hide engagement counts",
                    5,
                    "likes views votes shares"
                ),
            ],
        ));
        sections.push((
            "Appearance",
            vec![
                switch!(nav, "Hide navigation", 8, "tabs menu"),
                compact,
                gray,
            ],
        ));
    }
    if android && site == 1 {
        sections.push((
            "Playback",
            vec![
                switch!(
                    auto_pip,
                    "Picture-in-picture on Home",
                    12,
                    "pip picture in picture"
                ),
                switch!(background_play, "Play in background", 13, "audio"),
            ],
        ));
    }
    sections
}

fn filters(s: &State) -> El {
    let site = s.selected;
    let f = &s.filters[site];
    let query = s.filter_query.text.trim().to_ascii_lowercase();
    let searching = !query.is_empty();
    let mut sections = Vec::new();
    let mut panel = col().w_full().gap(12.);
    if s.page == 7 && !searching {
        panel = panel.child(label(SITES[site], 22., 630., ink()));
    }
    if f.paused {
        panel = panel.child(
            label(
                "Filters paused. Resume to apply changes.",
                15.,
                560.,
                pine(),
            )
            .w_full()
            .wrap(),
        );
    }
    let heading = |t: &str| label(t, 16., 650., pine());
    if searching || s.page != 7 {
        let mut standard = standard_sections(s, cfg!(target_os = "android"));
        if !searching {
            for (heading, items) in standard.drain(..2) {
                panel = panel.child(switch_group(s, heading, items));
            }
            panel = panel.child(detail(7, "advanced", "Advanced filters", f.advanced.len()));
            panel = site_preferences(s, panel);
        }
        sections.extend(standard);
    }
    if searching || s.page == 7 {
        sections.extend(advanced_sections(site));
    }

    let mut found = false;
    let needs_adblock = cfg!(target_os = "android")
        && !f.ads
        && searching
        && matches_filter(&query, "", "Cosmetic filtering", "elements");
    for (heading, mut items) in sections {
        items.retain(|item| {
            let matches = matches_filter(&query, heading, item.name, item.aliases);
            found |= matches;
            matches
                || (f.paused && matches!(item.binding, Binding::Standard(10, _, _)))
                || (needs_adblock && matches!(item.binding, Binding::Standard(3, _, _)))
        });
        if !items.is_empty() {
            panel = panel.child(switch_group(s, heading, items));
        }
    }
    if needs_adblock {
        found = true;
        panel = panel.child(
            label(
                "Turn on Adblock to use cosmetic filtering.",
                15.,
                500.,
                sub(),
            )
            .w_full()
            .wrap(),
        );
    }
    if searching || s.page != 7 {
        for (page, key, name, aliases, value) in [
            (
                6,
                "mute-list",
                "Muted words and accounts",
                "keyword phrases",
                &f.muted,
            ),
            (
                5,
                "custom",
                "Custom rules",
                "css selector adblock",
                &f.custom,
            ),
        ] {
            if (page != 6 || site != 8) && matches_filter(&query, "", name, aliases) {
                found = true;
                let count = value.lines().filter(|x| !x.trim().is_empty()).count();
                panel = panel.child(detail(page, key, name, count));
            }
        }
    }
    if !searching && s.page == 3 {
        panel = panel.child(timer(s));
    }
    if searching || s.page != 7 {
        if matches_filter(&query, "", "Playback speed", "video") {
            found = true;
            panel =
                panel
                    .child(heading("Playback speed"))
                    .child(row().w_full().gap(4.).children(
                        [75, 100, 125, 150, 200].into_iter().map(|v| {
                            choice(
                                format!("speed-{v}"),
                                &format!("{}×", v as f32 / 100.),
                                f.speed == v,
                            )
                            .on_press(move |s: &mut State| {
                                s.filters[site].speed = v;
                                s.save();
                            })
                        }),
                    ));
        }
        if matches_filter(&query, "", "Apply a preset", "focus lighter reset") {
            found = true;
            panel = panel.child(heading("Apply a preset"))
                .child(label("Presets replace switches and playback speed. Your start page, muted words and rules stay the same.", 14.,450.,sub()).w_full().wrap())
                .child(row().w_full().gap(5.).children(["Focus","Lighter","Reset"].into_iter().enumerate().map(|(k,name)|{
                    choice(format!("preset-{k}"),name,*f==preset_options(f,k)).on_press(move|s:&mut State|preset(s,k))
                })));
        }
    }
    if searching && !found {
        panel = panel.child(
            label(
                "No matching filters. Try a different word.",
                16.,
                500.,
                sub(),
            )
            .key("no-filters")
            .w_full()
            .wrap(),
        );
    }
    panel
}

fn site_preferences(s: &State, panel: El) -> El {
    let site = s.selected;
    let f = &s.filters[site];
    let heading = |t: &str| label(t, 16., 650., pine());
    let panel = panel.child(heading("Open to")).child(landing(s)).child(
        tap(
            row()
                .w_full()
                .h(48.)
                .px(14.)
                .center_y()
                .radius(18.)
                .fill(soft()),
            "edit-destination",
            "Set custom page",
        )
        .on_press(move |s: &mut State| edit_start(s, site))
        .child(
            label(
                if f.start_path.is_empty() {
                    "Custom page"
                } else {
                    &f.start_path
                },
                15.,
                540.,
                ink(),
            )
            .single_line()
            .truncate_fade()
            .grow(1.)
            .shrink(),
        )
        .child(line(CHEVRON_RIGHT, pine())),
    );
    #[cfg(target_os = "android")]
    let panel =
        if site < 8 {
            panel
                .child(heading("Feed layout"))
                .child(
                    row().w_full().gap(5.).children(
                        ["Website", "Reader"]
                            .into_iter()
                            .enumerate()
                            .map(|(i, name)| {
                                let reader = i == 1;
                                choice(format!("layout-{i}"), name, f.reader == reader).on_press(
                                    move |s: &mut State| {
                                        s.filters[site].reader = reader;
                                        s.save();
                                    },
                                )
                            }),
                    ),
                )
                .child(
                    label("Reader simplifies posts and media.", 14., 450., sub())
                        .w_full()
                        .wrap(),
                )
        } else {
            panel
        };
    #[cfg(target_os = "android")]
    let panel = panel.child(heading("Website colors")).child(
        row().w_full().gap(5.).children(
            ["Follow app", "Force dark", "Original"]
                .into_iter()
                .enumerate()
                .map(|(mode, name)| {
                    choice(format!("colors-{mode}"), name, f.website_colors == mode).on_press(
                        move |s: &mut State| {
                            s.filters[site].website_colors = mode;
                            s.save();
                        },
                    )
                }),
        ),
    );
    panel
}
fn custom(s: &State, pad: f32, keyboard: bool) -> El {
    let i = s.selected;
    let mut page = col()
        .w_full()
        .grow(1.)
        .shrink()
        .px(pad)
        .py(12.)
        .gap(10.)
        .child(header(s));
    let muted = s.page == 6;
    if !keyboard {
        page=page.child(label(format!("{} - Saved automatically",SITES[i]),16.,600.,pine()))
        .child(label(if muted {"Enter one word, phrase or @account per line to hide matching posts."} else if cfg!(target_os="android"){
            "One CSS selector or Adblock rule per line. Try ||example.com^ to block a domain or ##.sponsor to hide a page element."
        }else{"Enter one CSS selector per line to hide matching elements."},15.,450.,sub()).w_full().wrap());
    }
    if !s.error.is_empty() {
        page = page.child(label(&s.error, 14., 550., error()).w_full().wrap());
    }
    page.child(
        rune::text_input(
            if muted {
                &s.muted_editors[i]
            } else {
                &s.editors[i]
            },
            TextStyle::new(16., 450.).lh(23.),
        )
        .key(if muted {
            format!("muted-{i}")
        } else {
            format!("rules-{i}")
        })
        .label(if muted { "Muted words" } else { "Custom rules" })
        .placeholder(if muted { "@account" } else { ".suggested-post" }, sub())
        .return_inserts_newline(true)
        .color(ink())
        .w_full()
        .grow(1.)
        .shrink()
        .padding(16.)
        .radius(18.)
        .fill(surface())
        .border(1., pine())
        .on_edit(move |s: &mut State| {
            if muted {
                &mut s.muted_editors[i]
            } else {
                &mut s.editors[i]
            }
        })
        .on_input_change(move |s: &mut State, _: &mut rune::Tx| {
            if muted {
                s.filters[i].muted = s.muted_editors[i].text.clone()
            } else {
                s.filters[i].custom = s.editors[i].text.clone();
            }
            s.save();
        }),
    )
}
fn visibility(s: &State) -> El {
    col()
        .w_full()
        .gap(12.)
        .child(
            label(
                "Hidden spaces disappear from Home and Activity. Their time still counts toward your goal.",
                15.,
                480.,
                sub(),
            )
            .w_full()
            .wrap(),
        )
        .child(
            col()
                .w_full()
                .gap(4.)
                .children(SITES.iter().enumerate().map(|(i, &name)| {
                    let shown = !s.hidden_spaces.contains(name);
                    group(i, SITES.len())
                        .h(64.)
                        .px(16.)
                        .gap(12.)
                        .key(format!("visible-{i}"))
                        .role("switch")
                        .checked(shown)
                        .hit()
                        .focusable(true)
                        .label(format!("Show {name} on Home"))
                        .on_press(move |s: &mut State| {
                            if !s.hidden_spaces.remove(name) {
                                s.hidden_spaces.insert(name.to_owned());
                            }
                            s.save();
                        })
                        .child(logo(i))
                        .child(label(name, 17., 580., ink()).grow(1.))
                        .child(knob(format!("show-{i}"), shown))
                })),
        )
}

fn appearance(s: &State, dark: bool) -> El {
    let mut page = col().w_full().gap(4.);
    for (i, (theme, name)) in Theme::CHOICES.into_iter().enumerate() {
        let colors = theme.palette(dark);
        let selected = s.theme == theme;
        let swatch = el()
            .size(38., 38.)
            .radius(19.)
            .center()
            .fill(Color::srgb(colors.background))
            .border(1., sub())
            .child(
                el().size(22., 22.)
                    .radius(11.)
                    .fill(Color::srgb(colors.accent)),
            );
        let mut option = tap(
            group(i, Theme::CHOICES.len())
                .h(64.)
                .px(14.)
                .gap(12.)
                .fill(if selected { mint() } else { surface() }),
            &format!("theme-{i}"),
            name,
        )
        .role("radio")
        .checked(selected)
        .on_press(move |s: &mut State, tx: &mut rune::Tx| {
            s.theme = theme;
            tx.set_color_scheme(theme.scheme());
            s.applied_theme = Some(theme);
            s.save();
        })
        .child(swatch)
        .child(label(name, 16., 580., ink()).grow(1.).shrink().wrap());
        if selected {
            option = option.child(line(CHECK, pine()));
        }
        page = page.child(option);
    }
    page.child(label("Material You uses your system colors on Android 12 and later. Other devices use the light or dark Impulse palette.",14.,480.,sub()).w_full().wrap())
}

fn filter_summary(s: &State, i: usize) -> String {
    let f = &s.filters[i];
    if f.paused {
        return "Filters paused".into();
    }
    let count = [
        f.ads,
        f.autoplay,
        f.stories,
        f.nav,
        f.compact,
        f.gray,
        i != 8 && f.short,
        i != 8 && f.feed,
        i != 8 && f.comments,
        i != 8 && f.counts,
    ]
    .into_iter()
    .filter(|on| *on)
    .count()
        + f.advanced.len()
        + usize::from(!f.custom.trim().is_empty())
        + usize::from(!f.muted.trim().is_empty());
    match count {
        0 => "No filters enabled".into(),
        1 => "1 filter enabled".into(),
        _ => format!("{count} filters enabled"),
    }
}

fn settings(s: &State) -> El {
    let page = col()
        .w_full()
        .gap(16.)
        .child(
            tap(
                group(0, 1).h(64.).px(16.).gap(8.),
                "appearance",
                "Appearance",
            )
            .on_press(|s: &mut State| s.page = 10)
            .child(label("Appearance", 17., 600., ink()).grow(1.))
            .child(label(s.theme.name(), 14., 500., sub()).shrink().wrap())
            .child(line(CHEVRON_RIGHT, pine())),
        )
        .child(detail(
            9,
            "shown",
            "Shown on Home",
            visible_spaces(s).count(),
        ));
    #[cfg(target_os = "android")]
    let page = page.child(
        tap(
            group(0, 1).h(58.).px(16.),
            "check-updates",
            "Check for updates",
        )
        .on_press(|s: &mut State| {
            let Some((path, _)) = &s.storage else {
                return;
            };
            let tmp = path.with_file_name("check-updates.tmp");
            if std::fs::write(&tmp, b"check")
                .and_then(|_| std::fs::rename(&tmp, path.with_file_name("check-updates")))
                .is_err()
            {
                s.error = "Could not start the update check.".into();
            }
        })
        .child(label("Check for updates", 17., 600., ink()).grow(1.))
        .child(line(CHEVRON_RIGHT, pine())),
    );
    page.child(title("Daily goal"))
        .child(goal_controls(s))
        .child(
            label(
                "Goals reset at midnight and never block access.",
                15.,
                440.,
                sub(),
            )
            .w_full()
            .wrap(),
        )
        .child(title("Filters by space"))
        .child(
            col()
                .w_full()
                .gap(4.)
                .children(SITES.iter().enumerate().map(|(i, &name)| {
                    let summary = filter_summary(s, i);
                    tap(
                        group(i, SITES.len()).h(72.).gap(14.).px(16.),
                        &format!("select-{i}"),
                        &format!("{name} filters, {summary}"),
                    )
                    .on_press(move |s: &mut State| {
                        s.selected = i;
                        s.page = 8;
                    })
                    .child(logo(i))
                    .child(
                        col()
                            .grow(1.)
                            .gap(2.)
                            .child(label(name, 18., 610., ink()))
                            .child(label(summary, 14., 470., sub())),
                    )
                    .child(line(CHEVRON_RIGHT, pine()))
                })),
        )
}
fn session(s: &State) -> El {
    let i = s.selected;
    let running = s.page == 4;
    let panel = col().w_full().gap(16.).child(
        group(0, 1).fill(mint()).child(logo(i)).child(
            col()
                .grow(1.)
                .shrink()
                .gap(2.)
                .child(title(SITES[i]))
                .child(
                    label(destination(s, i), 15., 480., sub())
                        .w_full()
                        .single_line()
                        .truncate_fade(),
                ),
        ),
    );
    let panel = if running {
        let secs = if s.minutes == 0 {
            s.elapsed
        } else {
            (60 * s.minutes).saturating_sub(s.elapsed)
        };
        panel.child(
            col()
                .w_full()
                .center()
                .gap(12.)
                .child(garden(150., 1., 1.))
                .child(label(
                    format!("{}:{:02}", secs / 60, secs % 60),
                    64.,
                    680.,
                    ink(),
                ))
                .child(label(
                    if s.minutes == 0 {
                        "Time elapsed"
                    } else {
                        "Time remaining"
                    },
                    17.,
                    550.,
                    sub(),
                )),
        )
    } else {
        panel.child(filters(s))
    };
    panel
}
fn session_button(s: &State, pad: f32) -> El {
    let i = s.selected;
    let running = s.page == 4;
    let (key, name) = if running {
        ("stop", "End session".to_string())
    } else {
        ("start", format!("Open {}", SITES[i]))
    };
    col().w_full().px(pad).py(10.).child(
        tap(
            el().w_full().h(58.).center().radius(29.).fill(pine()),
            key,
            &name,
        )
        .on_press(move |s: &mut State, tx: &mut rune::Tx| {
            if running {
                s.stop()
            } else {
                tx.blur();
                clear_search(s, tx);
                s.start();
            }
        })
        .child(label(name, 18., 620., on_accent())),
    )
}
fn activity(s: &State) -> El {
    let count = visible_spaces(s).count();
    let max = (*s.week.iter().max().unwrap()).max(1);
    let total = s.today.iter().sum::<u32>();
    let chart = col()
        .w_full()
        .padding(20.)
        .gap(12.)
        .radius(30.)
        .fill(mint())
        .child(label("Last 7 days", 16., 550., ink()))
        .child(label(
            format!("{} min", s.week.iter().sum::<u32>() / 60),
            38.,
            650.,
            ink(),
        ))
        .child(row().w_full().gap(4.).children((0..7).map(|i| {
            let sec = s.week[i];
            let day = Local::now().date_naive() - Duration::days(6 - i as i64);
            col()
                .grow(1.)
                .center()
                .gap(6.)
                .child(label(format!("{}", sec / 60), 13., 600., ink()))
                .child(
                    col()
                        .size(20., 96.)
                        .radius(10.)
                        .fill(ink().alpha(0.08))
                        .child(space())
                        .child(
                            el().w_full()
                                .h(96. * sec as f32 / max as f32)
                                .radius(10.)
                                .fill(if i == 6 { pine() } else { sub() }),
                        ),
                )
                .child(label(day.format("%a").to_string(), 12., 570., ink()))
        })));
    col()
        .w_full()
        .gap(16.)
        .child(chart)
        .child(title("Today"))
        .child(label(
            format!(
                "{} min {} sec across {} {}",
                total / 60,
                total % 60,
                s.visits,
                if s.visits == 1 { "session" } else { "sessions" }
            ),
            16.,
            480.,
            sub(),
        ))
        .child(if count == 0 {
            label(
                "Choose Manage on Home to show spaces here.",
                16.,
                480.,
                sub(),
            )
            .w_full()
            .wrap()
        } else {
            col()
                .w_full()
                .gap(4.)
                .children(visible_spaces(s).enumerate().map(|(position, i)| {
                    let sec = s.today[i];
                    group(position, count)
                        .key(format!("activity-{i}"))
                        .h(66.)
                        .child(logo(i))
                        .child(label(SITES[i], 17., 600., ink()))
                        .child(space())
                        .child(label(
                            format!("{}m {}s", sec / 60, sec % 60),
                            15.,
                            500.,
                            sub(),
                        ))
                }))
        })
}
fn nav(s: &State) -> El {
    let icons = [HOUSE, ACTIVITY, SETTINGS_2];
    row()
        .w_full()
        .h(86.)
        .fill(soft())
        .px(12.)
        .center_y()
        .children(
            ["Home", "Activity", "Settings"]
                .into_iter()
                .enumerate()
                .map(|(i, name)| {
                    let selected = i == s.page;
                    tap(
                        col().grow(1.).center().h(68.).radius(24.).gap(4.),
                        &format!("nav-{i}"),
                        name,
                    )
                    .on_press(move |s: &mut State| s.page = i)
                    .child(
                        el().size(70., 34.)
                            .radius(17.)
                            .center()
                            .fill(if selected { pine() } else { Color::TRANSPARENT })
                            .child(line(icons[i], if selected { on_accent() } else { sub() })),
                    )
                    .child(label(
                        name,
                        14.,
                        if selected { 700. } else { 500. },
                        if selected { ink() } else { sub() },
                    ))
                }),
        )
}
pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    apply(s.theme.palette(cx.system_dark()));
    let [top, right, bottom, left] = cx.safe_area();
    let keyboard = cx.keyboard_inset();
    let width = cx.window_size().0 - left - right;
    let root = col()
        .w_full()
        .h_full()
        .pt(top)
        .pr(right)
        .pl(left)
        .pb(bottom.max(keyboard))
        .fill(bg());
    // Only claim Android Back while there is a page to pop. The browser
    // manages its own WebView history and Home keeps the system gesture.
    let root = if s.back_target().is_none() {
        root
    } else {
        root.key("navigation")
            .on_back_gesture(|s: &mut State, event, tx: &mut rune::Tx| {
                if matches!(event, rune::BackGestureEvent::Committed) {
                    go_back(s, tx);
                }
                true
            })
    };
    let padding = ((width - 560.) / 2.).max(if width < 410. { 14. } else { 22. });
    if matches!(s.page, 5 | 6) {
        return root.child(custom(s, padding, keyboard > 0.));
    }
    let mut body = col().w_full().gap(18.).px(padding).pb(20.);
    let root = if matches!(s.page, 3 | 7..=12) {
        root.child(col().w_full().px(padding).pt(16.).pb(14.).child(header(s)))
    } else {
        body = body.pt(20.).child(header(s));
        root
    };
    let root = if matches!(s.page, 3 | 7 | 8) {
        root.child(col().w_full().px(padding).pb(12.).child(search_field(s)))
    } else {
        root
    };
    if !s.error.is_empty() {
        body = body.child(label(&s.error, 15., 550., error()).w_full().wrap());
    }
    body = body.child(match s.page {
        0 => home(s, width, cx.is_reduced_motion()),
        1 => activity(s),
        2 => settings(s),
        7 | 8 => filters(s),
        3 if !s.filter_query.text.trim().is_empty() => filters(s),
        9 => visibility(s),
        10 => appearance(s, cx.system_dark()),
        11 => start_picker(s),
        12 => goal_picker(s),
        _ => session(s),
    });
    let root = root.child(
        col()
            .w_full()
            .grow(1.)
            .shrink()
            .key(format!("page-{}", s.page))
            .scroll(ScrollSpec {
                stick_bottom: false,
            })
            .child(body),
    );
    if s.page >= 7 || (s.page == 3 && keyboard > 0.) {
        root
    } else if s.page < 3 {
        root.child(nav(s))
    } else {
        root.child(session_button(s, padding))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rune::{Env, Runtime};
    fn mobile(page: usize) -> Runtime<State> {
        let mut state = State::default();
        state.page = page;
        let mut rt = Runtime::new(state, view, (360., 760.), Env::new(false, 2.));
        rt.set_safe_area([32., 0., 24., 0.]);
        rt.frame(0.);
        rt
    }

    #[test]
    fn daily_card_progress_and_goal_boundaries() {
        let (_, text, fraction) = daily_status(30, 120);
        assert_eq!(text, "28 min");
        assert!((fraction * 12. - 11.2).abs() < 0.001);
        assert_eq!(daily_status(30, 1799).1, "1 sec");
        assert_eq!(daily_status(30, 1800).2, 0.);
        assert_eq!(daily_status(30, 1860).1, "1 min");
        assert_eq!(daily_status(30, 1860).0, "Over today's goal");
    }

    #[test]
    fn custom_goal_bounds_and_persistence() {
        for invalid in ["", "0", "1441", "3.5", "-2", "+9", "4294967296"] {
            assert_eq!(goal_minutes(invalid), None);
        }
        assert_eq!(goal_minutes(" 1 "), Some(1));
        assert_eq!(goal_minutes("1440"), Some(1440));
        let mut state = State::default();
        state.minutes = 10;
        set_daily_goal(&mut state, 87);
        let saved = serde_json::to_string(&state).unwrap();
        let loaded: State = serde_json::from_str(&saved).unwrap();
        assert_eq!(loaded.goal, 87);
        assert_eq!(loaded.minutes, 10);
        assert_eq!(daily_status(loaded.goal, 120).1, "85 min");
    }

    #[test]
    fn custom_goal_returns_to_its_source_and_back_discards_edits() {
        for page in [0, 2] {
            let mut rt = mobile(page);
            let press = |rt: &mut Runtime<State>, key: &str| {
                let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
                rt.pointer_down(x, y);
                rt.pointer_up(x, y);
                rt.frame(1. / 60.);
            };
            if page == 0 {
                press(&mut rt, "daily-card");
            }
            press(&mut rt, "custom-goal");
            assert_eq!(rt.state.page, 12);
            rt.state.goal_editor = rune::TextEdit::new("87");
            rt.invalidate();
            rt.frame(1. / 60.);
            press(&mut rt, "save-goal");
            assert_eq!((rt.state.page, rt.state.goal), (page, 87));
            press(&mut rt, "custom-goal");
            rt.state.goal_editor = rune::TextEdit::new("0");
            rt.invalidate();
            rt.frame(1. / 60.);
            assert!(rt.find("save-goal").is_none());
            press(&mut rt, "back");
            assert_eq!((rt.state.page, rt.state.goal), (page, 87));
        }
    }

    #[test]
    fn daily_card_interactions() {
        let mut rt = mobile(0);
        for key in ["daily-card", "minute-45", "daily-activity"] {
            let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
            rt.pointer_down(x, y);
            rt.pointer_up(x, y);
            rt.frame(1. / 60.);
        }
        assert_eq!(rt.state.goal, 45);
        assert_eq!(rt.state.page, 1);
    }

    #[test]
    fn change_destination_from_home_without_launching() {
        let mut rt = mobile(0);
        for key in ["destination-0", "landing-2"] {
            let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
            rt.pointer_down(x, y);
            rt.pointer_up(x, y);
            rt.frame(1. / 60.);
        }
        assert_eq!(rt.state.page, 0);
        assert_eq!(destination(&rt.state, 0), "Search");
        assert!(rt.state.session.is_none());
    }

    #[test]
    fn youtube_pip_is_independent_of_audio_and_presets() {
        let mut options: crate::Options =
            serde_json::from_str(r#"{"background_play":false}"#).unwrap();
        assert!(options.auto_pip);
        assert!(!options.background_play);
        options.auto_pip = false;
        options.background_play = true;
        let saved = serde_json::to_vec(&preset_options(&options, 0)).unwrap();
        let restored: crate::Options = serde_json::from_slice(&saved).unwrap();
        assert!(!restored.auto_pip);
        assert!(restored.background_play);
    }

    #[test]
    fn custom_pages_are_site_relative_and_survive_presets() {
        for raw in [
            "/r/Android/",
            "https://reddit.com/r/Android/",
            "https://www.reddit.com/r/Android/",
        ] {
            assert_eq!(start_path(2, raw).unwrap(), "/r/Android/");
        }
        for raw in [
            "//bad.example",
            "https://www.reddit.com.example.org",
            "https://www.facebook.com/",
            "/a b",
            "/%xy",
            "/\\bad.example",
        ] {
            assert_eq!(start_path(2, raw), None);
        }
        let mut s = State::default();
        s.filters[2].start_path = "/r/Android/".into();
        assert_eq!(preset_options(&s.filters[2], 0).start_path, "/r/Android/");
        let restored: State = serde_json::from_slice(&serde_json::to_vec(&s).unwrap()).unwrap();
        assert_eq!(destination(&restored, 2), "/r/Android/");
    }

    #[test]
    fn system_back_unwinds_details_then_tabs_and_respects_cancel() {
        use rune::BackGestureEvent::{Cancelled, Committed, Started};
        let mut rt = mobile(2);
        for key in ["select-1", "advanced"] {
            let (x, y) = rt.find(key).unwrap();
            rt.pointer_down(x, y);
            rt.pointer_up(x, y);
            rt.frame(1. / 60.);
        }
        assert!(rt.back_gesture(Started {
            touch_y: 180.,
            edge: rune::BackSwipeEdge::Left
        }));
        assert!(rt.back_gesture(Cancelled));
        assert_eq!(rt.state.page, 7);
        for page in [8, 2, 0] {
            assert!(rt.back_gesture(Committed));
            rt.frame(1. / 60.);
            assert_eq!(rt.state.page, page);
        }
        assert!(!rt.back_gesture(Committed));
        for page in [1, 3, 5, 6, 9, 10, 11, 12] {
            let mut rt = mobile(page);
            rt.state.previous_page = 3;
            assert!(rt.back_gesture(Committed));
            assert_eq!(
                rt.state.page,
                match page {
                    1 | 3 => 0,
                    10 => 2,
                    _ => 3,
                }
            );
        }
    }

    #[test]
    fn activity_uses_home_visibility_without_erasing_usage() {
        let mut state = State::default();
        state.page = 1;
        state.today[0] = 93;
        state.hidden_spaces.insert(SITES[0].to_owned());
        let mut rt = Runtime::new(state, view, (360., 760.), Env::new(false, 2.));
        rt.frame(0.);
        assert!(rt.find("activity-0").is_none());
        assert!(rt.find("activity-1").is_some());
        assert_eq!(rt.state.today[0], 93);
    }

    #[test]
    fn hidden_spaces_keep_settings_and_can_be_restored() {
        let mut rt = mobile(9);
        let (x, y) = rt.find("visible-0").unwrap();
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
        let saved = serde_json::to_vec(&rt.state).unwrap();
        let mut state: State = serde_json::from_slice(&saved).unwrap();
        assert_eq!(visible_spaces(&state).next(), Some(1));
        assert!(state.filters[0].ads);
        state.hidden_spaces.clear();
        assert_eq!(visible_spaces(&state).count(), SITES.len());
    }

    #[test]
    fn settings_opens_a_dedicated_site_editor() {
        let mut rt = mobile(2);
        for (key, page) in [
            ("select-1", 8),
            ("advanced", 7),
            ("back", 8),
            ("back", 2),
            ("appearance", 10),
            ("theme-2", 10),
            ("back", 2),
        ] {
            let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
            rt.pointer_down(x, y);
            rt.pointer_up(x, y);
            rt.frame(1. / 60.);
            assert_eq!(rt.state.page, page, "{key}");
        }
        assert_eq!(rt.state.selected, 1);
        assert_eq!(rt.state.theme, Theme::Dark);
    }

    #[test]
    fn launch_stays_above_system_gestures() {
        let rt = mobile(3);
        let (_, y) = rt.find("start").expect("pinned launch");
        assert!((660.0..715.0).contains(&y), "launch y = {y}");
        let (_, back_y) = rt.find("back").expect("back");
        assert!(back_y >= 56.);
    }

    #[test]
    fn rule_editor_fits_above_mobile_keyboard() {
        let mut rt = mobile(5);
        rt.set_keyboard_inset(320.);
        for _ in 0..20 {
            rt.frame(1. / 60.);
        }
        let (x, y) = rt.find("rules-0").expect("editor");
        assert!((105.0..410.0).contains(&y), "editor y = {y}");
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
        assert!(rt.has_focus());
    }

    #[test]
    fn presets_only_replace_filter_controls() {
        let mut state = State::default();
        state.selected = 3;
        let f = &mut state.filters[3];
        f.landing = 3;
        f.website_colors = 2;
        f.reader = true;
        f.paused = true;
        f.custom = ".banner".into();
        f.muted = "@example".into();
        f.speed = 125;
        preset(&mut state, 0);
        assert!(state.filters[3].advanced.contains("clean_links"));
        preset(&mut state, 1);
        assert!(!state.filters[3].short && state.filters[3].autoplay);
        preset(&mut state, 2);
        let expected = crate::Options {
            landing: 3,
            website_colors: 2,
            reader: true,
            custom: ".banner".into(),
            muted: "@example".into(),
            ..Default::default()
        };
        assert_eq!(state.filters[3], expected);
        assert_eq!(state.filters[0], crate::Options::default());
    }

    fn press(rt: &mut Runtime<State>, key: &str) {
        let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
    }

    fn search(rt: &mut Runtime<State>, query: &str) {
        press(rt, "filter-search");
        assert!(rt.has_focus());
        rt.paste(query);
        rt.frame(1. / 60.);
        assert_eq!(rt.state.filter_query.text, query);
    }

    #[test]
    fn search_from_settings_opens_the_selected_site() {
        let mut rt = mobile(2);
        press(&mut rt, "select-1");
        for _ in 0..40 {
            rt.frame(1. / 60.);
        }
        assert_eq!((rt.state.page, rt.state.selected), (8, 1));
        search(&mut rt, "disable shorts");
        press(&mut rt, "filter-1-0");
        assert!(!rt.state.filters[1].short);
        press(&mut rt, "back");
        press(&mut rt, "back");
        assert_eq!(rt.state.page, 2);
    }

    #[test]
    fn search_shorts_toggles_the_saved_youtube_option() {
        let mut rt = mobile(8);
        rt.state.selected = 1;
        rt.frame(1. / 60.);
        search(&mut rt, "shorts");
        rt.set_keyboard_inset(320.);
        for _ in 0..20 {
            rt.frame(1. / 60.);
        }
        assert!(rt.find("advanced").is_none());
        assert!(rt.find("filter-1-1").is_none());
        let (_, y) = rt.find("filter-1-0").unwrap();
        assert!(y < 408., "Shorts switch y={y}");
        press(&mut rt, "filter-1-0");
        assert!(!rt.state.filters[1].short);
        assert!(rt.state.filters[0].short);
        let saved = serde_json::to_vec(&rt.state).unwrap();
        let restored: State = serde_json::from_slice(&saved).unwrap();
        assert!(restored.filter_query.text.is_empty());
        assert!(!restored.filters[1].short);
        press(&mut rt, "clear-search");
        assert!(rt.find("advanced").is_some());
        assert!(rt.find("clear-search").is_none());
        assert!(rt.state.filter_query.text.is_empty());
    }

    #[test]
    fn search_reels_combines_basic_and_advanced_and_back_clears_first() {
        let mut rt = mobile(3);
        rt.state.selected = 3;
        rt.frame(1. / 60.);
        search(&mut rt, "reels");
        assert!(rt.find("advanced-reels_rows").is_some());
        assert!(rt.find("advanced-reels_badge").is_some());
        press(&mut rt, "advanced-reels_tab");
        assert!(rt.state.filters[3].advanced.contains("reels_tab"));
        assert!(rt.state.filters[3].short);
        press(&mut rt, "filter-3-0");
        assert!(!rt.state.filters[3].short);
        assert!(rt.back_gesture(rune::BackGestureEvent::Committed));
        rt.frame(1. / 60.);
        assert_eq!(rt.state.page, 3);
        assert!(rt.state.filter_query.text.is_empty());
        assert!(rt.find("advanced-reels_tab").is_none());
        press(&mut rt, "advanced");
        search(&mut rt, "reels tab");
        assert!(rt.find("filter-3-0").is_none());
        press(&mut rt, "advanced-reels_tab");
        assert!(!rt.state.filters[3].advanced.contains("reels_tab"));
        press(&mut rt, "back");
        assert_eq!(rt.state.page, 7);
        press(&mut rt, "back");
        assert_eq!(rt.state.page, 3);
    }

    #[test]
    fn search_keeps_site_scope_and_editor_navigation() {
        let mut rt = mobile(8);
        search(&mut rt, "shorts");
        assert!(rt.find("no-filters").is_some());
        press(&mut rt, "clear-search");
        press(&mut rt, "advanced");
        search(&mut rt, "css");
        press(&mut rt, "custom");
        assert_eq!(rt.state.page, 5);
        press(&mut rt, "back");
        assert_eq!(rt.state.page, 7);
        assert_eq!(rt.state.filter_query.text, "css");
        press(&mut rt, "back");
        press(&mut rt, "back");
        assert_eq!(rt.state.page, 8);
        search(&mut rt, "sponsored");
        press(&mut rt, "filter-0-3");
        assert!(!rt.state.filters[0].ads);
    }

    #[test]
    fn paused_filters_can_be_resumed_from_search() {
        let mut rt = mobile(8);
        press(&mut rt, "filter-0-10");
        assert!(rt.state.filters[0].paused);
        search(&mut rt, "story");
        press(&mut rt, "filter-0-6");
        assert!(rt.state.filters[0].stories);
        assert!(rt.state.filters[0].paused);
        press(&mut rt, "filter-0-10");
        assert!(!rt.state.filters[0].paused);
        assert!(rt.find("filter-0-10").is_none());
        assert!(rt.state.filters[0].stories);
    }

    #[test]
    fn all_filter_names_are_searchable_and_keys_are_distinct_per_site() {
        let mut s = State::default();
        for site in 0..SITES.len() {
            s.selected = site;
            let mut keys = std::collections::BTreeSet::new();
            for (heading, items) in standard_sections(&s, true)
                .into_iter()
                .chain(advanced_sections(site))
            {
                for item in items {
                    assert!(matches_filter(
                        &item.name.to_ascii_lowercase(),
                        heading,
                        item.name,
                        item.aliases
                    ));
                    let key = match item.binding {
                        Binding::Standard(id, _, _) => format!("filter-{site}-{id}"),
                        Binding::Advanced(key) => format!("advanced-{key}"),
                    };
                    assert!(keys.insert(key.clone()), "{} {key}", SITES[site]);
                }
            }
        }
    }

    #[test]
    fn facebook_reels_controls_are_independent() {
        let mut state = State::default();
        state.page = 7;
        state.selected = 3;
        let mut rt = Runtime::new(state, view, (360., 760.), Env::new(false, 2.));
        rt.frame(0.);
        let (x, y) = rt.find("advanced-reels_rows").unwrap();
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
        let opts = &rt.state.filters[3];
        assert!(opts.advanced.contains("reels_rows"));
        assert!(!opts.advanced.contains("reels_tab"));
        assert!(opts.short);
    }

    #[test]
    fn messenger_offers_only_relevant_controls() {
        let (site, destinations) = (8, 3);
        let mut state = State::default();
        state.selected = site;
        state.page = 3;
        let mut rt = Runtime::new(state, view, (360., 1680.), Env::new(false, 2.));
        rt.frame(0.);
        for i in 0..destinations {
            assert!(rt.find(&format!("landing-{i}")).is_some());
        }
        assert!(rt.find(&format!("landing-{destinations}")).is_none());
        assert!(rt.find("mute-list").is_none());
        assert!(rt.find(&format!("filter-{site}-0")).is_none());
        assert!(rt.find(&format!("filter-{site}-1")).is_none());
        let (x, y) = rt.find("advanced").unwrap();
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
        assert_eq!(rt.state.page, 7);
        assert!(rt.find("advanced-confirm_follow").is_none());
        let key = &site_groups(site)[0].items[0].key;
        let (x, y) = rt.find(&format!("advanced-{key}")).unwrap();
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(1. / 60.);
        assert!(rt.state.filters[site].advanced.contains(key));
    }
    #[test]
    fn each_site_has_named_controls_with_distinct_keys() {
        for i in 0..SITES.len() {
            let groups = site_groups(i);
            assert!(!groups.is_empty(), "{}", SITES[i]);
            let mut keys = std::collections::BTreeSet::new();
            for g in groups {
                assert!(!g.title.trim().is_empty() && !g.items.is_empty());
                for item in &g.items {
                    assert!(!item.label.trim().is_empty());
                    assert!(!item.key.is_empty() && keys.insert(item.key.as_str()));
                }
            }
        }
    }
}
