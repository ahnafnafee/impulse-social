#[cfg(not(target_os = "android"))]
mod browser;
mod theme;
mod ui;

use chrono::{Days, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::{self, File},
    io,
    path::PathBuf,
    time::{Duration, Instant},
};

#[cfg(not(target_os = "android"))]
use std::process::{Child, Command, Stdio};
#[cfg(target_os = "android")]
type Child = PathBuf;

#[cfg(any(target_os = "android", test))]
#[derive(Deserialize)]
struct BrowserResult {
    elapsed: u64,
    ads: Option<bool>,
    reader: Option<bool>,
    short: Option<bool>,
}

// Keep muted phrases and custom rules out of process listings. Closing stdin
// after the write also signals the end of the JSON document to the browser.
#[cfg(not(target_os = "android"))]
fn spawn_with_options(command: &mut Command, options: &Options) -> io::Result<Child> {
    use std::io::Write;
    let bytes = serde_json::to_vec(options)?;
    let mut child = command.stdin(Stdio::piped()).spawn()?;
    let write = child
        .stdin
        .take()
        .ok_or_else(|| io::Error::other("Browser input unavailable"))
        .and_then(|mut pipe| pipe.write_all(&bytes));
    if let Err(error) = write {
        let _ = child.kill();
        let _ = child.wait();
        return Err(error);
    }
    Ok(child)
}

// Existing saved presets use indices 0..3. Reserve the next ID for the site root.
const HOME: usize = 4;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Options {
    pub paused: bool,
    pub website_colors: usize,
    reader: bool,
    pub landing: usize,
    pub start_path: String,
    pub advanced: BTreeSet<String>,
    pub muted: String,
    pub speed: u32,
    background_play: bool,
    auto_pip: bool,
    short: bool,
    feed: bool,
    gray: bool,
    ads: bool,
    cosmetic: bool,
    comments: bool,
    counts: bool,
    stories: bool,
    autoplay: bool,
    nav: bool,
    compact: bool,
    custom: String,
}
impl Default for Options {
    fn default() -> Self {
        Self {
            paused: false,
            website_colors: 0,
            reader: false,
            landing: HOME,
            start_path: String::new(),
            advanced: BTreeSet::new(),
            muted: String::new(),
            speed: 100,
            background_play: true,
            auto_pip: true,
            short: true,
            feed: false,
            gray: false,
            ads: true,
            cosmetic: true,
            comments: false,
            counts: false,
            stories: false,
            autoplay: false,
            nav: false,
            compact: false,
            custom: String::new(),
        }
    }
}

// Site order is part of the saved format. Only the tail has changed between versions.
fn expand_sites<T: Default, E: serde::de::Error>(
    mut entries: Vec<T>,
) -> Result<[T; SITES.len()], E> {
    if matches!(entries.len(), 4 | 8 | 10) {
        entries.resize_with(SITES.len(), T::default);
    }
    entries
        .try_into()
        .map_err(|_| E::custom("Expected four, eight, nine, or ten sites"))
}

fn seconds<'de, D: serde::Deserializer<'de>>(d: D) -> Result<[u32; SITES.len()], D::Error> {
    expand_sites(Vec::<u32>::deserialize(d)?)
}

fn filters<'de, D: serde::Deserializer<'de>>(d: D) -> Result<[Options; SITES.len()], D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Entry {
        Legacy([bool; 3]),
        Current(Options),
    }
    expand_sites(
        Vec::<Entry>::deserialize(d)?
            .into_iter()
            .map(|entry| match entry {
                Entry::Legacy([short, feed, gray]) => Options {
                    short,
                    feed,
                    gray,
                    ..Options::default()
                },
                Entry::Current(o) => o,
            })
            .collect(),
    )
}

fn editors() -> [rune::TextEdit; SITES.len()] {
    std::array::from_fn(|_| rune::TextEdit::new(""))
}

const SITES: [&str; 9] = [
    "Instagram",
    "YouTube",
    "Reddit",
    "Facebook",
    "Pinterest",
    "Threads",
    "TikTok",
    "Tumblr",
    "Messenger",
];

#[derive(Default, Deserialize, Serialize)]
struct Day {
    #[serde(deserialize_with = "seconds")]
    seconds: [u32; SITES.len()],
    visits: u32,
}

#[derive(Deserialize, Serialize)]
struct State {
    #[serde(default)]
    home_defaults: bool,
    goal: u32,
    #[serde(skip)]
    goal_editor: rune::TextEdit,
    #[serde(skip)]
    expanded: bool,
    #[serde(skip)]
    bloom: Option<Instant>,
    #[serde(skip)]
    path_editor: rune::TextEdit,
    #[serde(skip)]
    filter_query: rune::TextEdit,
    #[serde(default)]
    theme: theme::Theme,
    #[serde(skip)]
    applied_theme: Option<theme::Theme>,
    #[serde(default)]
    hidden_spaces: BTreeSet<String>,
    #[serde(deserialize_with = "filters")]
    filters: [Options; SITES.len()],
    #[serde(skip, default = "editors")]
    editors: [rune::TextEdit; SITES.len()],
    #[serde(skip, default = "editors")]
    muted_editors: [rune::TextEdit; SITES.len()],
    #[serde(skip)]
    previous_page: usize,
    #[serde(skip)]
    advanced_origin: usize,
    minutes: u32,
    days: BTreeMap<NaiveDate, Day>,
    #[serde(skip)]
    page: usize,
    #[serde(skip)]
    selected: usize,
    #[serde(skip)]
    today: [u32; SITES.len()],
    #[serde(skip)]
    week: [u32; 7],
    #[serde(skip)]
    visits: u32,
    #[serde(skip)]
    elapsed: u32,
    #[serde(skip)]
    error: String,
    #[serde(skip)]
    date: NaiveDate,
    #[serde(skip)]
    session: Option<(Child, Instant)>,
    #[serde(skip)]
    storage: Option<(PathBuf, File)>,
}

impl Default for State {
    fn default() -> Self {
        Self {
            goal: 30,
            goal_editor: rune::TextEdit::new(""),
            home_defaults: true,
            expanded: false,
            bloom: None,
            path_editor: rune::TextEdit::new(""),
            filter_query: rune::TextEdit::new(""),
            theme: Default::default(),
            applied_theme: None,
            hidden_spaces: BTreeSet::new(),
            filters: Default::default(),
            editors: editors(),
            muted_editors: editors(),
            previous_page: 0,
            advanced_origin: 0,
            minutes: 0,
            days: BTreeMap::new(),
            page: 0,
            selected: 0,
            today: [0; SITES.len()],
            week: [0; 7],
            visits: 0,
            elapsed: 0,
            error: String::new(),
            date: Local::now().date_naive(),
            session: None,
            storage: None,
        }
    }
}

impl State {
    fn back_target(&self) -> Option<usize> {
        match self.page {
            1..=3 => Some(0),
            5..=6 | 9 | 11 | 12 => Some(self.previous_page),
            7 => Some(self.advanced_origin),
            8 | 10 => Some(2),
            _ => None,
        }
    }

    fn migrate_home_defaults(&mut self) {
        if self.home_defaults {
            return;
        }
        for options in &mut self.filters {
            // Old versions saved all settings, including untouched presets.
            // Keep customized spaces intact and only migrate once.
            if *options
                == (Options {
                    landing: 0,
                    feed: options.feed,
                    ..Options::default()
                })
            {
                *options = Options::default();
            }
        }
        self.home_defaults = true;
    }

    fn init() -> Self {
        // Headless scenes and scripts never touch real preferences or sessions.
        #[cfg(not(target_os = "android"))]
        if std::env::args_os().len() > 1 {
            return Self::default();
        }
        Self::load().unwrap_or_else(|e| {
            let mut s = Self::default();
            s.error = format!("Cannot open local data. {e}");
            s
        })
    }

    fn load() -> io::Result<Self> {
        #[cfg(not(target_os = "android"))]
        let dirs = directories::ProjectDirs::from("", "", "Impulse Social")
            .ok_or_else(|| io::Error::other("No local data directory"))?;
        #[cfg(not(target_os = "android"))]
        let dir = dirs.data_local_dir();
        #[cfg(target_os = "android")]
        let dir = &std::env::var_os("IMPULSE_FILES")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("/data/data/org.impulse.social/files"));
        fs::create_dir_all(dir)?;
        let lock = File::create(dir.join("session.lock"))?;
        lock.try_lock()
            .map_err(|_| io::Error::other("Close the other window first."))?;
        let path = dir.join("state.json");
        let mut s: Self = match fs::read(&path) {
            Ok(bytes) => serde_json::from_slice(&bytes)?,
            Err(e) if e.kind() == io::ErrorKind::NotFound => Self::default(),
            Err(e) => return Err(e),
        };
        s.migrate_home_defaults();
        s.editors = std::array::from_fn(|i| rune::TextEdit::new(&s.filters[i].custom));
        s.muted_editors = std::array::from_fn(|i| rune::TextEdit::new(&s.filters[i].muted));
        s.storage = Some((path, lock));
        s.refresh(Local::now().date_naive());
        Ok(s)
    }

    fn refresh(&mut self, date: NaiveDate) {
        self.date = date;
        let first = date - Days::new(6);
        self.days.retain(|d, _| *d >= first && *d <= date);
        self.week = std::array::from_fn(|i| {
            self.days
                .get(&(first + Days::new(i as u64)))
                .map_or(0, |d| d.seconds.iter().sum())
        });
        let day = self.days.entry(date).or_default();
        self.today = day.seconds;
        self.visits = day.visits;
    }

    fn save(&mut self) {
        let Some((path, _)) = &self.storage else {
            return;
        };
        let tmp = path.with_extension("tmp");
        let result = (|| -> io::Result<()> {
            fs::write(&tmp, serde_json::to_vec_pretty(self)?)?;
            fs::rename(tmp, path)
        })();
        if let Err(e) = result {
            self.error = format!("Could not save changes. {e}");
        }
    }

    fn start(&mut self) {
        if self.session.is_some() || self.storage.is_none() {
            return;
        }
        #[cfg(not(target_os = "android"))]
        let result = std::env::current_exe().and_then(|exe| {
            spawn_with_options(
                Command::new(exe)
                    .arg("--session")
                    .arg(self.selected.to_string())
                    .arg(self.minutes.to_string()),
                &self.filters[self.selected],
            )
        });
        #[cfg(target_os = "android")]
        let result = (|| -> io::Result<PathBuf> {
            let dir = self.storage.as_ref().unwrap().0.parent().unwrap();
            let done = dir.join("session.done");
            if done.exists() {
                fs::remove_file(&done)?;
            }
            let request = serde_json::json!({"site":self.selected,"minutes":self.minutes,
                "options":self.filters[self.selected], "palette":theme::current()});
            let tmp = dir.join("session.tmp");
            fs::write(&tmp, serde_json::to_vec(&request)?)?;
            fs::rename(tmp, dir.join("session.json"))?;
            Ok(done)
        })();
        match result {
            Ok(child) => {
                self.error.clear();
                self.session = Some((child, Instant::now()));
                self.elapsed = 0;
                self.page = 4;
                let date = Local::now().date_naive();
                self.days.entry(date).or_default().visits += 1;
                self.refresh(date);
                self.save();
            }
            Err(e) => self.error = format!("Could not start the browser. {e}"),
        }
    }

    fn record(&mut self, seconds: u32) {
        let now = Local::now();
        let delta = seconds.saturating_sub(self.elapsed);
        // Account for sessions crossing local midnight.
        for offset in 1..=delta {
            let date = (now - chrono::Duration::seconds(offset.into())).date_naive();
            self.days.entry(date).or_default().seconds[self.selected] += 1;
        }
        self.elapsed = seconds;
        self.refresh(now.date_naive());
    }

    fn limit(&self) -> u64 {
        if self.minutes == 0 {
            u32::MAX.into()
        } else {
            u64::from(self.minutes) * 60
        }
    }
    fn poll(&mut self) -> bool {
        #[cfg(not(target_os = "android"))]
        let limit = self.limit();
        let Some((child, _start)) = &mut self.session else {
            let today = Local::now().date_naive();
            if self.date == today {
                return false;
            }
            self.refresh(today);
            self.save();
            return true;
        };
        #[cfg(target_os = "android")]
        {
            if !child.exists() {
                return false;
            }
            self.stop();
            true
        }
        #[cfg(not(target_os = "android"))]
        {
            let seconds = _start.elapsed().as_secs().min(limit) as u32;
            let status = child.try_wait();
            if matches!(status, Ok(None)) && u64::from(seconds) < limit {
                if seconds == self.elapsed {
                    return false;
                }
                let checkpoint = self.elapsed / 30 != seconds / 30;
                self.record(seconds);
                if checkpoint {
                    self.save();
                }
                return true;
            }
            if status.is_err() {
                self.error = "Could not check browser status.".into();
            }
            if let Ok(Some(code)) = status
                && !code.success()
            {
                self.error = "Browser stopped unexpectedly. Check WebView2.".into();
            }
            self.stop();
            true
        }
    }
    #[cfg(any(target_os = "android", test))]
    fn apply_browser_result(&mut self, result: BrowserResult) -> u64 {
        if let Some(enabled) = result.ads {
            self.filters[self.selected].ads = enabled;
        }
        if let Some(enabled) = result.reader {
            self.filters[self.selected].reader = enabled;
        }
        // Only Reddit's video-post shortcut currently returns this setting.
        // Other spaces use the same field for Shorts, Reels or clips.
        if SITES[self.selected] == "Reddit"
            && let Some(hidden) = result.short
        {
            self.filters[self.selected].short = hidden;
        }
        result.elapsed
    }
    fn stop(&mut self) {
        if let Some((child, start)) = self.session.take() {
            #[cfg(target_os = "android")]
            {
                let result = fs::read(&child)
                    .ok()
                    .and_then(|v| serde_json::from_slice::<BrowserResult>(&v).ok());
                let seconds = result.map_or_else(
                    || start.elapsed().as_secs(),
                    |v| self.apply_browser_result(v),
                );
                let _ = fs::remove_file(&child);
                let _ = fs::remove_file(child.with_file_name("session.json"));
                self.record(seconds.min(self.limit()) as u32);
            }
            #[cfg(not(target_os = "android"))]
            {
                let mut child = child;
                let _ = child.kill();
                let _ = child.wait();
                self.record(start.elapsed().as_secs().min(self.limit()) as u32);
            }
            self.save();
            self.page = 0;
            self.bloom = Some(Instant::now());
        }
    }
}

impl Drop for State {
    fn drop(&mut self) {
        self.stop()
    }
}

#[cfg(not(target_os = "android"))]
fn main() {
    let args: Vec<_> = std::env::args().collect();
    if let [_, flag, site, minutes] = args.as_slice()
        && flag == "--session"
    {
        if let (Ok(i), Ok(m @ 0..=180)) = (site.parse::<usize>(), minutes.parse())
            && i < SITES.len()
            && let Ok(o) = serde_json::from_reader(io::stdin().lock())
        {
            browser::run(i, o, m);
        }
        std::process::exit(2);
    }
    rune::run(spec());
}

#[cfg(target_os = "android")]
fn start() {
    rune::App::new(spec()).run();
}
#[cfg(target_os = "android")]
rune::android_main!(start);

fn spec() -> rune::AppSpec<State> {
    rune::AppSpec::<State> {
        on_key: Some(|s, k, tx| {
            if k.key != rune::Key::Escape || s.back_target().is_none() {
                return false;
            }
            ui::go_back(s, tx);
            true
        }),
        min_size: Some((360., 540.)),
        fonts: &[include_bytes!("../assets/GoogleSans.ttf")],
        families: ("Google Sans", "ui-monospace"),
        scenes: &[
            ("activity", |s| s.page = 1),
            ("settings", |s| s.page = 2),
            ("session", |s| s.page = 3),
            ("youtube", |s| {
                s.page = 3;
                s.selected = 1;
            }),
            ("messenger", |s| {
                s.page = 3;
                s.selected = 8;
            }),
            ("running", |s| s.page = 4),
            ("custom", |s| s.page = 5),
            ("muted", |s| s.page = 6),
            ("advanced", |s| {
                s.page = 7;
                s.selected = 3;
            }),
        ],
        poll: Some(|s, _, tx| {
            if s.applied_theme != Some(s.theme) {
                tx.set_color_scheme(s.theme.scheme());
                s.applied_theme = Some(s.theme);
            }
            let changed = s.poll();
            if let Some(start) = s.bloom {
                if s.page == 0 && start.elapsed().as_millis() < 850 {
                    tx.wake_after(Duration::from_millis(16));
                    return true;
                }
                s.bloom = None;
                tx.wake_after(Duration::from_millis(500));
                return true;
            }
            tx.wake_after(Duration::from_millis(if s.session.is_some() {
                500
            } else {
                30000
            }));
            changed
        }),
        ..rune::AppSpec::new("Impulse Social", (480., 820.), State::init, ui::view)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reader_is_opt_in_and_persists_only_in_the_selected_space() {
        let mut state = State::default();
        state.selected = 2;
        assert!(!serde_json::from_str::<Options>("{}").unwrap().reader);
        state.apply_browser_result(serde_json::from_str(r#"{"elapsed":7,"reader":true}"#).unwrap());
        state.apply_browser_result(serde_json::from_str(r#"{"elapsed":0}"#).unwrap());
        assert!(state.filters[2].reader);
        assert!(!state.filters[1].reader);
        assert!(state.filters[2].ads);
    }

    #[test]
    fn reddit_video_shortcut_persists_both_choices_only_for_reddit() {
        let mut state = State::default();
        state.selected = 2;
        state.filters[2].reader = true;
        state.filters[2].advanced.insert("reddit_polls".into());
        let mut expected = state.filters.clone();
        for hidden in [false, true] {
            let result = serde_json::json!({"elapsed": 12, "short": hidden});
            assert_eq!(
                state.apply_browser_result(serde_json::from_value(result).unwrap()),
                12
            );
            state.apply_browser_result(serde_json::from_str(r#"{"elapsed":0}"#).unwrap());
            expected[2].short = hidden;
            state = serde_json::from_slice(&serde_json::to_vec(&state).unwrap()).unwrap();
            assert_eq!(state.filters, expected);
            state.selected = 2;
        }
        state.selected = 1;
        state.apply_browser_result(serde_json::from_str(r#"{"elapsed":1,"short":false}"#).unwrap());
        assert_eq!(state.filters, expected);
    }

    #[test]
    fn shield_changes_only_adblock_in_the_active_space() {
        let mut state = State::default();
        state.selected = 2;
        state.filters[2].gray = true;
        let result = serde_json::from_str(r#"{"ads":false,"elapsed":42}"#).unwrap();
        assert_eq!(state.apply_browser_result(result), 42);
        state.apply_browser_result(serde_json::from_str(r#"{"elapsed":0}"#).unwrap());
        assert!(!state.filters[2].ads);
        assert!(state.filters[2].cosmetic && state.filters[2].gray);
        assert!(state.filters[3].ads);
    }

    #[cfg(not(target_os = "android"))]
    #[test]
    fn piped_options_round_trip() {
        let options = Options {
            muted: "quiet\n@name".repeat(6000),
            custom: "aside, .suggestion".into(),
            ..Default::default()
        };
        if std::env::var_os("IMPULSE_TEST_RECEIVER").is_some() {
            let received: Options = serde_json::from_reader(io::stdin().lock()).unwrap();
            assert_eq!(received, options);
            return;
        }
        let mut command = Command::new(std::env::current_exe().unwrap());
        command
            .args(["--exact", "tests::piped_options_round_trip"])
            .env("IMPULSE_TEST_RECEIVER", "1");
        let mut child = spawn_with_options(&mut command, &options).unwrap();
        assert!(child.wait().unwrap().success());
    }

    #[test]
    fn home_defaults_migrate_once_without_overwriting_custom_spaces() {
        let mut state: State = serde_json::from_value(serde_json::json!({
            "goal":30,"minutes":0,"days":{},
            "filters":[{"landing":0,"feed":true},{"landing":1,"feed":true},
                       {"landing":0,"start_path":"/r/example/"},{"landing":0,"advanced":["badges"]}]
        }))
        .unwrap();
        state.migrate_home_defaults();
        assert_eq!(state.filters[0].landing, HOME);
        assert!(!state.filters[0].feed);
        assert_eq!(state.filters[1].landing, 1);
        assert!(state.filters[1].feed);
        assert_eq!(state.filters[2].start_path, "/r/example/");
        assert_eq!(state.filters[3].landing, 0);
        state.filters[0].landing = 0;
        let mut restored: State =
            serde_json::from_value(serde_json::to_value(state).unwrap()).unwrap();
        restored.migrate_home_defaults();
        assert_eq!(restored.filters[0].landing, 0);
    }

    #[test]
    fn old_filter_arrays_preserve_choices_and_load_new_defaults() {
        let saved = serde_json::json!({
            "goal": 45, "minutes": 10, "days": {},
            "filters": [[false,true,true], [true,false,false], [false,false,false], [true,true,false]]
        });
        let state: State = serde_json::from_value(saved).unwrap();
        assert!(!state.filters[0].short);
        assert!(state.filters[0].gray);
        assert!(!state.filters[1].feed);
        assert!(state.filters.iter().all(|o| o.ads && o.custom.is_empty()));
        assert_eq!(state.goal, 45);
    }

    #[test]
    fn four_site_objects_preserve_daily_history_and_expand() {
        let saved = serde_json::json!({
            "goal":30,"minutes":5,
            "days":{"2026-01-05":{"visits":7,"seconds":[43,9,0,12]}},
            "filters":[{"custom":"aside","ads":false},{"short":false},{"nav":true},{"gray":true}]
        });
        let mut s: State = serde_json::from_value(saved).unwrap();
        s.refresh("2026-01-05".parse().unwrap());
        assert_eq!(s.today, [43, 9, 0, 12, 0, 0, 0, 0, 0]);
        assert_eq!(s.visits, 7);
        assert!(!s.filters[0].ads);
        assert_eq!(s.filters[0].custom, "aside");
        assert!(s.filters[3].gray);
        assert_eq!(s.filters[7], Options::default());
        assert_eq!(s.filters[1].speed, 100);
    }

    #[test]
    fn eight_site_state_keeps_advanced_options_and_order() {
        let saved = serde_json::json!({
            "goal": 60, "minutes": 0,
            "days":{"2026-01-05":{"visits":8,"seconds":[43,9,0,12,7,30,2,89]}},
            "filters":[{}, {}, {}, {}, {}, {}, {}, {"advanced":["clean_links"],"muted":"@quiet","speed":125}]
        });
        let mut s: State = serde_json::from_value(saved).unwrap();
        s.refresh("2026-01-05".parse().unwrap());
        assert_eq!(s.today, [43, 9, 0, 12, 7, 30, 2, 89, 0]);
        assert_eq!(s.visits, 8);
        assert!(s.filters[7].advanced.contains("clean_links"));
        assert_eq!(s.filters[7].muted, "@quiet");
        assert_eq!(s.filters[7].speed, 125);
        assert_eq!(SITES[8..], ["Messenger"]);
        assert_eq!(s.filters[8], Options::default());
    }

    #[test]
    fn ten_site_state_keeps_the_first_nine_slots() {
        let saved = serde_json::json!({
            "goal":45, "minutes":5,
            "days":{"2026-01-05":{"visits":4,"seconds":[1,2,3,4,5,6,7,8,9,100]}},
            "filters":[{},{},{},{},{},{},{},{},{"landing":2},{"custom":".obsolete"}]
        });
        let mut s: State = serde_json::from_value(saved).unwrap();
        s.refresh(NaiveDate::from_ymd_opt(2026, 1, 5).unwrap());
        assert_eq!(s.today, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
        assert_eq!(s.week[6], 45);
        assert_eq!(s.visits, 4);
        assert_eq!(s.filters[8].landing, 2);
        assert!(!serde_json::to_string(&s).unwrap().contains(".obsolete"));
    }

    #[test]
    fn rolling_calendar_and_settings_round_trip() {
        let mut s = State::default();
        let today = s.date;
        for offset in 0..8 {
            s.days.insert(
                today - Days::new(offset),
                Day {
                    seconds: [offset as u32, 1, 0, 0, 0, 0, 0, 0, 0],
                    visits: 2,
                },
            );
        }
        s.refresh(today);
        assert_eq!(s.days.len(), 7);
        assert_eq!(s.week, [7, 6, 5, 4, 3, 2, 1]);
        assert_eq!(s.visits, 2);
        s.goal = 45;
        s.filters[1].short = false;
        s.filters[8].paused = true;
        s.filters[8].advanced.insert("related".into());
        s.filters[7].speed = 125;
        s.filters[7].muted = "topics
@username"
            .into();
        s.filters[7].landing = 1;
        s.page = 4;
        let mut restored: State = serde_json::from_slice(&serde_json::to_vec(&s).unwrap()).unwrap();
        restored.refresh(today);
        assert_eq!(restored.week, s.week);
        assert_eq!(restored.filters, s.filters);
        assert_eq!(restored.goal, 45);
        assert_eq!(restored.page, 0);
        restored.refresh(today + Days::new(1));
        assert_eq!(restored.today, [0; SITES.len()]);
        assert_eq!(restored.visits, 0);
        assert_eq!(restored.week, [6, 5, 4, 3, 2, 1, 0]);
    }

    #[test]
    fn elapsed_time_is_counted_once() {
        let mut s = State::default();
        assert_eq!(s.minutes, 0);
        assert!(s.limit() > 24 * 3600);
        s.selected = 2;
        s.record(12);
        s.record(12);
        s.record(37);
        assert_eq!(s.week.iter().sum::<u32>(), 37);
        assert!(
            s.days
                .values()
                .all(|d| d.seconds[0] == 0 && d.seconds[1] == 0 && d.seconds[3] == 0)
        );
    }

    #[test]
    fn navigate_dashboard() {
        let env = rune::Env {
            system_dark: false,
            scale: 1.0,
        };
        let mut rt = rune::Runtime::new(State::default(), ui::view, (480., 820.), env);
        rt.frame(0.);
        for (key, page) in [("nav-1", 1), ("nav-2", 2), ("nav-0", 0), ("tune-0", 3)] {
            let (x, y) = rt.find(key).unwrap_or_else(|| panic!("missing {key}"));
            rt.pointer_down(x, y);
            rt.pointer_up(x, y);
            for _ in 0..40 {
                rt.frame(1. / 60.);
            }
            assert_eq!(rt.state.page, page, "{key}");
        }
        assert!(rt.find("start").is_some());
    }
}
