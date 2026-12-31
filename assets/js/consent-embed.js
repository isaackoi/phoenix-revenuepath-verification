/* Phoenix consent-gated embed loader.
 *
 * The generator emits YouTube embeddings as click-to-load facades (see
 * build_youtube_embed_markdown): no third-party frame, and no third-party
 * request, exists in the initial HTML.  This loader performs the only injection
 * point, and only on a press the visitor made: after consent on a site that
 * ships the gate, directly on a site that ships none.
 *
 * The curated video-media section reaches the same door through its poster
 * anchors, so a poster click is gated exactly like a facade click and the
 * section ships no activation script of its own.
 *
 * The storage key and the event names are injected by the Stage 3 generator
 * from measurement_config, so this asset carries no key literal of its own and
 * cannot drift to a rival spelling.  The consent flags and the origin
 * parameter name are injected from stage3_video_media for the same reason:
 * this asset spells no consent flag of its own, and the frame it builds starts
 * muted.  The host boundary below reads that module's provider table -- the
 * same prefixes the emitter validated -- so every allowlisted provider loads
 * and nothing off-list does.
 *
 * Activation is a network request the visitor cannot see fail.  A third-party
 * frame whose request dies in transit reports nothing the page can trust, so
 * every activation carries a bounded deadline and a state the stylesheet renders:
 * a refused attempt gives back the play affordance it took and names itself, and
 * the next press is a retry.  No press of play may end in an empty box.
 */
(function () {
  "use strict";
  var STORAGE_KEY = "phoenix-consent-v1";
  var GRANTED_EVENT = "phoenix-consent-granted";
  var REQUEST_EVENT = "phoenix-consent-request";
  var EMBED_QUERY = "?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1";
  // Per-provider consent flags for facades that carry a bare prefix URL (the
  // article embeds).  A facade that already carries the builder's query (the
  // curated video-media include) is left untouched apart from the click-time
  // origin append below, so no activated src ever gains a second "?".
  var EMBED_QUERIES = {
    youtube: "?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1",
    vimeo: "?autoplay=1&muted=1&playsinline=1&dnt=1"
  };
  var ORIGIN_PARAM = "origin";
  // Whether this site ships the consent gate. The generator knows at emit time
  // and spells it here, so the loader never infers a ceremony from its own
  // presence. The curated video-media section ships its posters on every site,
  // including one with no analytics, no ads and no affiliate loader, and the
  // `granted` flag this handler waits on is written only by the gate's Accept
  // button. A gateless site therefore has nothing to wait for: the visitor's
  // press is the whole request, and it activates. Treating a missing gate as
  // "still denied" would leave every poster on such a site a control that can
  // never fire, which is the failure this flag exists to refuse.
  var GATE_PRESENT = "true" === "true";
  var FACADE_SELECTOR = "[data-phoenix-embed]";
  var PLAY_ATTR = "data-phoenix-embed-play";
  var LOADED_ATTR = "data-phoenix-embed-loaded";
  var STATE_ATTR = "data-phoenix-embed-state";
  var POSTER_CLASS = "video-media-poster";
  var EMBED_CLASS = "video-media-embed";
  var SRC_ATTR = "data-embed-src";
  var TITLE_ATTR = "data-video-title";
  var pending = [];

  // How long an activated frame gets to answer before the visitor is handed the
  // gesture back. Measured against the player, not the page: a reachable YouTube
  // origin paints well inside this, and a request that is never going to be
  // answered is the only thing that reaches it.
  var ACTIVATION_DEADLINE_MS = 10000;

  function consentGranted() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "granted";
    } catch (err) {
      return false;
    }
  }

  function consentSatisfied() {
    // A gate on the page is asked; a gate that was never shipped cannot answer.
    return !GATE_PRESENT || consentGranted();
  }

  function hasClass(node, name) {
    var spelled = " " + (node.getAttribute("class") || "") + " ";
    return spelled.indexOf(" " + name + " ") !== -1;
  }

  function facadeFrom(node) {
    while (node && node !== document) {
      if (node.getAttribute && node.getAttribute("data-phoenix-embed")) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function posterFrom(node) {
    while (node && node !== document) {
      if (node.getAttribute && hasClass(node, POSTER_CLASS)) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function providerOf(src) {
    // Only an allowlisted provider prefix is ever injected, whatever a page
    // (or a later mutation pass) puts in the attribute.  These literals are
    // stage3_video_media.PROVIDER_EMBED_PREFIX verbatim -- the prefixes the
    // emitter validated -- and the check stays anchored at the start of the
    // string, never a substring search, so an off-list host cannot be smuggled
    // in behind an allowlisted one.
    if (src.indexOf("https://www.youtube-nocookie.com/embed/") === 0) {
      return "youtube";
    }
    if (src.indexOf("https://player.vimeo.com/video/") === 0) {
      return "vimeo";
    }
    return "";
  }

  function activationSrc(provider, src) {
    // The consent flags arrive from the same builder that produced ``src``, so
    // the activated player starts muted; unmuting is a second gesture, on the
    // player's own control.  A facade that already carries the builder's query
    // (the curated include) keeps it and gains only the click-time origin; a
    // bare prefix URL (the article embeds) gains its provider's flags here.
    // Either way the activated src carries exactly one "?" and no duplicated
    // key, and the page origin is appended under the parameter name the
    // builder publishes, because only the running page knows it.
    var activatedSrc = src;
    if (activatedSrc.indexOf("?") === -1) {
      var query = EMBED_QUERIES[provider] || EMBED_QUERY;
      activatedSrc = src + query;
    }
    activatedSrc +=
      (activatedSrc.indexOf("?") === -1 ? "?" : "&") +
      ORIGIN_PARAM + "=" + encodeURIComponent(window.location.origin);
    return activatedSrc;
  }

  function disconnected() {
    // The one network fact available before a request goes out. A visitor the
    // browser already reports as offline is never handed a frame that cannot
    // load in their place.
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  function revealStatus(container, state) {
    // Only the state travels from here. The sentence belongs to the template:
    // it is catalog copy, and a script-side literal would ship English chrome on
    // a French page the way page-map.js's hardcoded fallback string does. The
    // stylesheet shows the declared element for this attribute value, so a host
    // that declares no status element still gets its gesture back.
    if (container && typeof container.setAttribute === "function") {
      container.setAttribute(STATE_ATTR, state);
    }
  }

  function watchActivation(container, frame, giveUp) {
    // A cross-origin frame whose request dies in transit is not reported
    // reliably: browsers fire ``load`` for an unreachable origin's error page as
    // often as they fire ``error``, so no event here means failure. The bound is
    // time, and the recovery is the visitor's own gesture -- the play button or
    // the poster comes back, so pressing it again is a real retry rather than
    // nothing. An asset whose host cannot report these facts keeps today's
    // behaviour untouched.
    if (
      !frame ||
      typeof frame.addEventListener !== "function" ||
      typeof window.setTimeout !== "function"
    ) {
      return;
    }
    var settled = false;
    var timer = 0;
    // A retry clears the sentence the failed attempt left behind before the new
    // frame has proved anything.
    revealStatus(container, "loading");
    function fail() {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      giveUp();
      revealStatus(container, "failed");
    }
    timer = window.setTimeout(fail, ACTIVATION_DEADLINE_MS);
    frame.addEventListener("load", function () {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      revealStatus(container, "ready");
    });
    frame.addEventListener("error", fail);
    if (typeof window.addEventListener === "function") {
      // Connection lost mid-attempt is known before the deadline is.
      window.addEventListener("offline", fail);
    }
  }

  function loadFacade(facade) {
    if (!facade || facade.getAttribute(LOADED_ATTR) === "1") {
      return;
    }
    var src = facade.getAttribute(SRC_ATTR) || "";
    var provider = providerOf(src);
    if (!provider) {
      return;
    }
    if (disconnected()) {
      revealStatus(facade, "failed");
      return;
    }
    facade.setAttribute(LOADED_ATTR, "1");
    var play = facade.querySelector("[" + PLAY_ATTR + "]");
    var playParent = play ? play.parentNode : null;
    var playNext = play ? play.nextSibling : null;
    if (play && playParent) {
      playParent.removeChild(play);
    }
    // The attribute template is a static literal, so no page data is ever
    // parsed as HTML; only the dynamic values go through setAttribute.
    facade.insertAdjacentHTML(
      "beforeend",
      '<iframe loading="lazy" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>'
    );
    var iframe = facade.querySelector("iframe");
    if (!iframe) {
      return;
    }
    iframe.setAttribute("src", activationSrc(provider, src));
    // The curated include carries the entry title in data-video-title and
    // the generator's consent-gated facade in data-embed-title; either one
    // is the frame's accessible name.  A facade with neither (or only a
    // blank value) falls back to a provider name so the title is never the
    // empty string.  data-phoenix-embed carries the provider on the
    // generator facades; the include marks it with data-video-provider.
    var videoTitle =
      facade.getAttribute("data-video-title") ||
      facade.getAttribute("data-embed-title") ||
      "";
    if (!videoTitle.trim()) {
      var providerName =
        facade.getAttribute("data-phoenix-embed") ||
        facade.getAttribute("data-video-provider") ||
        "";
      videoTitle =
        providerName.toLowerCase() === "vimeo" ? "Vimeo video" : "YouTube video";
    }
    iframe.setAttribute("title", videoTitle);
    watchActivation(facade, iframe, function () {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      if (play && playParent) {
        playParent.insertBefore(play, playNext);
      }
      // The frame is gone, so the guard that stopped a double activation has to
      // go with it: the next press is a retry, not a duplicate.
      facade.removeAttribute(LOADED_ATTR);
    });
  }

  function loadPoster(poster) {
    if (!poster || poster.getAttribute(LOADED_ATTR) === "1") {
      return;
    }
    var src = poster.getAttribute(SRC_ATTR) || "";
    var provider = providerOf(src);
    if (!provider) {
      return;
    }
    if (disconnected()) {
      // The include's own contract is that a poster is a link and not an empty
      // box; a visitor with no connection keeps the link.
      revealStatus(poster.parentNode, "failed");
      return;
    }
    poster.setAttribute(LOADED_ATTR, "1");
    // The frame the section's stylesheet already styles: a poster anchor is
    // replaced rather than joined, so the thumbnail and its play affordance do
    // not survive beside a live player.
    var frame = document.createElement("iframe");
    var slot = poster.parentNode;
    var follower = poster.nextSibling;
    frame.setAttribute("class", EMBED_CLASS);
    frame.setAttribute("loading", "lazy");
    frame.setAttribute(
      "allow",
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    );
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.setAttribute("allowfullscreen", "");
    frame.setAttribute("title", poster.getAttribute(TITLE_ATTR) || "Video");
    frame.setAttribute("src", activationSrc(provider, src));
    if (slot) {
      slot.replaceChild(frame, poster);
    }
    watchActivation(slot, frame, function () {
      if (frame.parentNode) {
        frame.parentNode.removeChild(frame);
      }
      if (slot) {
        slot.insertBefore(poster, follower);
      }
      // The anchor is back and the guard is gone: pressing it again is a real
      // retry, not a duplicate activation.
      poster.removeAttribute(LOADED_ATTR);
    });
  }

  function flushPending() {
    var queued = pending.slice();
    pending.length = 0;
    for (var index = 0; index < queued.length; index += 1) {
      if (hasClass(queued[index], POSTER_CLASS)) {
        loadPoster(queued[index]);
      } else {
        loadFacade(queued[index]);
      }
    }
  }

  function handleClick(event) {
    var poster = posterFrom(event.target);
    var target = poster || facadeFrom(event.target);
    if (!target) {
      return;
    }
    if (poster) {
      // A poster is a link to the watch page, so the navigation has to be
      // stopped or the browser leaves for it instead of loading the player.  A
      // modifier click keeps that outbound gesture: it is how a visitor opens
      // the video in a tab of its own.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
    }
    // Consent is re-read at click time: a choice stored after page load (or
    // made in another tab) is honoured without a reload.
    if (consentSatisfied()) {
      if (poster) {
        loadPoster(poster);
      } else {
        loadFacade(target);
      }
      return;
    }
    // With a gate on the page and no grant yet, the third-party frame is never
    // loaded; the click is remembered and the consent choice is surfaced
    // instead. A site that ships no gate has no banner to surface, so it cannot
    // reach this branch: its press activates above.
    if (pending.indexOf(target) === -1) {
      pending.push(target);
    }
    document.dispatchEvent(new CustomEvent(REQUEST_EVENT));
  }

  document.addEventListener("click", handleClick);
  document.addEventListener(GRANTED_EVENT, flushPending);
})();
