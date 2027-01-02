(function () {
  var KEY = "inandout.intro_seen_v1";
  var CRAWLER_TOKENS = [
    "googlebot",
    "google-inspectiontool",
    "googleother",
    "storebot-google",
    "adsbot-google",
    "mediapartners-google",
    "apis-google",
    "feedfetcher-google",
    "google-read-aloud",
    "duplexweb-google",
    "googleweblight",
    "chrome-lighthouse",
    "bingbot",
    "msnbot",
    "adidxbot",
    "applebot",
    "duckduckbot",
    "yandexbot",
    "baiduspider",
    "slurp",
    "facebookexternalhit",
    "facebot",
    "twitterbot",
    "linkedinbot",
    "whatsapp",
    "telegrambot",
    "pinterestbot",
  ];
  try {
    var ua = (
      typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : ""
    ).toLowerCase();
    for (var i = 0; i < CRAWLER_TOKENS.length; i += 1) {
      if (ua.indexOf(CRAWLER_TOKENS[i]) !== -1) return;
    }
    var force = new URLSearchParams(window.location.search).get("intro") === "1";
    var reduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    if (!force && window.localStorage.getItem(KEY) === "1") return;
    window.localStorage.setItem(KEY, "1");
  } catch {
    return;
  }

  var isEnglish = /^\/en(\/|$)/.test(window.location.pathname);
  var welcomeText = isEnglish ? "Welcome" : "Bienvenida";

  var overlay = document.createElement("div");
  overlay.id = "inout-intro";
  overlay.setAttribute("role", "presentation");
  overlay.innerHTML =
    '<div class="inout-intro-bg"></div>' +
    '<div class="inout-intro-header">' +
    '<div class="inout-intro-brand">' +
    '<svg class="inout-intro-icon" viewBox="0 0 4510 5190" fill="currentColor" aria-hidden="true">' +
    '<path class="inout-intro-apple-body" d="M1557 5180 c-202 -25 -423 -141 -610 -319 -86 -82 -245 -260 -342 -381 -143 -180 -291 -436 -394 -683 -60 -146 -138 -393 -166 -531 -53 -253 -55 -564 -5 -794 74 -348 257 -660 510 -874 157 -132 298 -203 486 -244 109 -23 365 -24 494 0 256 45 530 150 792 303 l67 39 124 -61 c210 -104 411 -161 604 -172 197 -11 359 30 589 147 322 164 478 314 623 598 141 277 189 527 178 917 -6 217 -21 329 -67 500 -77 290 -201 515 -469 850 -228 285 -435 476 -610 564 -102 52 -167 65 -288 59 -83 -5 -116 -12 -213 -48 -227 -83 -263 -93 -350 -98 -118 -6 -181 12 -374 108 -89 44 -195 88 -236 99 -88 23 -247 33 -343 21z"/>' +
    '<path class="inout-intro-apple-leaf" d="M2330 1558 c-24 -96 -85 -269 -130 -371 -120 -269 -384 -651 -649 -940 -57 -63 -81 -97 -81 -114 0 -32 87 -123 118 -123 46 0 286 283 419 494 85 134 228 422 288 576 26 69 51 129 55 133 4 4 10 -29 14 -75 51 -611 465 -986 1093 -992 83 0 154 2 158 6 11 11 -97 207 -199 363 -132 201 -238 329 -410 500 -173 172 -286 257 -463 346 l-122 62 6 73 6 73 -38 15 c-52 22 -53 21 -65 -26z"/>' +
    "</svg>" +
    '<span class="inout-intro-text">' +
    '<span class="inout-intro-mask"><span class="inout-intro-word">In<span class="inout-intro-amp">&amp;</span>Out</span></span>' +
    '<span class="inout-intro-sub">Centro Belleza</span>' +
    "</span>" +
    "</div>" +
    "</div>" +
    '<div class="inout-intro-center">' +
    '<div class="inout-intro-welcome-mask"><span class="inout-intro-welcome">' +
    welcomeText +
    "</span></div>" +
    "</div>";
  document.body.appendChild(overlay);

  var dismissed = false;
  var minDone = false;
  var pageLoaded = document.readyState === "complete";

  function cleanup(realLogo) {
    if (realLogo) realLogo.style.visibility = "";
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function animateWelcomeToH1() {
    var centerEl = overlay.querySelector(".inout-intro-center");
    var welcomeEl = overlay.querySelector(".inout-intro-welcome");
    var realH1 = document.querySelector("main h1");
    if (
      !welcomeEl ||
      !realH1 ||
      typeof welcomeEl.animate !== "function" ||
      typeof realH1.animate !== "function"
    ) {
      if (centerEl) centerEl.classList.add("no-h1-target");
      return;
    }

    var fromRect = welcomeEl.getBoundingClientRect();
    var toRect = realH1.getBoundingClientRect();
    var h1Visible =
      toRect.width > 0 && toRect.height > 0 && toRect.bottom > 0 && toRect.top < window.innerHeight;

    if (!h1Visible) {
      if (centerEl) centerEl.classList.add("no-h1-target");
      return;
    }

    if (welcomeEl.parentElement) {
      welcomeEl.parentElement.style.overflow = "visible";
    }

    var outDx = clamp(toRect.left - fromRect.left, -72, 72);
    var outDy = clamp(toRect.top - fromRect.top, -56, 56);
    welcomeEl.animate(
      [
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        {
          opacity: 0,
          transform: "translate3d(" + outDx + "px, " + outDy + "px, 0) scale(0.96)",
        },
      ],
      {
        duration: 320,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      },
    );

    var inDx = clamp(fromRect.left - toRect.left, -72, 72);
    var inDy = clamp(fromRect.top - toRect.top, -56, 56);
    realH1.animate(
      [
        { opacity: 0, transform: "translate3d(" + inDx + "px, " + inDy + "px, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: 460,
        delay: 80,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      },
    );
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    overlay.style.pointerEvents = "none";

    animateWelcomeToH1();

    var introBrand = overlay.querySelector(".inout-intro-brand");
    var realLogo = document.querySelector('header a[aria-label="In&Out Belleza Home"]');
    var canFly =
      introBrand &&
      realLogo &&
      typeof introBrand.animate === "function" &&
      realLogo.getBoundingClientRect().width > 0;

    if (canFly) {
      var fromRect = introBrand.getBoundingClientRect();
      var toRect = realLogo.getBoundingClientRect();
      var dx = toRect.left - fromRect.left;
      var dy = toRect.top - fromRect.top;
      var scale = toRect.height > 0 && fromRect.height > 0 ? toRect.height / fromRect.height : 1;

      realLogo.style.visibility = "hidden";
      introBrand.style.transformOrigin = "top left";

      var flyAnim = introBrand.animate(
        [
          { transform: "translate3d(0, 0, 0) scale(1)" },
          { transform: "translate3d(" + dx + "px, " + dy + "px, 0) scale(" + scale + ")" },
        ],
        {
          duration: 480,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );

      window.setTimeout(function () {
        overlay.classList.add("is-leaving");
      }, 60);

      var done = function () {
        cleanup(realLogo);
      };
      flyAnim.onfinish = done;
      flyAnim.oncancel = done;
      window.setTimeout(done, 560);
    } else {
      overlay.classList.add("is-leaving");
      window.setTimeout(function () {
        cleanup(null);
      }, 440);
    }
  }

  function maybeDismiss() {
    if (minDone && pageLoaded) dismiss();
  }

  window.setTimeout(function () {
    minDone = true;
    maybeDismiss();
  }, 1150);

  if (!pageLoaded) {
    window.addEventListener(
      "load",
      function () {
        pageLoaded = true;
        maybeDismiss();
      },
      { once: true },
    );
  }

  window.setTimeout(dismiss, 2200);
  overlay.addEventListener("click", dismiss, { once: true });
})();
