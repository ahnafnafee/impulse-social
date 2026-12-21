package org.impulse.social

import java.net.URI

internal const val INBOX = "https://www.facebook.com/messages/"

// Only turn known chat routes into web links. Never launch an arbitrary intent
// or take an origin, package or fallback URL from an app link.
internal fun Site.chatUrl(raw: String): String? {
    if (name != "Facebook" && name != "Messenger") return null
    if (raw.startsWith("fb-messenger://") || raw.startsWith("fb-messenger-public://") ||
        (raw.startsWith("intent://") && raw.contains(";package=com.facebook.orca;"))) {
        val id = Regex("^\\w[\\w-]*://(?:thread|user|t)/([0-9]+)(?:[/?#]|$)").find(raw)
        return id?.let { INBOX + "t/" + it.groupValues[1] } ?: INBOX
    }
    if (!accepts(raw)) return null
    val uri = URI(raw)
    val path = uri.rawPath.orEmpty()
    val suffix = when (uri.host) {
        "www.messenger.com", "messenger.com", "m.messenger.com" -> when {
            path.isEmpty() || path == "/" -> ""
            path.startsWith("/t/") || path.startsWith("/e2ee/t/") ||
                path.startsWith("/requests") || path.startsWith("/archived") -> path.drop(1)
            else -> return null
        }
        "facebook.com", "www.facebook.com", "m.facebook.com" -> when {
            path == "/messages" || path == "/messages/" || path == "/messages.php" -> ""
            path.startsWith("/messages/") -> path.removePrefix("/messages/")
            else -> return null
        }
        else -> return null
    }
    return INBOX + suffix + (uri.rawQuery?.let { "?$it" } ?: "") + (uri.rawFragment?.let { "#$it" } ?: "")
}

internal fun desktopAgent(mobile: String): String {
    val chrome = Regex("Chrome/[0-9.]+").find(mobile)?.value ?: "Chrome/130.0.0.0"
    return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) $chrome Safari/537.36"
}

// Mobile Facebook also opens the native Messenger app from buttons without an href.
internal const val FACEBOOK_LINKS = """
if (/^(www\.|m\.)?facebook\.com$/.test(location.hostname) && !location.pathname.startsWith('/messages')) {
    window.addEventListener('click', event => {
        const node = event.target.closest?.('a,button,[role="button"],[role="tab"],[role="link"]');
        if (!node || !event.isTrusted) return;
        const href = node.getAttribute('href') || '';
        let target;
        if (/^\/messages(\/|$|\?)/.test(href)) target = new URL(href, location.origin).href;
        else if (/^https:\/\/(www\.|m\.)?(facebook\.com\/messages(\/|$|\?)|messenger\.com\/)/i.test(href)) target = href;
        else if (/^fb-messenger(-public)?:\/\//i.test(href)) target = href;
        else if ((!href || href === '#' || href.startsWith('intent:')) &&
                 /^(messenger|messages)(,|$)/i.test(node.getAttribute('aria-label') || '')) target = 'https://www.facebook.com/messages/';
        if (!target) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        location.assign(target);
    }, true);
}
"""
