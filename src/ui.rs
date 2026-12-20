use crate::{SITES, State};
use chrono::{Duration, Local};
use rune::{
    Color, Cx, El, LineCap::Round, ScrollSpec, Shape, TextStyle, canvas, col, el, row, text,
    tok::motion,
};

fn ink() -> Color {
    Color::srgb(0x123930)
}
fn pine() -> Color {
    Color::srgb(0x006b50)
}
fn sub() -> Color {
    Color::srgb(0x47645b)
}
fn bg() -> Color {
    Color::srgb(0xf4f8f4)
}
fn mint() -> Color {
    Color::srgb(0xc2f1d9)
}
fn soft() -> Color {
    Color::srgb(0xe3efe7)
}
fn sun() -> Color {
    Color::srgb(0xffb634)
}
const DEST: [&str; 4] = ["Direct messages", "Subscriptions", "Messages", "Messages"];
fn label(t: impl Into<String>, sz: f32, w: f32, c: Color) -> El {
    text(t.into()).font(TextStyle::new(sz, w)).color(c)
}
fn space() -> El {
    el().grow(1.)
}
fn tap(e: El, k: &str, title: &str) -> El {
    e.key(k)
        .role("button")
        .label(title)
        .hit()
        .focusable(true)
        .hover(ink().alpha(0.07))
        .press_scale(0.97)
}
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
fn garden(size: f32) -> El {
    let sh=Shape::new()
 .fill_svg("M85 175 Q58 142 19 149 Q42 118 84 141 Q88 93 157 100 Q151 154 85 175",Color{r:0.02956,g:0.30499,b:0.15593,a:1.})
 .fill_svg("M85 171 Q71 97 8 94 Q12 153 85 171",pine())
 .stroke_svg("M84 174 Q67 111 94 66 M82 163 Q98 130 135 113 M81 161 Q55 126 30 113",4.,Round,ink())
 .fill_svg("M14 50 Q30 49 32 29 Q35 49 50 50 Q35 52 32 71 Q30 53 14 50 M141 84 Q150 83 152 72 Q154 83 163 84 Q154 86 152 97 Q150 86 141 84",Color::WHITE)
 .rounded_rect([43.,76.,8.,8.],4.,pine());
    let sh = flower(sh, 95., 56., 52., sun())
        .rounded_rect([65., 26., 60., 60.], 30., Color::srgb(0xffea93))
        .stroke_svg(
            "M83 50 l0 6 M102 47 l0 6 M88 66 Q98 74 105 62",
            4.,
            Round,
            ink(),
        )
        .stroke_svg(
            "M75 62 l4 -1 M110 56 l4 -1",
            4.,
            Round,
            Color::srgb(0xff8053),
        );
    canvas(sh.view_box(170., 180.)).size(size, size * 18. / 17.)
}
fn brand() -> El {
    let sh = flower(Shape::new(), 18., 18., 18., pine()).stroke_svg(
        "M12 18 L16 22 L24 14",
        3.,
        Round,
        Color::WHITE,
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
        .fill(Color::WHITE)
}
fn title(t: &str) -> El {
    label(t, 23., 620., ink())
}
fn header(s: &State) -> El {
    let head = row().w_full().h(48.).gap(10.).center_y();
    if matches!(s.page, 3 | 5) {
        return head
            .child(
                tap(
                    el().size(48., 48.).radius(24.).center().fill(soft()),
                    "back",
                    "Go back",
                )
                .on_press(|s: &mut State, tx: &mut rune::Tx| {
                    tx.blur();
                    s.page = if s.page == 5 { s.previous_page } else { 0 };
                })
                .child(line("M20 12 H4 M11 5 L4 12 L11 19", ink())),
            )
            .child(title(if s.page == 5 {
                "Custom rules"
            } else {
                "Space settings"
            }));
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
fn budget(s: &State, width: f32) -> El {
    let used = s.today.iter().sum::<u32>();
    let remaining = (s.goal * 60).saturating_sub(used);
    let amount = remaining.div_ceil(60);
    let size = (width - 238.).clamp(0., 165.);
    let panel = col()
        .w_full()
        .h(200.)
        .padding(22.)
        .gap(6.)
        .fill(mint())
        .radius(34.);
    let panel = if size >= 64. {
        panel.child(garden(size).pin(None, None, Some(10.), Some(9.)))
    } else {
        panel
    };
    panel
        .child(label("Time left today", 16., 600., ink()))
        .child(label(
            format!("{amount} min"),
            if width < 375. { 42. } else { 54. },
            690.,
            ink(),
        ))
        .child(space())
        .child(row().w(145.).h(10.).gap(3.).children((0..12).map(|i| {
            el().grow(1.)
                .radius(5.)
                .h(10.)
                .fill(if i * (s.goal * 60) < remaining * 12 {
                    pine()
                } else {
                    ink().alpha(0.15)
                })
        })))
        .child(label(
            format!("{} of {} min used", used / 60, s.goal),
            14.,
            500.,
            ink(),
        ))
}
fn home(s: &State, w: f32) -> El {
    col().w_full().gap(18.).child(budget(s,w)).child(title("Your spaces"))
 .child(col().w_full().gap(4.).children((0..4).map(|i|{
 group(i,4).px(12.).gap(6.)
 .child(tap(row().h(72.).px(8.).gap(16.).grow(1.).center_y().radius(20.),&format!("site-{i}"),SITES[i])
 .on_press(move|s:&mut State|{s.selected=i;s.start();})
 .child(logo(i)).child(col().grow(1.).gap(2.).child(label(SITES[i],19.,620.,ink())).child(label(DEST[i],14.,450.,sub()))))
 .child(tap(el().size(48.,48.).center().radius(24.).fill(soft()),&format!("tune-{i}"),&format!("{} filters and timer",SITES[i]))
 .on_press(move|s:&mut State|{s.selected=i;s.page=3;})
 .child(line("M3 7 H14 M20 7 H21 M3 17 H5 M11 17 H21 M14 7a3 3 0 1 1 6 0a3 3 0 1 1 -6 0 M5 17a3 3 0 1 1 6 0a3 3 0 1 1 -6 0",pine())))
 })))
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
                    s.goal = v;
                    s.save()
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
                if on { Color::WHITE } else { ink() },
            ))
        }))
}

fn filters(s: &State) -> El {
    let site = s.selected;
    let f = &s.filters[site];
    let short = [
        "Block Reels",
        "Block Shorts",
        "Hide video posts",
        "Block Reels",
    ][site];
    let stories = [
        "Hide stories",
        "Hide related videos",
        "Hide suggested groups",
        "Hide stories",
    ][site];
    let ads = if cfg!(target_os = "android") {
        "Block ads"
    } else {
        "Hide sponsored posts"
    };
    macro_rules! switch {
        ($field:ident,$name:expr,$id:expr,$index:expr,$count:expr) => {{
            let on = f.$field;
            group($index, $count)
                .px(16.)
                .gap(10.)
                .h(62.)
                .key(format!("filter-{site}-{}", $id))
                .label($name)
                .role("switch")
                .hit()
                .checked(on)
                .focusable(true)
                .hover(ink().alpha(0.05))
                .on_press(move |s: &mut State| {
                    s.filters[site].$field = !on;
                    s.save();
                })
                .child(label($name, 16., 540., ink()).grow(1.).shrink().wrap())
                .child(
                    el().size(52., 32.)
                        .radius(16.)
                        .fill(if on { pine() } else { soft() })
                        .child(
                            el().key(format!("knob-{site}-{}", $id))
                                .motion(motion::SNAPPY)
                                .size(24., 24.)
                                .radius(12.)
                                .fill(if on { Color::WHITE } else { sub() })
                                .absolute(if on { 24. } else { 4. }, 4.),
                        ),
                )
        }};
    }
    let heading = |t: &str| label(t, 16., 650., pine());
    let count = f.custom.lines().filter(|x| !x.trim().is_empty()).count();
    col()
        .w_full()
        .gap(12.)
        .child(heading("Feeds and video"))
        .child(
            col()
                .w_full()
                .gap(4.)
                .child(switch!(short, short, 0, 0, 4))
                .child(switch!(feed, "Hide home feed", 1, 1, 4))
                .child(switch!(stories, stories, 6, 2, 4))
                .child(switch!(autoplay, "Stop autoplay", 7, 3, 4)),
        )
        .child(heading("Posts and reactions"))
        .child(
            col()
                .w_full()
                .gap(4.)
                .child(switch!(ads, ads, 3, 0, 3))
                .child(switch!(comments, "Hide comments", 4, 1, 3))
                .child(switch!(counts, "Hide engagement counts", 5, 2, 3)),
        )
        .child(heading("Appearance"))
        .child(
            col()
                .w_full()
                .gap(4.)
                .child(switch!(nav, "Hide navigation", 8, 0, 3))
                .child(switch!(compact, "Shrink media", 9, 1, 3))
                .child(switch!(gray, "Grayscale", 2, 2, 3)),
        )
        .child(
            tap(
                group(0, 1).h(66.).fill(mint()),
                "custom",
                "Edit custom rules",
            )
            .on_press(|s: &mut State| {
                s.previous_page = s.page;
                s.page = 5;
            })
            .child(label("Custom rules", 17., 600., ink()))
            .child(space())
            .child(label(count.to_string(), 16., 600., pine()))
            .child(line("M9 5 L16 12 L9 19", pine())),
        )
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
    if !keyboard {
        page=page.child(label(format!("{} - Saved automatically",SITES[i]),16.,600.,pine()))
        .child(label(if cfg!(target_os="android"){
            "Enter one CSS selector per line to hide matching elements. With ad blocking on, use ||example.com^ to block a domain."
        }else{"Enter one CSS selector per line to hide matching elements."},15.,450.,sub()).w_full().wrap());
    }
    if !s.error.is_empty() {
        page = page.child(
            label(&s.error, 14., 550., Color::srgb(0xa62616))
                .w_full()
                .wrap(),
        );
    }
    page.child(
        rune::text_input(&s.editors[i], TextStyle::new(16., 450.).lh(23.))
            .key(format!("rules-{i}"))
            .label("Custom rules")
            .placeholder(".suggested-post", sub())
            .return_inserts_newline(true)
            .color(ink())
            .w_full()
            .grow(1.)
            .shrink()
            .padding(16.)
            .radius(18.)
            .fill(Color::WHITE)
            .border(1., pine())
            .on_edit(move |s: &mut State| &mut s.editors[i])
            .on_input_change(move |s: &mut State, _: &mut rune::Tx| {
                s.filters[i].custom = s.editors[i].text.clone();
                s.save();
            }),
    )
}
fn settings(s: &State) -> El {
    col()
        .w_full()
        .gap(18.)
        .child(title("Daily goal"))
        .child(segments(&[15, 30, 45, 60], s.goal, true))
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
        .child(row().w_full().gap(6.).children((0..4).map(|i| {
            tap(
                el().h(64.)
                    .grow(1.)
                    .center()
                    .radius(22.)
                    .fill(if i == s.selected {
                        mint()
                    } else {
                        Color::WHITE
                    }),
                &format!("select-{i}"),
                SITES[i],
            )
            .on_press(move |s: &mut State| s.selected = i)
            .child(logo(i))
        })))
        .child(label(SITES[s.selected], 18., 640., ink()))
        .child(filters(s))
}
fn session(s: &State) -> El {
    let i = s.selected;
    let running = s.page == 4;
    let panel = col().w_full().gap(16.).child(
        group(0, 1).fill(mint()).child(logo(i)).child(
            col()
                .gap(2.)
                .child(title(SITES[i]))
                .child(label(DEST[i], 15., 480., sub())),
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
                .child(garden(150.))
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
        panel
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
            .child(filters(s))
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
        .on_press(move |s: &mut State| if running { s.stop() } else { s.start() })
        .child(label(name, 18., 620., Color::WHITE)),
    )
}
fn activity(s: &State) -> El {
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
        .child(col().w_full().gap(4.).children((0..4).map(|i| {
            let sec = s.today[i];
            group(i, 4)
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
        })))
}
fn nav(s: &State) -> El {
    let icons = [
        "M3 10 L12 3 L21 10 V21 H15 V14 H9 V21 H3 Z",
        "M5 20 V12 M12 20 V4 M19 20 V8",
        "M3 7 H7 M13 7 H21 M3 17 H12 M18 17 H21 M7 7a3 3 0 1 1 6 0a3 3 0 1 1 -6 0 M12 17a3 3 0 1 1 6 0a3 3 0 1 1 -6 0",
    ];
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
                            .child(line(icons[i], if selected { Color::WHITE } else { sub() })),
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
    let padding = ((width - 560.) / 2.).max(if width < 410. { 14. } else { 22. });
    if s.page == 5 {
        return root.child(custom(s, padding, keyboard > 0.));
    }
    let mut body = col().w_full().gap(18.).px(padding).py(20.).child(header(s));
    if !s.error.is_empty() {
        body = body.child(
            label(&s.error, 15., 550., Color::srgb(0xa62616))
                .w_full()
                .wrap(),
        );
    }
    body = body.child(match s.page {
        0 => home(s, width),
        1 => activity(s),
        2 => settings(s),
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
    if s.page < 3 {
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
}
