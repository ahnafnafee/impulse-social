#![cfg(target_os = "windows")]

use std::{
    borrow::Cow,
    fs,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tao::{
    event::Event,
    event_loop::{ControlFlow, EventLoopBuilder},
    platform::{run_return::EventLoopExtRunReturn, windows::EventLoopBuilderExtWindows},
    window::WindowBuilder,
};
use wry::{WebContext, WebViewBuilder, WebViewBuilderExtWindows, http::Response};

const FIXTURE: &str = r#"<!doctype html>
<style>
dialog { width: 800px !important; padding: 80px !important }
button { height: 30px !important; max-height: 30px !important; line-height: 30px !important; padding: 14px !important }
button::before { content: 'site icon' }
</style>
<a id="clip" href="/shorts/123">Short</a>
<a id="regular" href="/watch?v=123">Watch</a>
<aside id="related">Related videos</aside>
<script>
window.addEventListener('load', () => {
    try {
        // :is() tolerates invalid alternatives. Parse each unwrapped selector list strictly
        // so a broken catalog entry fails the test instead of silently losing a filter.
        if (Object.keys(window.fixtureControls).length !== 9) throw Error('missing site controls');
        for (const [site, groups] of Object.entries(window.fixtureControls)) {
            for (const {items} of groups) {
                for (const {key, css} of items) {
                    if (!css) continue;
                    try { document.querySelector(css); }
                    catch (error) { throw Error(site + '/' + key + ': ' + error.message); }
                }
            }
        }
        const hidden = id => getComputedStyle(document.getElementById(id)).display === 'none';
        if (!hidden('clip') || !hidden('related') || hidden('regular')) throw Error('selectors');
        const gray = getComputedStyle(document.documentElement, '::after').backdropFilter;
        if (!gray.includes('grayscale')) throw Error('grayscale');
        const route = path => {
            history.pushState({}, '', path);
            dispatchEvent(new PopStateEvent('popstate'));
            return document.querySelector('dialog[data-impulse]:modal');
        };
        const shield = route('/shorts/123');
        if (!shield?.textContent.includes('Short videos')) throw Error('shield');
        if (shield.offsetWidth > innerWidth - 32) throw Error('shield overflows viewport');
        const button = shield.querySelector('button');
        const range = document.createRange();
        range.selectNodeContents(button);
        const label = range.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        if (box.height < 48 || label.top < box.top || label.bottom > box.bottom ||
            Math.abs(label.top + label.bottom - box.top - box.bottom) > 6 ||
            Math.abs(label.left + label.right - box.left - box.right) > 4) throw Error('shield label misaligned');
        if (route('/feed/subscriptions')) throw Error('shield still visible');
        window.ipc.postMessage('passed');
    } catch (error) { window.ipc.postMessage(String(error)); }
});
</script>"#;

#[test]
fn webview2_filters_local_page() {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let profile = std::env::temp_dir().join(format!("impulse-webview-{nonce}"));
    fs::create_dir(&profile).unwrap();
    let mut result = String::from("WebView2 did not report a result within 20 seconds");
    {
        let mut events = EventLoopBuilder::<String>::with_user_event()
            .with_any_thread(true)
            .build();
        let proxy = events.create_proxy();
        let window = WindowBuilder::new()
            .with_visible(false)
            .build(&events)
            .unwrap();
        let mut context = WebContext::new(Some(profile.clone()));
        let _view = WebViewBuilder::new_with_web_context(&mut context)
            .with_https_scheme(true)
            .with_custom_protocol("fixture".into(), |_, _| {
                Response::builder()
                    .header("Content-Type", "text/html")
                    .body(Cow::Borrowed(FIXTURE.as_bytes()))
                    .unwrap()
            })
            .with_initialization_script(format!(
                "window.fixtureControls = {}; ({})({{site:'YouTube',controls:window.fixtureControls,home:'https://fixture.localhost/feed/subscriptions',short:true,feed:true,stories:true,gray:true}});",
                include_str!("../src/controls.json"),
                include_str!("../src/filter.js")
            ))
            .with_ipc_handler(move |req| {
                let _ = proxy.send_event(req.into_body());
            })
            .with_url("fixture://localhost/feed/subscriptions")
            .build(&window)
            .unwrap();
        let deadline = Instant::now() + Duration::from_secs(20);
        events.run_return(|event, _, control| {
            *control = if let Event::UserEvent(message) = event {
                result = message;
                ControlFlow::Exit
            } else if Instant::now() >= deadline {
                ControlFlow::Exit
            } else {
                ControlFlow::WaitUntil(deadline)
            };
        });
    }
    // The WebView2 browser process can briefly retain file locks after shutdown.
    for _ in 0..30 {
        if fs::remove_dir_all(&profile).is_ok() {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    assert_eq!(result, "passed");
}
