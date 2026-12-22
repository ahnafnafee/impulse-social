use std::time::{Duration, Instant};

use directories::ProjectDirs;
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use url::Url;
use wry::{NewWindowResponse, WebContext, WebViewBuilder};

// One Chromium build, one Windows desktop. The native UA, the Client Hints
// and the JS navigator/screen reports all derive from the installed WebView2
// runtime version, so an upstream WebView2 update refreshes the fingerprint
// on the next launch instead of leaving a stale, mismatched one behind.
struct DesktopFingerprint {
    chrome_major: u32,
    chrome_full: String,
    edge_full: String,
}

impl DesktopFingerprint {
    fn detect() -> Self {
        wry::webview_version()
            .ok()
            .and_then(|v| Self::from_version(&v))
            .unwrap_or_else(Self::fallback)
    }

    fn from_version(version: &str) -> Option<Self> {
        let mut parts = version.split('.').map(|part| part.parse::<u32>().ok());
        let major = parts.next()??;
        let minor = parts.next()??;
        let build = parts.next()??;
        let patch = parts.next()??;
        Some(Self {
            chrome_major: major,
            chrome_full: format!("{major}.{minor}.{build}.{patch}"),
            edge_full: format!("{major}.{minor}.{build}.{patch}"),
        })
    }

    fn fallback() -> Self {
        Self {
            chrome_major: 131,
            chrome_full: "131.0.6774.70".into(),
            edge_full: "131.0.2903.86".into(),
        }
    }

    fn user_agent(&self) -> String {
        format!(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 \
             (KHTML, like Gecko) Chrome/{} Safari/537.36 Edg/{}",
            self.chrome_full, self.edge_full
        )
    }

    fn profile_json(&self) -> String {
        format!(
            r#"{{"chromeMajor":{},"desktop":true,"brand":"Microsoft Edge","screenWidth":1920,"screenHeight":1080}}"#,
            self.chrome_major
        )
    }
}

struct Site {
    name: &'static str,
    destinations: &'static [&'static str],
    hosts: &'static [&'static str],
}

const SITES: [Site; 9] = [
    Site {
        name: "Instagram",
        destinations: &[
            "https://www.instagram.com/direct/inbox/",
            "https://www.instagram.com/accounts/activity/",
            "https://www.instagram.com/explore/search/",
        ],
        hosts: &[
            "www.instagram.com",
            "instagram.com",
            "accountscenter.instagram.com",
        ],
    },
    Site {
        name: "YouTube",
        destinations: &[
            "https://www.youtube.com/feed/subscriptions",
            "https://www.youtube.com/playlist?list=WL",
            "https://www.youtube.com/feed/history",
        ],
        hosts: &[
            "www.youtube.com",
            "youtube.com",
            "m.youtube.com",
            "accounts.google.com",
            "consent.youtube.com",
            "accounts.youtube.com",
            "consent.google.com",
        ],
    },
    Site {
        name: "Reddit",
        destinations: &[
            "https://www.reddit.com/message/inbox/",
            "https://www.reddit.com/user/me/saved/",
            "https://chat.reddit.com/",
        ],
        hosts: &[
            "www.reddit.com",
            "reddit.com",
            "old.reddit.com",
            "accounts.reddit.com",
            "chat.reddit.com",
        ],
    },
    Site {
        name: "Facebook",
        destinations: &[
            "https://www.facebook.com/messages/",
            "https://www.facebook.com/marketplace/",
            "https://www.facebook.com/events/",
            "https://www.facebook.com/groups/",
        ],
        hosts: &[
            "www.facebook.com",
            "facebook.com",
            "m.facebook.com",
            "accountscenter.facebook.com",
            "www.messenger.com",
            "messenger.com",
        ],
    },
    Site {
        name: "Pinterest",
        destinations: &[
            "https://www.pinterest.com/search/pins/",
            "https://www.pinterest.com/news/",
            "https://www.pinterest.com/messages/",
        ],
        hosts: &["www.pinterest.com", "pinterest.com", "m.pinterest.com"],
    },
    Site {
        name: "Threads",
        destinations: &[
            "https://www.threads.com/search",
            "https://www.threads.com/activity",
            "https://www.threads.com/saved",
        ],
        hosts: &[
            "www.threads.com",
            "threads.com",
            "m.threads.com",
            "www.threads.net",
            "threads.net",
        ],
    },
    Site {
        name: "TikTok",
        destinations: &[
            "https://www.tiktok.com/messages",
            "https://www.tiktok.com/following",
            "https://www.tiktok.com/search",
        ],
        hosts: &[
            "www.tiktok.com",
            "tiktok.com",
            "m.tiktok.com",
            "login.tiktok.com",
        ],
    },
    Site {
        name: "Tumblr",
        destinations: &[
            "https://www.tumblr.com/inbox",
            "https://www.tumblr.com/likes",
            "https://www.tumblr.com/following",
        ],
        hosts: &[
            "www.tumblr.com",
            "tumblr.com",
            "m.tumblr.com",
            "accounts.tumblr.com",
        ],
    },
    Site {
        name: "Messenger",
        destinations: &[
            "https://www.facebook.com/messages/",
            "https://www.facebook.com/messages/requests/",
            "https://www.facebook.com/messages/archived/",
        ],
        hosts: &[
            "www.messenger.com",
            "messenger.com",
            "m.messenger.com",
            "www.facebook.com",
            "m.facebook.com",
            "facebook.com",
            "accountscenter.facebook.com",
        ],
    },
];

impl Site {
    fn accepts(&self, raw: &str) -> bool {
        Url::parse(raw).is_ok_and(|url| {
            url.scheme() == "https"
                && url.username().is_empty()
                && url.password().is_none()
                && url.port().is_none()
                && url
                    .host_str()
                    .is_some_and(|host| self.hosts.contains(&host))
        })
    }
}

pub fn run(site: usize, options: crate::Options, minutes: u32) -> ! {
    let destination = &SITES[site];
    let preset = destination
        .destinations
        .get(options.landing)
        .copied()
        .unwrap_or(destination.destinations[0]);
    let custom = format!(
        "https://www.{}.com{}",
        destination.name.to_ascii_lowercase(),
        options.start_path
    );
    let root = format!("https://{}/", destination.hosts[0]);
    let home = if options.start_path.starts_with('/') && destination.accepts(&custom) {
        custom.as_str()
    } else if options.landing == crate::HOME && destination.name != "Messenger" {
        root.as_str()
    } else {
        preset
    };
    let profile = ProjectDirs::from("", "", "Impulse Social")
        .expect("local application directory")
        .data_local_dir()
        .join("profiles")
        .join(destination.name);
    std::fs::create_dir_all(&profile).expect("create browsing profile");
    let mut context = WebContext::new(Some(profile));
    let events = EventLoop::new();
    let window = WindowBuilder::new()
        .with_title(destination.name)
        .with_inner_size(LogicalSize::new(1120, 800))
        .build(&events)
        .expect("open browsing window");

    let mut options = serde_json::to_value(options).expect("serialize filter preferences");
    options.as_object_mut().unwrap().remove("start_path");
    options["controls"] =
        serde_json::from_str(include_str!("controls.json")).expect("parse embedded filter catalog");
    options["site"] = destination.name.into();
    // A custom page can itself be hidden by filters. Keep the shield exit safe.
    options["home"] = preset.into();
    let fingerprint = DesktopFingerprint::detect();
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_user_agent(fingerprint.user_agent())
        .with_navigation_handler(move |raw| destination.accepts(&raw))
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_download_started_handler(|_, _| false)
        .with_initialization_script(format!("({})({});", include_str!("fingerprint.js"), fingerprint.profile_json()))
        .with_initialization_script(format!("({})({options});", include_str!("filter.js")))
        .with_url(home)
        .build(&window)
        .expect("open WebView2");

    let start = Instant::now();
    let limit = u64::from(minutes) * 60;
    let mut displayed = None;
    events.run(move |event, _, control| {
        // Keep the WebView and its profile alive for the full event loop.
        let _ = (&view, &context);
        let elapsed = start.elapsed().as_secs();
        if (limit != 0 && elapsed >= limit)
            || matches!(
                event,
                Event::WindowEvent {
                    event: WindowEvent::CloseRequested,
                    ..
                }
            )
        {
            *control = ControlFlow::Exit;
            return;
        }
        if displayed != Some(elapsed) {
            displayed = Some(elapsed);
            let (seconds, label) = if limit == 0 {
                (elapsed, "elapsed")
            } else {
                (limit - elapsed, "left")
            };
            let host = view
                .url()
                .ok()
                .and_then(|raw| Url::parse(&raw).ok())
                .and_then(|u| u.host_str().map(str::to_owned))
                .unwrap_or_else(|| destination.name.into());
            window.set_title(&format!(
                "{host}    ·    {}:{:02} {label}    ·    Impulse Social",
                seconds / 60,
                seconds % 60
            ));
        }
        *control = ControlFlow::WaitUntil(start + Duration::from_secs(elapsed + 1));
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn destinations_are_in_scope_and_isolated() {
        for site in &SITES {
            for target in &SITES {
                for url in target.destinations {
                    // Messenger and Facebook share sign-in and messaging redirects.
                    let shared = matches!(
                        (site.name, target.name),
                        ("Messenger", "Facebook") | ("Facebook", "Messenger")
                    );
                    assert_eq!(site.accepts(url), site.name == target.name || shared);
                }
            }
        }
    }

    #[test]
    fn support_alternate_hosts_and_chat_redirects() {
        let threads = &SITES[5];
        assert!(threads.accepts("https://www.threads.net/search"));
        assert!(threads.accepts("https://threads.net/activity"));
        assert!(SITES[8].accepts("https://www.facebook.com/messages/t/42"));
    }

    #[test]
    fn fingerprint_matches_the_user_agent() {
        // The JS Client Hints must claim the same Chromium major as the
        // native UA, or the two fingerprints contradict each other.
        let fingerprint = DesktopFingerprint::from_version("131.0.2903.86").unwrap();
        assert!(fingerprint.user_agent().contains("Chrome/131."));
        assert!(fingerprint.user_agent().contains("Edg/131."));
        assert!(fingerprint.user_agent().contains("Windows NT 10.0"));
        assert!(fingerprint.profile_json().contains(r#""chromeMajor":131"#));
        assert!(fingerprint.profile_json().contains(r#""desktop":true"#));
        assert!(fingerprint.profile_json().contains(r#""brand":"Microsoft Edge""#));
    }

    #[test]
    fn fingerprint_tracks_upstream_runtime_versions() {
        let fingerprint = DesktopFingerprint::from_version("142.0.3595.94").unwrap();
        assert_eq!(fingerprint.chrome_major, 142);
        assert!(fingerprint.user_agent().contains("Chrome/142.0.3595.94"));
        assert!(fingerprint.user_agent().contains("Edg/142.0.3595.94"));
        assert!(fingerprint.profile_json().contains(r#""chromeMajor":142"#));
        assert!(DesktopFingerprint::from_version("131").is_none());
        assert_eq!(DesktopFingerprint::fallback().chrome_major, 131);
    }

    #[test]
    fn block_untrusted_navigation() {
        for raw in [
            "http://www.instagram.com/",
            "https://www.instagram.com.evil.example",
            "https://www.instagram.com@evil.example",
            "https://www.instagram.com:8443",
            "file:///foo",
            "javascript:void(0)",
            "data:text/html,hello",
        ] {
            assert!(!SITES[0].accepts(raw));
        }
    }
}
