const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const reader = readFileSync(require.resolve("../android/app/src/main/assets/reader.js"), "utf8");

// Run the WebView adapter unchanged against offline documents. Only the page URL
// is supplied by the fixture. Reuse the DOM when a player or replies arrive late.
function exercise(read) {
    const failures = [];
    function check(value, message) {
        if (!value) failures.push(message);
    }
    function page(site, url, html) {
        document.body.innerHTML = html;
        return (options = {}) => read(site, url, options);
    }

    const yt = "https://m.youtube.com";
    const watch = yt + "/watch?v=wXy-123_456";
    const list = page("YouTube", yt + "/results?search_query=trails", `
      <div id="player-container-id" hidden><video></video></div>
      <ytm-search><ytm-section-list-renderer><lazy-list><ytm-item-section-renderer><lazy-list>
        <ytm-video-with-context-renderer>
          <ytm-media-item>
            <a class="media-item-thumbnail-container" href="/watch?v=wXy-123_456&amp;list=PL123&amp;t=45">
              <img width="240" height="135" data-src="https://i.ytimg.com/vi/wXy-123_456/hqdefault.jpg">
            </a>
            <h3 class="media-item-headline">Coastal trails</h3>
            <span class="media-item-byline">Trail club</span>
            <ytm-thumbnail-overlay-time-status-renderer>9:45</ytm-thumbnail-overlay-time-status-renderer>
          </ytm-media-item>
        </ytm-video-with-context-renderer>
        <ytm-shorts-lockup-view-model-v2><a href="/shorts/short123">
          <span class="shortsLockupViewModelHostOutsideMetadataTitle">A short walk</span>
        </a></ytm-shorts-lockup-view-model-v2>
        <ytm-media-item data-impulse-hidden><a href="/watch?v=hidden"><h3>Hidden</h3></a></ytm-media-item>
        <ytm-media-item><a href="https://other.invalid/watch?v=wrong"><h3>External</h3></a></ytm-media-item>
      </lazy-list></ytm-item-section-renderer></lazy-list></ytm-section-list-renderer></ytm-search>`);
    const results = list({hideShorts:true, hideHome:true})?.items;
    check(results?.length === 1 && results[0].url === watch && results[0].title === "Coastal trails" &&
        results[0].author === "Trail club" && results[0].images.length === 1 &&
        results[0].duration === "9:45", "Mobile YouTube results");
    check(list()?.items.length === 2, "Shorts opt-in");
    check(!list({hideImages:true})?.items.some(item => item.images.length), "Hidden thumbnails");

    const player = `
        <div id="player-container-id" class="player-container sticky-player">
          <div id="player" class="player-api player-size">
            <div id="movie_player" class="html5-video-player"><div class="html5-video-container"></div></div>
          </div>
        </div>`;
    const film = '<video id="film" class="video-stream html5-main-video"></video>';
    const detail = page("YouTube", watch + "&feature=share", player + `
        <ytm-watch-metadata-renderer>
          <h1>Coastal trails</h1>
          <ytm-video-owner-renderer><a href="/@trail">Trail club</a></ytm-video-owner-renderer>
        </ytm-watch-metadata-renderer>
        <ytm-watch-next-secondary-results-renderer>
          <ytm-media-item><video></video><h3>Unrelated</h3><a href="/watch?v=other">Next</a></ytm-media-item>
        </ytm-watch-next-secondary-results-renderer>`);
    const selected = {detail:true, target:watch};
    const pending = detail(selected);
    check(pending?.items[0]?.video && !pending.player, "YouTube metadata before the player mounts");
    document.querySelector(".html5-video-container").innerHTML = film;
    const video = detail(selected);
    check(video?.player && video.items[0]?.title === "Coastal trails" &&
        video.items[0].author === "Trail club" &&
        document.querySelector("video[data-impulse-reader-video]")?.id === "film", "Detached YouTube player and metadata");
    document.body.insertAdjacentHTML("beforeend", `
        <ytm-comment-view-model><a class="comment-title">Cal</a>
          <span class="comment-text">Beautiful coast</span></ytm-comment-view-model>`);
    check(detail({...selected, more:true})?.comments[0]?.body === "Beautiful coast", "Late YouTube comments");
    const filtered = detail({...selected, hideVideo:true, hideComments:true});
    check(filtered && !filtered.player && !filtered.comments.length &&
        !document.querySelector("[data-impulse-reader-video]"), "Hidden YouTube video and comments");
    check(!detail({detail:true, target:"/watch?v=other"}), "Wrong YouTube watch ID");
    document.querySelector("#movie_player").setAttribute("video-id", "other");
    check(!detail(selected)?.player, "Stale YouTube player from another video");
    document.querySelector("#movie_player").removeAttribute("video-id");
    document.querySelector("ytm-watch-metadata-renderer").setAttribute("video-id", "other");
    check(!detail(selected)?.items.length, "Stale YouTube metadata from another video");
    document.querySelector("ytm-watch-metadata-renderer").removeAttribute("video-id");
    document.querySelector("#movie_player").insertAdjacentHTML("afterbegin", '<div class="ytp-error">Sign in to view</div>');
    check(!detail(selected), "YouTube sign-in gate");
    const modern = page("YouTube", watch, player + `
        <ytm-watch class="ambient-topbar rounded-edges">
          <div class="watch-below-the-player"><ytm-single-column-watch-next-results-renderer>
            <ytm-slim-video-metadata-section-renderer>
              <yt-video-metadata-view-model><div class="ytVideoMetadataViewModelContent">
                <h2 class="ytVideoMetadataViewModelTitle">Coastal trails</h2>
                <a href="/@trail" class="slim-owner-icon-and-title">Trail club</a>
                <p class="slim-video-information-description">A walk along the coast.</p>
              </div></yt-video-metadata-view-model>
            </ytm-slim-video-metadata-section-renderer>
            <ytm-watch-next-feed-renderer>
              <ytm-compact-video-renderer><video></video><h3>Next episode</h3></ytm-compact-video-renderer>
            </ytm-watch-next-feed-renderer>
          </ytm-single-column-watch-next-results-renderer></div>
        </ytm-watch>`);
    document.querySelector(".html5-video-container").innerHTML = film;
    const mobile = modern(selected);
    check(mobile?.items[0]?.title === "Coastal trails" && mobile.player &&
        mobile.items[0].author === "Trail club" && mobile.items[0].summary === "A walk along the coast." &&
        document.querySelector("video[data-impulse-reader-video]")?.id === "film", "YouTube mobile watch with recommendations");
    document.querySelector("ytm-watch").insertAdjacentHTML("afterbegin", `
        <div class="player-size player-placeholder"><div class="player-error-overlay">
          <div class="error-screen-interstitial">
            <yt-interstitial-view-model class="interstitialViewModelHost interstitialViewModelErrorScreen">
              Sign in to confirm you're not a bot
            </yt-interstitial-view-model>
          </div>
        </div></div>`);
    check(!modern(selected), "Mobile YouTube challenge");
    check(page("YouTube", yt + "/", "<ytm-message-renderer>Try searching to get started</ytm-message-renderer>")()?.emptyResults,
        "YouTube empty home");
    check(!page("YouTube", yt + "/", "<main></main>")()?.emptyResults, "YouTube loading state");

    const fb = "https://m.facebook.com";
    const post = fb + "/story.php?story_fbid=9876543210987654321";
    const story = `<div data-mcomponent="MContainer" data-post-id="9876543210987654321">
        <div data-mcomponent="TextArea">A garden in winter</div>
        <img width="320" height="180" src="https://scontent.fbcdn.net/winter.jpg">
      </div>`;
    const other = `<article><a href="/posts/42">Today</a><p>Another post</p>
        <div data-commentid="10"><div dir="auto">Wrong comment</div></div></article>`;
    const feed = page("Facebook", fb + "/", story + `
        <article><a href="/groups/123/?multi_permalinks=456&amp;ref=share">Today</a><p>Community garden</p></article>
        <div role="log"><article><a href="/posts/43">Chat</a><p>Private</p></article></div>
        <article><a href="/posts/44">Today</a><span aria-label="Sponsored">Paid</span><p>Ad</p></article>
        <article data-impulse-muted><a href="/posts/45">Today</a><p>Muted</p></article>`);
    const stories = feed()?.items;
    check(stories?.length === 2 && stories[0].url === post && stories[0].images.length === 1 &&
        stories[1].url === fb + "/groups/123/posts/456/", "Facebook post IDs, ads and chat boundaries");
    const permalink = page("Facebook", fb + "/posts/9876543210987654321", other + story);
    const target = {detail:true, target:post};
    const direct = permalink(target);
    check(direct?.items[0]?.title === "A garden in winter" && !direct.comments.length, "Facebook detail isolated from sibling posts");
    document.querySelector("[data-post-id]").insertAdjacentHTML("beforeend", `
        <div data-commentid="12"><strong><a>Jo</a></strong><div dir="auto">Just planted</div></div>`);
    const updated = permalink({...target, more:true});
    check(updated?.comments.length === 1 && updated.comments[0].body === "Just planted", "Late Facebook comments");
    const textOnly = permalink({...target, hideImages:true, hideComments:true});
    check(textOnly?.items[0]?.images.length === 0 && !textOnly.comments.length, "Facebook media and comment filters");
    check(!permalink({detail:true, target:"/posts/42"}), "Wrong Facebook permalink");
    check(!page("Facebook", post, other)(target)?.items.length, "Unrelated Facebook card on requested page");
    check(!page("Facebook", fb + "/messages/t/1", story)(), "Facebook messages route");

    const reddit = "https://www.reddit.com";
    const search = page("Reddit", reddit + "/search/?q=trails", `
      <main id="main-content">
        <search-telemetry-tracker><div data-testid="search-post-with-content-preview">
          <search-telemetry-tracker><h2 class="m-0">
            <a class="absolute inset-0" data-testid="post-title" aria-label="Trail map"
              href="/r/walking/comments/abc/trail_map/?ref=search">Trail map</a>
          </h2></search-telemetry-tracker>
          <div data-testid="sdui-post-unit">
            <a href="/r/walking/">r/walking</a>
            <a data-testid="post-title-text" href="/r/walking/comments/abc/trail_map/">Trail map</a>
            <a href="/r/walking/comments/abc/trail_map/">A map of the loop</a>
            <a href="/r/walking/comments/abc/trail_map/"><faceplate-img data-testid="search_post_thumbnail"
              alt="Trail map" style="display:block;width:120px;height:120px"
              src="https://preview.redd.it/map.jpg"></faceplate-img></a>
          </div>
        </div></search-telemetry-tracker>
        <div><a href="/r/hiking/comments/def/good_routes/">Good routes</a></div>
        <a href="/r/hiking/">Community</a>
        <a href="https://external.invalid/comments/bad/">Wrong origin</a>
        <div data-impulse-hidden><a href="/comments/hidden/">Hidden</a></div>
        <aside><a href="/comments/aside/">Suggested</a></aside>
      </main>`);
    const posts = search({hideHome:true})?.items;
    check(posts?.length === 2 && posts[0].url === reddit + "/r/walking/comments/abc/trail_map/" &&
        posts[0].title === "Trail map" && posts[0].author === "r/walking" && posts[0].images.length === 1 &&
        posts[1].title === "Good routes", "Reddit linked titles and community");
    check(!search({hideImages:true})?.items.some(item => item.images.length), "Reddit hidden search thumbnails");
    const opened = page("Reddit", reddit + "/r/walking/comments/abc/current_slug/", `
      <shreddit-post permalink="/comments/abc/"><h1 slot="title">Trail map</h1>
        <img width="600" height="400" src="https://i.redd.it/map.jpg"></shreddit-post>
      <shreddit-comment author="Ren"><p slot="comment">The loop is open</p></shreddit-comment>`);
    const result = opened({detail:true, target:posts?.[0]?.url});
    check(result?.items[0]?.images[0] === "https://i.redd.it/map.jpg" &&
        result.comments[0]?.body === "The loop is open", "Opening a Reddit result after slug redirect");
    check(!opened({detail:true, target:"/comments/def/"}), "Wrong Reddit detail ID");
    const subreddit = reddit + "/r/walking/search/?q=empty&restrict_sr=1";
    check(page("Reddit", subreddit, '<main><h2>No results for empty</h2></main>')()?.emptyResults, "Empty subreddit search");
    check(!page("Reddit", subreddit, '<main><input type="password"></main>')(), "Reddit login prompt");

    if (failures.length) throw Error(failures.join(", "));
}

browserTest("Reader handles mobile YouTube and Facebook posts and Reddit search", `
    let location;
    const read = (${reader});
    (${exercise})((site, url, options) => {
        location = new URL(url);
        return read(site, !!options.more, !!options.hideHome, !!options.hideShorts, options);
    });
`);
