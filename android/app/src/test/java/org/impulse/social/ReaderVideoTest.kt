package org.impulse.social

import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException
import java.net.URI

class ReaderVideoTest {
    private val source = URI("https://v.redd.it/example/HLSPlaylist.m3u8")
    private val embed = URI("https://www.redgifs.com/ifr/example-123")

    @Test fun acceptsOnlyObservedMediaFormatsOnTheSitesOwnCdn() {
        for ((site, url) in listOf(
            "Reddit" to source.toString(),
            "Reddit" to "https://v.redd.it/example/DASHPlaylist.mpd?source=web",
            "Reddit" to "https://packaged-media.redd.it/example/720.mp4?quality=1",
            "Reddit" to "https://preview.redd.it/example.gif?width=480&format=mp4",
            "Instagram" to "https://scontent.cdninstagram.com/movie.mp4",
            "Threads" to "https://scontent.fbcdn.net/movie.mp4",
            "Facebook" to "https://video.fbcdn.net/clip.mp4",
            "Pinterest" to "https://v.pinimg.com/movie.m3u8",
            "TikTok" to "https://v.tiktokcdn-us.com/movie.mp4",
            "Tumblr" to "https://va.media.tumblr.com/movie.webm"
        )) {
            assertEquals(url, readerVideoUrl(site, url)?.toString())
            assertNull(readerVideoUrl("YouTube", url))
        }
        for (url in listOf(null, "", "file:///private/clip.mp4", "content://v.redd.it/source.mp4",
            "http://v.redd.it/movie.mp4", "https://v.redd.it:443/movie.mp4",
            "https://name@v.redd.it/movie.mp4", "https://v.redd.it@elsewhere.invalid/movie.mp4",
            "https://v.redd.it.invalid/movie.mp4", "https://video.fbcdn.net/movie.mp4",
            "https://preview.redd.it/example.gif?format=png", "https://v.redd.it/example/../movie.mp4",
            "https://v.redd.it/example/index.html?name=movie.mp4", "https://v.redd.it/movie.mp4#tag",
            "https://v.redd.it/" + "a".repeat(8192) + ".mp4")) {
            assertNull(readerVideoUrl("Reddit", url))
        }
    }

    @Test fun onlyCanonicalRedditEmbedsAndTheirOwnVideoCanBeOpened() {
        assertEquals(embed, readerEmbedUrl("Reddit", embed.toString()))
        assertNull(readerEmbedUrl("Threads", embed.toString()))
        for (bad in listOf("$embed/", "$embed?other=1", "$embed#next", "$embed%2Fnext",
            "https://www.redgifs.com/watch/example-123", "https://www.redgifs.com/ifr/" + "a".repeat(129),
            "https://www.redgifs.com.invalid/ifr/example-123", "https://user@www.redgifs.com/ifr/example-123")) {
            assertNull(readerEmbedUrl("Reddit", bad))
        }
        assertTrue(readerEmbedAsset("https://assets.redgifs.com/player.js"))
        assertFalse(readerEmbedAsset("https://assets.redgifs.com.invalid/player.js"))
        assertFalse(readerEmbedAsset("https://v.redd.it/example/clip.mp4"))
        val media = "https://thumbs2.redgifs.com/Example-123-mobile.mp4"
        assertEquals(media, readerEmbedVideo(embed, media)?.toString())
        assertNull(readerEmbedVideo(embed, "https://thumbs2.redgifs.com/other.mp4"))
        assertNull(readerEmbedVideo(embed, "https://v.redd.it/example-123.mp4"))
        assertNull(readerEmbedVideo(embed, "blob:https://www.redgifs.com/id"))
    }

    @Test fun mediaRequestsValidateEveryRedirectAndDoNotForwardCredentials() {
        // An application interceptor supplies both responses. No sockets or live media.
        val requests = mutableListOf<Request>()
        val approved = mutableListOf<String>()
        val target = "https://packaged-media.redd.it/example/audio/segment-1.m4s"
        val client = readerHttpClient("Reddit", source) { approved.add(it) }.newBuilder()
            .addInterceptor { chain ->
                val request = chain.request()
                requests.add(request)
                Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
                    .code(if (requests.size == 1) 302 else 200).message("Test")
                    .header("Location", target).body("".toResponseBody()).build()
            }.build()
        val request = Request.Builder().url(source.toString()).header("Cookie", "session=test")
            .header("Authorization", "test").header("Referer", "https://example.invalid/")
            .header("Range", "bytes=100-199").build()
        client.newCall(request).execute().close()
        assertEquals(listOf(source.toString(), target), approved)
        assertEquals(2, requests.size)
        for (next in requests) {
            assertNull(next.header("Cookie"))
            assertNull(next.header("Authorization"))
            // Only the source host's own Referer is added; the page's Referer is not forwarded.
            assertEquals("https://v.redd.it/", next.header("Referer"))
            assertEquals("bytes=100-199", next.header("Range"))
        }
    }

    @Test fun playlistsCannotChangeServiceOrFollowBlockedRedirects() {
        val blocked = "https://v.redd.it/example/tracker.ts"
        for (next in listOf(blocked, "https://other.invalid/movie.mp4", "http://v.redd.it/segment",
            "https://media.redgifs.com/movie.mp4", "https://user@v.redd.it/audio.aac", "file:///tmp/video")) {
            assertFalse(readerStreamAllowed("Reddit", source, next) { it != blocked })
        }
        for (target in listOf(blocked, "https://example.invalid/redirected.mp4")) {
            var calls = 0
            val client = readerHttpClient("Reddit", source) { it != blocked }.newBuilder()
                .addInterceptor { chain ->
                    calls++
                    Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                        .code(302).message("Redirect").header("Location", target)
                        .body("".toResponseBody()).build()
                }.build()
            assertThrows(IOException::class.java) {
                client.newCall(Request.Builder().url(source.toString()).build()).execute().close()
            }
            assertEquals(1, calls)
        }
    }
}
