const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const reader = readFileSync(require.resolve("../android/app/src/main/assets/reader.js"), "utf8");

// Use synthetic URLs only. The fixture CSP denies all external requests.
function exercise(read) {
    const check = (value, message) => { if (!value) throw Error(message); };
    const root = "https://www.reddit.com";
    const post = (content, attrs="") =>
        '<shreddit-post permalink="/comments/abc/" '+attrs+'><h1 slot="title">A post</h1>'+content+'</shreddit-post>';
    function scan(html, options={}) {
        if (html) document.body.innerHTML = html;
        return read("Reddit", root+(options.detail?"/comments/abc/":"/"), options)?.items[0];
    }
    const image = n => "https://i.redd.it/frame"+n+".jpg";
    const slides = Array.from({length:22},(_,n) =>
        '<img width="300" height="200" loading="lazy" data-src="'+image(n)+'">').join("");
    const carousel = post('<gallery-carousel></gallery-carousel>');
    document.body.innerHTML = carousel;
    const gallery = document.querySelector("gallery-carousel").attachShadow({mode:"open"});
    gallery.innerHTML = '<img hidden src="'+image(99)+'"><img style="display:none" src="'+image(98)+'">'+slides;
    const result = scan(null,{compact:true});
    check(result.images.length === 20 && result.images.every((url,i)=>url === image(i)), "Ordered shadow carousel");
    check(!scan(null,{hideImages:true}).images.length, "Disabled gallery");
    const mixed = scan(post('<gallery-carousel><ul><li slot="page-1">' +
        '<img width="200" height="160" src="https://preview.redd.it/a.jpeg?width=640">' +
        '<img width="300" height="220" src="https://i.redd.it/a.jpeg"></li>' +
        '<li slot="page-2" style="opacity:0"><img width="200" height="160" data-lazy-srcset="https://preview.redd.it/b.jpeg 640w"></li>' +
        '<li slot="page-3" hidden><img width="200" height="160" src="https://preview.redd.it/hidden.jpeg"></li>' +
        '<li slot="page-4" style="visibility:hidden;display:flex"><img data-lazy-src="https://preview.redd.it/lazy.jpeg"></li>' +
        '<li slot="page-5" style="display:flex"><img style="display:none" data-lazy-src="https://preview.redd.it/hidden.jpeg"></li>' +
        '<li slot="page-6" style="display:flex;visibility:hidden"><img width="300" height="220" src="https://preview.redd.it/c.jpeg"></li>' +
        '</ul></gallery-carousel>', 'post-type="gallery"'));
    check(mixed.images.join(",") === "https://i.redd.it/a.jpeg,https://preview.redd.it/b.jpeg,https://preview.redd.it/lazy.jpeg,https://preview.redd.it/c.jpeg","Reddit slide variants");
    // Actual Reddit slide shape. The background and lightbox share a
    // preview with the normal figure, whose class includes both markers.
    const pages = [1,2,3].map(n =>
        '<li slot="page-'+n+'" style="display:flex;visibility:'+(n===1?"visible":"hidden")+'">' +
        '<img class="post-background-image-filter" style="filter:blur(24px)" width="361" height="393" src="https://preview.redd.it/bg'+n+'.jpeg">' +
        '<figure><img class="non-lightboxed-content media-lightbox-img" width="361" height="393" src="https://preview.redd.it/real'+n+'.jpeg" data-lazy-srcset="https://preview.redd.it/real'+n+'.jpeg 640w"></figure>' +
        '<div hidden><img class="media-lightbox-img" src="https://i.redd.it/full'+n+'.jpeg"></div></li>').join("");
    const live = post('<gallery-carousel device-type="mobile"><ul>'+pages+'</ul></gallery-carousel>', 'post-type="gallery"');
    const photos = scan(live).images;
    check(photos.length === 3 && photos.every((src,i)=>src === "https://preview.redd.it/real"+(i+1)+".jpeg"),"Reddit non-lightboxed figures");
    const spoilers = live.replace("<shreddit-post", "<shreddit-post spoiler")
        .replaceAll('<figure>', '<figure style="filter:blur(13px)">');
    check(scan(spoilers).images.join() === photos.join(),"Spoiler photos use the same unfiltered slides");
    check(!scan(spoilers,{hideImages:true}).images.length,"Spoiler gallery respects hide images");
    check(!scan(spoilers.replace(" spoiler"," spoiler nsfw")).images.length,"NSFW spoiler gallery");
    const previewPhoto = '<img width="320" height="180" class="spoiler blurred" style="filter:blur(8px)" src="https://preview.redd.it/blur.jpg">';
    const spoilerPhoto = post('<shreddit-blurred-container data-blurred="true">' +
        '<span data-testid="spoiler-overlay">Spoiler</span>' + previewPhoto + '</shreddit-blurred-container>',
        'post-type="image" spoiler content-href="'+image(5)+'"');
    check(scan(spoilerPhoto).images[0] === image(5),"Use site-provided original for spoiler photo");
    check(scan(spoilerPhoto,{detail:true}).images[0] === image(5),"Spoiler photo in detail");
    check(scan(spoilerPhoto.replace(' spoiler content-', ' spoiler="false" content-')).images.length === 0,"Generic blur stays covered");
    for (const attr of ["nsfw","data-nsfw=true","over18=true","data-sensitive=true","data-impulse-hidden","hidden"]) {
        check(!scan(spoilerPhoto.replace('<img ', '<img '+attr+' ')).images.length,"Covered photo "+attr);
    }
    check(!scan(spoilerPhoto.replace("spoiler-overlay","nsfw-overlay")).images.length,"Explicit NSFW cover");
    check(!scan(spoilerPhoto.replace("<img ", '<img style="display:none" ')).images.length,"Display-none photo");
    const gifPhoto = post('<shreddit-player gif style="display:block;filter:blur(4px)"></shreddit-player>',
        'post-type="gif" spoiler content-href="https://i.redd.it/anim.gif"');
    check(scan(gifPhoto).images[0] === "https://i.redd.it/anim.gif","Spoiler GIF");
    check(!scan(gifPhoto,{hideImages:true}).images.length,"Hidden spoiler GIF");
    const original = post('<gallery-carousel><li slot="page-1"><a href="'+image(7)+'">'+previewPhoto+
        '</a></li><li slot="page-2"><a href="'+image(8)+'">'+previewPhoto+'</a></li></gallery-carousel>', "spoiler");
    check(scan(original).images.join() === [image(7),image(8)].join(),"Use individual slide originals");
    check(!scan(post('<shreddit-comment>'+previewPhoto+'</shreddit-comment>', "spoiler")).images.length,
        "No spoiler images from other comments");
    check(!scan(live.replace("<gallery-carousel", "<gallery-carousel data-impulse-hidden")).images.length,"Filtered gallery");
    const pin = "https://i.pinimg.com/large/";
    document.body.innerHTML = '<div data-test-id="pin"><a href="/pin/35/">Open</a><h2>Art</h2>' +
        '<img width="320" height="180" data-srcset="'+pin+'one.png 1x, '+pin+'one-big.png 2x">' +
        '<img width="320" height="180" data-lazy-src="'+pin+'two.png"></div>';
    const pins = read("Pinterest","https://www.pinterest.com/",{}).items[0].images;
    check(pins.join(",") === pin+"one.png,"+pin+"two.png","Lazy source gallery");

    const movie = "https://v.redd.it/abc/HLSPlaylist.m3u8";
    const clip = post('<video width="240" height="180"><source src="'+movie+'"></video>');
    check(scan(clip).videoUrl === movie,"Observed stream source");
    check(!scan(clip,{hideVideo:true}).videoUrl && !scan(clip,{hideShorts:true}),"Hidden stream");
    const shadow = "https://packaged-media.redd.it/abc/film.mp4?part=1";
    document.body.innerHTML = post("<shreddit-player></shreddit-player>");
    document.querySelector("shreddit-player").attachShadow({mode:"open"}).innerHTML =
        '<video width="240" height="180" src="'+shadow+'"></video>';
    check(scan(null,{detail:true}).videoUrl === shadow, "Shadow video fallback");
    const preview = "https://preview.redd.it/loop.gif?format=mp4";
    check(scan(post('<shreddit-player gif style="display:block" src="'+preview+'"></shreddit-player>'),
        {hideShorts:true})?.videoUrl === preview, "Video-backed GIF");
    check(!scan(post('<video width="240" height="180" src="https://v.redd.it.example.org/clip.mp4"></video>')).videoUrl, "Wrong host");
    const embed = "https://www.redgifs.com/ifr/fixture123";
    const poster = "https://thumbs2.redgifs.com/fixture123.jpg";
    const provider = post('<iframe data-src="https://m.redgifs.com/ifr/Fixture123?ref=share"></iframe>' +
        '<img width="240" height="180" src="'+poster+'">','post-type="video"');
    const item = scan(provider,{hideShorts:true});
    check(item?.gif && item.video && item.embedUrl === embed && item.poster === poster, "Embed plus still");
    for (const opts of [{hideImages:true},{hideVideo:true}]) {
        const hidden = scan(provider,opts);
        check(!hidden?.embedUrl && !hidden?.videoUrl && !hidden?.images.length,"Filtered embed");
    }
    const link = post('<a href="https://www.redgifs.com/watch/Fixture123/">View media</a>');
    check(scan(link).embedUrl === embed,"Canonical watch URL");
    for (const invalid of ["http://www.redgifs.com/ifr/fixture123","https://redgifs.com.evil.invalid/ifr/fixture123",
        "https://user@redgifs.com/ifr/fixture123","https://redgifs.com/ifr/abc/extra","https://redgifs.com/watch/a%2Fb"]) {
        check(!scan(post('<iframe data-src="'+invalid+'"></iframe>')).embedUrl,"Invalid embed "+invalid);
    }
    const unrevealed = post('<iframe data-src="'+embed+'"></iframe>',"nsfw");
    check(!scan(unrevealed).embedUrl, "Unrevealed content");
    const shown = post('<iframe data-revealed="true" data-src="'+embed+'"></iframe>',"nsfw");
    check(scan(shown).embedUrl === embed, "Site-confirmed reveal");
    check(!scan(shown.replace("<iframe",'<iframe style="filter:blur(5px)"')).embedUrl,"Active blur");
    check(!scan(shown.replace("<iframe",'<div data-testid="nsfw-overlay">Covered</div><iframe')).embedUrl,"Active cover");
    check(!scan(post('<iframe hidden data-src="'+embed+'"></iframe>','content-href="'+embed+'"')).embedUrl,"Hidden iframe");
    check(!scan(post('<shreddit-comment><a href="'+embed+'">Reply</a></shreddit-comment>')).embedUrl,"Embedded comment");
}

browserTest("Reader preserves ordered slides and limits video and GIF sources to visible approved media", `
    let location;
    const scan = (${reader});
    (${exercise})((site,url,options) => {
        location = new URL(url);
        return scan(site,false,false,!!options.hideShorts,options);
    });
`);
