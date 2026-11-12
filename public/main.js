/* devexxing */
(() => {
  // add more games here later, they get pulled from the same endpoint
  const PLACE_IDS = ["88057678316920"];
  const DISCORD = "devexxing";
  const POLL_MS = 30_000;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (window.Lenis && !reduce) {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }

  $$('a[href^="#"]').forEach((a) =>
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      const el = id === "#top" ? document.body : $(id);
      if (!el) return;
      e.preventDefault();
      lenis ? lenis.scrollTo(el, { offset: id === "#top" ? 0 : -40, duration: 1.6 }) : el.scrollIntoView({ behavior: "smooth" });
    })
  );

  /* ---------- text splitting ---------- */
  function splitChars(el) {
    const text = el.textContent;
    el.textContent = "";
    el.setAttribute("aria-label", text);
    return [...text].map((ch) => {
      const s = document.createElement("span");
      s.className = "char";
      s.textContent = ch === " " ? " " : ch;
      s.setAttribute("aria-hidden", "true");
      el.appendChild(s);
      return s;
    });
  }
  function splitWords(el) {
    const out = [];
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) return frag.appendChild(document.createTextNode(" "));
            const s = document.createElement("span");
            s.className = "wd";
            s.textContent = part;
            frag.appendChild(s);
            out.push(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    return out;
  }

  $$(".js-split").forEach(splitChars);
  $$(".js-split-lines").forEach((el) => {
    const inner = document.createElement("span");
    inner.style.display = "block";
    inner.innerHTML = el.innerHTML;
    el.innerHTML = "";
    el.appendChild(inner);
  });

  /* ---------- fit giant words to width ---------- */
  // el gets the font-size, probe is an inline child we can measure
  function fit(el, probe, avail) {
    el.style.fontSize = "100px";
    const w = probe.getBoundingClientRect().width;
    if (w) el.style.fontSize = (100 * avail) / w + "px";
  }
  const fitAll = () => {
    const wrap = $(".hero").clientWidth;
    const pad = parseFloat(getComputedStyle($(".hero")).paddingLeft) || 32;
    const avail = wrap - pad * 2;
    fit($(".hero__title"), $(".hero__title .js-split"), avail);
    fit($(".foot__word"), $(".foot__word span"), avail);
  };

  /* ---------- cursor ---------- */
  const cursor = $(".cursor");
  if (fine) {
    const dot = $(".cursor__dot");
    const ring = $(".cursor__ring");
    const label = $(".cursor__label");
    const dx = gsap.quickTo(dot, "x", { duration: 0.08 });
    const dy = gsap.quickTo(dot, "y", { duration: 0.08 });
    const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
    const ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
    window.addEventListener("mousemove", (e) => {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
    });
    document.addEventListener("mouseover", (e) => {
      const t = e.target.closest("[data-cursor], a, button");
      cursor.classList.toggle("is-label", !!(t && t.dataset.cursor));
      cursor.classList.toggle("is-hover", !!t && !t.dataset.cursor);
      if (t && t.dataset.cursor) label.textContent = t.dataset.cursor;
    });
    document.addEventListener("mouseleave", () => gsap.to(cursor, { opacity: 0, duration: 0.3 }));
    document.addEventListener("mouseenter", () => gsap.to(cursor, { opacity: 1, duration: 0.3 }));
    window.addEventListener("mousedown", () => gsap.to(ring, { scale: 0.8, duration: 0.2 }));
    window.addEventListener("mouseup", () => gsap.to(ring, { scale: 1, duration: 0.5, ease: "elastic.out(1,0.4)" }));
  }

  /* ---------- magnetic ---------- */
  if (fine) {
    $$("[data-magnet]").forEach((el) => {
      const inner = el.querySelector("span") || el;
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        gsap.to(el, { x: x * 0.3, y: y * 0.4, duration: 0.5, ease: "power3" });
        if (inner !== el) gsap.to(inner, { x: x * 0.15, y: y * 0.2, duration: 0.5, ease: "power3" });
      });
      el.addEventListener("mouseleave", () => {
        gsap.to([el, inner], { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1,0.35)" });
      });
    });
  }

  /* ---------- scramble ---------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&$@!?/";
  function scramble(el, final) {
    if (el._scr) return;
    const len = final.length;
    let frame = 0;
    const total = 18;
    el._scr = true;
    const tick = () => {
      frame++;
      let out = "";
      for (let i = 0; i < len; i++) {
        const lock = (i / len) * total * 0.7 + 4;
        out += frame >= lock || final[i] === " " ? final[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (frame < total + 4) requestAnimationFrame(tick);
      else { el.textContent = final; el._scr = false; }
    };
    tick();
  }
  $$("[data-scramble]").forEach((el) => {
    const final = el.textContent;
    const host = el.closest("a, button") || el;
    host.addEventListener("mouseenter", () => scramble(el, final));
  });
  // contact handle: scramble per char so the split spans survive
  const handleChars = $$(".contact__handle .char");
  $(".contact__handle").addEventListener("mouseenter", () => {
    handleChars.forEach((c, i) => {
      const f = c.textContent;
      let n = 0;
      const id = setInterval(() => {
        c.textContent = GLYPHS[(Math.random() * 26) | 0].toLowerCase();
        if (++n > 5 + i) { clearInterval(id); c.textContent = f; }
      }, 34);
    });
  });

  /* ---------- copy discord ---------- */
  const toast = $(".toast");
  let toastTl;
  async function copyHandle() {
    try {
      await navigator.clipboard.writeText(DISCORD);
    } catch {
      const t = document.createElement("textarea");
      t.value = DISCORD;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    toastTl && toastTl.kill();
    toastTl = gsap.timeline()
      .to(toast, { yPercent: 0, y: 0, duration: 0.01 })
      .fromTo(toast, { yPercent: 160 }, { yPercent: 0, duration: 0.7, ease: "expo.out" })
      .from(".toast__k", { scale: 0.4, duration: 0.6, ease: "back.out(3)" }, "<0.1")
      .to(toast, { yPercent: 180, duration: 0.6, ease: "expo.in" }, "+=1.8");
  }
  $$(".js-copy").forEach((b) => b.addEventListener("click", copyHandle));

  /* ---------- nav ---------- */
  const nav = $(".nav");
  let lastY = 0;
  const onScroll = (y) => {
    nav.classList.toggle("is-scrolled", y > 40);
    nav.classList.toggle("is-hidden", y > lastY && y > 600);
    lastY = y;
  };
  lenis ? lenis.on("scroll", (e) => onScroll(e.scroll)) : window.addEventListener("scroll", () => onScroll(scrollY));

  /* ---------- clock ---------- */
  const clock = $(".js-clock");
  const tickClock = () => {
    const d = new Date();
    clock.textContent = "LOCAL " + d.toLocaleTimeString("en-GB", { hour12: false });
  };
  tickClock();
  setInterval(tickClock, 1000);

  /* ---------- marquee (speeds up + skews with scroll velocity) ---------- */
  const tracks = $$(".js-marquee").map((el) => {
    el.innerHTML += el.innerHTML; // double so the loop is seamless
    return { el, x: 0, dir: +el.dataset.dir || -1, w: 0 };
  });
  const measure = () => tracks.forEach((t) => (t.w = t.el.scrollWidth / 2));
  let vel = 0;
  if (lenis) lenis.on("scroll", (e) => (vel = e.velocity));
  gsap.ticker.add((time, dt) => {
    const boost = 1 + Math.min(Math.abs(vel) * 0.25, 8);
    tracks.forEach((t) => {
      if (!t.w) return;
      t.x += t.dir * 0.06 * dt * boost * (vel < 0 ? -1 : 1);
      if (t.x <= -t.w) t.x += t.w;
      if (t.x > 0) t.x -= t.w;
      gsap.set(t.el, { x: t.x, skewX: gsap.utils.clamp(-12, 12, -vel * 0.6) });
    });
    vel *= 0.92;
  });

  /* ---------- live game data ---------- */
  const fmt = new Intl.NumberFormat("en-US");
  const state = { playing: 0, visits: 0, favorites: 0 };
  const shown = { playing: 0, visits: 0, favorites: 0 };
  let statsRevealed = false;
  let slidesTimer = null;
  let firstLoad = true;

  function animateNum(key, to) {
    const el = $(`.js-num[data-key="${key}"]`);
    if (!el) return;
    const from = shown[key];
    const obj = { v: from };
    gsap.to(obj, {
      v: to,
      duration: from === 0 ? 2.2 : 1.2,
      ease: "power3.out",
      onUpdate: () => {
        shown[key] = Math.round(obj.v);
        el.textContent = fmt.format(shown[key]);
      },
    });
    if (from !== 0 && from !== to) {
      el.classList.remove("bump");
      void el.offsetWidth;
      el.classList.add("bump");
    }
  }

  function setPills(n) {
    const txt = fmt.format(n);
    $$(".js-ccu-pill, .js-ccu-chip").forEach((el) => {
      if (el.textContent === txt) return;
      gsap.fromTo(el, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: "power3.out" });
      el.textContent = txt;
    });
  }

  const ago = (iso) => {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + "M AGO";
    if (s < 86400) return Math.round(s / 3600) + "H AGO";
    return Math.round(s / 86400) + "D AGO";
  };
  const dateStr = (iso) =>
    new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();

  function buildSlides(urls) {
    const wrap = $(".js-slides");
    if (!urls.length || wrap.children.length) return;
    urls.forEach((u, i) => {
      const img = new Image();
      img.src = u;
      img.alt = i === 0 ? "+1 Sumo Evolution thumbnail" : "";
      img.decoding = "async";
      if (i === 0) img.className = "is-on";
      wrap.appendChild(img);
    });
    const idx = $(".js-slide-index");
    const pad = (n) => String(n).padStart(2, "0");
    let i = 0;
    idx.textContent = `01 / ${pad(urls.length)}`;
    if (urls.length < 2) return;
    slidesTimer = setInterval(() => {
      const imgs = wrap.children;
      imgs[i].classList.remove("is-on");
      i = (i + 1) % imgs.length;
      imgs[i].classList.add("is-on");
      idx.textContent = `${pad(i + 1)} / ${pad(urls.length)}`;
    }, 3800);

    // hero background uses the main thumbnail, desaturated
    const shot = $(".js-hero-shot");
    shot.style.backgroundImage = `url("${urls[0]}")`;
    gsap.to(shot, { opacity: 1, scale: 1, duration: 2.4, ease: "power2.out", delay: firstLoad ? 0.2 : 0 });
  }

  async function loadGames() {
    try {
      const res = await fetch(`/api/games?placeIds=${PLACE_IDS.join(",")}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      const { games } = await res.json();
      const g = games[0];
      if (!g) return;

      $(".js-game").href = g.url;
      if (g.name) $(".js-game-name").textContent = g.name;
      if (g.creator) $(".js-game-creator").textContent = g.creator.name;
      if (g.icon && !$(".js-icon").src) $(".js-icon").src = g.icon;
      $(".js-created").textContent = dateStr(g.created);
      $(".js-updated").textContent = ago(g.updated);

      state.playing = g.playing;
      state.visits = g.visits;
      state.favorites = g.favorites;
      setPills(g.playing);
      if (statsRevealed) Object.keys(state).forEach((k) => animateNum(k, state[k]));

      buildSlides(g.thumbnails.length ? g.thumbnails : g.icon ? [g.icon] : []);
      firstLoad = false;
    } catch (err) {
      console.warn("game data unavailable", err);
      $$(".js-ccu-pill, .js-ccu-chip").forEach((el) => (el.textContent = "--"));
    }
  }
  loadGames();
  setInterval(loadGames, POLL_MS);

  /* ---------- intro ---------- */
  function intro() {
    const heroChars = $$(".hero__title .char");
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });

    if (reduce) {
      $(".loader").remove();
      document.body.classList.remove("is-loading");
      lenis && lenis.start();
      return;
    }

    const count = { v: 0 };
    const countEl = $(".js-count");
    tl.fromTo(".loader__word span", { y: 0, yPercent: 105 }, { yPercent: 0, duration: 1, stagger: 0.05 }, 0.1)
      .to(count, {
        v: 100, duration: 1.7, ease: "power2.inOut",
        onUpdate: () => (countEl.textContent = String(Math.round(count.v)).padStart(3, "0")),
      }, 0)
      .to(".loader__bar i", { scaleX: 1, duration: 1.7, ease: "power2.inOut" }, 0)
      .to(".loader__word span", { yPercent: -105, duration: 0.7, stagger: 0.03, ease: "expo.in" }, 1.75)
      // gate: browsers only allow sound after a click, so the click is the entrance
      .set(".loader__enter", { autoAlpha: 1 }, 2.4)
      .from(".enter", { yPercent: 60, autoAlpha: 0, duration: 1.1 }, 2.4)
      .from(".enter__br", { x: (i) => (i ? -40 : 40), duration: 1.1 }, 2.45)
      .from(".enter-quiet", { autoAlpha: 0, y: 10, duration: 0.9 }, 2.7)
      .add(() => gateReady = true, 2.5);

    // reveal: waits for the click
    const reveal = gsap.timeline({ paused: true, defaults: { ease: "expo.out" } });
    reveal
      .to(".loader__enter", { autoAlpha: 0, scale: 0.96, duration: 0.35, ease: "power2.in" }, 0)
      .to(".loader__panel--red", { yPercent: -100, duration: 0.8, ease: "expo.inOut" }, 0.15)
      .to(".loader__panel--black", { yPercent: -100, duration: 0.8, ease: "expo.inOut" }, 0.27)
      .set(".loader__top, .loader__count, .loader__bar, .loader__word", { autoAlpha: 0 }, 0.9)
      .to(".loader", { clipPath: "inset(0 0 100% 0)", duration: 1, ease: "expo.inOut" }, 1.0)
      .add(() => {
        document.body.classList.remove("is-loading");
        lenis && lenis.start();
      }, 1.3)
      .from(heroChars, { yPercent: 115, rotate: 6, duration: 1.4, stagger: 0.045 }, 1.35)
      .from(".hero__meta .label", { y: 20, autoAlpha: 0, duration: 1, stagger: 0.1 }, 1.6)
      .from(".hero .js-fade", { y: 30, autoAlpha: 0, duration: 1.2, stagger: 0.12 }, 1.8)
      .from(".hero__badge", { scale: 0, rotate: -180, duration: 1.4, ease: "back.out(1.6)" }, 1.9)
      .from(".nav > *", { y: -30, autoAlpha: 0, duration: 1, stagger: 0.07 }, 1.7)
      .add(() => $(".loader").remove());

    let gateReady = false;
    let entered = false;
    const enter = (withSound) => {
      if (entered || !gateReady) return;
      entered = true;
      if (withSound) window.BG && BG.start();
      reveal.play();
    };
    $(".js-enter").addEventListener("click", () => enter(true));
    $(".js-enter-quiet").addEventListener("click", (e) => { e.stopPropagation(); enter(false); });
    $(".loader").addEventListener("click", (e) => { if (!e.target.closest(".js-enter-quiet")) enter(true); });
    window.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") enter(true); });
  }

  /* ---------- sound control ---------- */
  if (window.BG) {
    const snd = $(".snd");
    const label = $(".js-snd-label");
    const toggle = $(".js-snd");
    const vol = $(".js-vol");
    const bars = $$(".snd__bars i");
    const title = $(".hero__title");

    const paintVol = (v) => {
      vol.value = Math.round(v * 100);
      vol.style.setProperty("--p", vol.value + "%");
    };
    paintVol(BG.volume);

    toggle.addEventListener("click", () => BG.toggle());

    // ui sounds: hover on anything clickable, confirm on click
    const HOVER = "a, button, .pillar, .card--locked";
    if (fine) {
      document.addEventListener("mouseover", (e) => {
        const t = e.target.closest(HOVER);
        if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
        BG.sfx("hover");
      });
    }
    document.addEventListener("click", (e) => {
      if (e.target.closest("a, button, .loader")) BG.sfx("click");
    });
    vol.addEventListener("input", () => {
      const v = vol.value / 100;
      paintVol(v);
      BG.setVolume(v);
      if (v > 0 && !BG.on) BG.toggle();
    });

    document.addEventListener("bg:state", (e) => {
      const on = e.detail.on;
      snd.classList.toggle("is-on", on);
      toggle.setAttribute("aria-pressed", String(on));
      label.textContent = on ? "SOUND ON" : "SOUND OFF";
      scramble(label, label.textContent);
    });

    // eq bars + red XX glow follow the music
    let kick = 0;
    let idle = 0;
    gsap.ticker.add(() => {
      const { bass, bands } = BG.levels();
      if (BG.on) {
        bars.forEach((b, i) => gsap.set(b, { scaleY: 0.15 + Math.min(1, bands[i] * 1.5) * 0.85 }));
      } else {
        idle += 0.04;
        bars.forEach((b, i) => gsap.set(b, { scaleY: 0.2 + Math.abs(Math.sin(idle + i * 0.9)) * 0.12 }));
      }
      const target = Math.max(0, (bass - 0.45) * 2.2);
      kick += (target - kick) * (target > kick ? 0.6 : 0.08);
      title.style.setProperty("--kick", kick.toFixed(3));
    });
  }

  /* ---------- scroll tweens ---------- */
  function scrollFx() {
    // hero parallax out
    gsap.to(".hero__title", {
      yPercent: 40, scale: 0.92, opacity: 0.15, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
    });
    gsap.to(".hero__shot", {
      yPercent: 18, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
    });
    gsap.to(".hero__foot", {
      y: -60, opacity: 0, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "40% top", end: "bottom top", scrub: true },
    });

    // tape bands rotate in
    gsap.fromTo(".tape__band--a", { rotate: -10 }, {
      rotate: -4, ease: "none", scrollTrigger: { trigger: ".tape", start: "top bottom", end: "center center", scrub: true },
    });
    gsap.fromTo(".tape__band--b", { rotate: 9 }, {
      rotate: 3, ease: "none", scrollTrigger: { trigger: ".tape", start: "top bottom", end: "center center", scrub: true },
    });

    // section headings
    $$(".js-split-lines").forEach((el) => {
      gsap.from(el.firstElementChild, {
        yPercent: 105, duration: 1.3, ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 88%" },
      });
    });
    $$(".js-fade").forEach((el) => {
      if (el.closest(".hero")) return;
      gsap.from(el, { y: 40, autoAlpha: 0, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 90%" } });
    });
    $$(".label").forEach((el) => {
      if (el.closest(".hero, .loader")) return;
      const line = el.querySelector("i");
      line && gsap.from(line, { scaleX: 0, transformOrigin: "left", duration: 1, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 92%" } });
    });

    // feature card reveal
    gsap.fromTo(".card--feature",
      { clipPath: "inset(12% 10% 12% 10% round 20px)" },
      { clipPath: "inset(0% 0% 0% 0% round 20px)", duration: 1.6, ease: "expo.out", scrollTrigger: { trigger: ".card--feature", start: "top 85%" } }
    );
    gsap.from(".card--feature .card__slides", {
      scale: 1.35, duration: 2, ease: "expo.out", scrollTrigger: { trigger: ".card--feature", start: "top 85%" },
    });
    gsap.from(".card--feature .card__body > *, .card--feature .card__top > *", {
      y: 30, autoAlpha: 0, duration: 1.1, stagger: 0.08, ease: "expo.out", delay: 0.4,
      scrollTrigger: { trigger: ".card--feature", start: "top 85%" },
    });
    gsap.from(".stat", {
      y: 60, autoAlpha: 0, duration: 1.2, stagger: 0.08, ease: "expo.out",
      scrollTrigger: {
        trigger: ".stats", start: "top 85%",
        onEnter: () => {
          statsRevealed = true;
          Object.keys(state).forEach((k) => state[k] && animateNum(k, state[k]));
        },
      },
    });
    gsap.from(".card--locked", {
      y: 80, autoAlpha: 0, duration: 1.3, stagger: 0.12, ease: "expo.out",
      scrollTrigger: { trigger: ".work__locked", start: "top 88%" },
    });
    $$(".card--locked").forEach((c) => {
      const r = c.querySelector(".redact");
      gsap.fromTo(r, { "--rx": 0 }, { "--rx": 1, duration: 1, ease: "expo.inOut", scrollTrigger: { trigger: c, start: "top 80%" } });
    });

    // skill title: pinned + scrubbed on desktop
    const mm = gsap.matchMedia();
    mm.add("(min-width: 761px)", () => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: ".skill__pin", start: "top top", end: "+=140%", scrub: 0.8, pin: true },
      });
      tl.from(".skill__title .w:nth-child(1)", { xPercent: -60, opacity: 0, ease: "power2.out" }, 0)
        .from(".skill__title .w:nth-child(2)", { xPercent: 60, opacity: 0, ease: "power2.out" }, 0.05)
        .from(".skill__title .w:nth-child(3)", { yPercent: 80, opacity: 0, ease: "power2.out" }, 0.1)
        .from(".skill__pin .label", { opacity: 0 }, 0)
        .to(".strike", { scaleX: 1, ease: "power4.inOut", duration: 0.5 }, 0.55)
        .to(".w--slop", { color: "#55555b", duration: 0.3 }, 0.75)
        .to(".skill__title", { scale: 0.94, opacity: 0.6, duration: 0.3 }, 1.0);
    });
    mm.add("(max-width: 760px)", () => {
      gsap.from(".skill__title .w", { yPercent: 100, opacity: 0, stagger: 0.1, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: ".skill__title", start: "top 85%" } });
      gsap.to(".strike", { scaleX: 1, duration: 0.8, ease: "power4.inOut", scrollTrigger: { trigger: ".w--slop", start: "top 70%" } });
    });

    // paragraph lights up word by word
    const words = splitWords($(".js-words"));
    gsap.to(words, {
      opacity: 1, stagger: 0.05, ease: "none",
      scrollTrigger: { trigger: ".js-words", start: "top 80%", end: "bottom 45%", scrub: true },
    });

    // terminal
    gsap.from(".term", { y: 80, rotateX: 18, autoAlpha: 0, transformPerspective: 1200, duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: ".term", start: "top 85%" } });
    gsap.to(".js-tline", {
      opacity: 1, x: 0, duration: 0.5, stagger: 0.38, ease: "power3.out",
      scrollTrigger: { trigger: ".term", start: "top 70%" },
    });

    // vs columns
    gsap.from(".vs__col", { y: 70, autoAlpha: 0, stagger: 0.12, duration: 1.3, ease: "expo.out", scrollTrigger: { trigger: ".vs", start: "top 85%" } });
    gsap.to(".vs__col--bad .js-vs", {
      "--w": "100%", duration: 0.7, stagger: 0.12, ease: "power3.inOut",
      scrollTrigger: { trigger: ".vs", start: "top 60%" },
    });
    gsap.from(".vs__col--good .js-vs", {
      x: 30, autoAlpha: 0, duration: 0.9, stagger: 0.1, ease: "expo.out",
      scrollTrigger: { trigger: ".vs", start: "top 60%" },
    });

    gsap.from(".pillar", { y: 90, autoAlpha: 0, stagger: 0.1, duration: 1.3, ease: "expo.out", scrollTrigger: { trigger: ".pillars", start: "top 88%" } });
    gsap.from(".buy", { scale: 0.92, y: 60, autoAlpha: 0, duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: ".buy", start: "top 88%" } });
    gsap.from(".buy__title", { yPercent: 30, autoAlpha: 0, duration: 1.3, ease: "expo.out", delay: 0.2, scrollTrigger: { trigger: ".buy", start: "top 85%" } });

    // contact
    gsap.from(".contact__handle .char", {
      yPercent: 110, duration: 1.3, stagger: 0.04, ease: "expo.out",
      scrollTrigger: { trigger: ".contact__handle", start: "top 85%" },
    });
    gsap.from(".contact__at", { scale: 0, rotate: -90, duration: 1.2, ease: "back.out(2)", clearProps: "transform", scrollTrigger: { trigger: ".contact__handle", start: "top 85%" } });

    // footer word fills red as you hit the bottom
    gsap.to(".foot__fill", {
      clipPath: "inset(0 0% 0 0)", ease: "none",
      scrollTrigger: { trigger: ".foot", start: "top 85%", end: "bottom bottom", scrub: true },
    });
  }

  /* ---------- card tilt ---------- */
  if (fine) {
    $$(".js-card").forEach((card) => {
      gsap.set(card, { transformPerspective: 1100 });
      const rx = gsap.quickTo(card, "rotationX", { duration: 0.6, ease: "power3" });
      const ry = gsap.quickTo(card, "rotationY", { duration: 0.6, ease: "power3" });
      const media = card.querySelector(".card__slides");
      card.addEventListener("mousemove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        rx(py * -6);
        ry(px * 8);
        media && gsap.to(media, { x: px * -24, y: py * -16, scale: 1.04, duration: 0.8, ease: "power3" });
      });
      card.addEventListener("mouseleave", () => {
        rx(0); ry(0);
        media && gsap.to(media, { x: 0, y: 0, scale: 1, duration: 1, ease: "power3" });
      });
    });
  }

  /* ---------- boot ---------- */
  const boot = () => {
    fitAll();
    measure();
    scrollFx();
    intro();
    ScrollTrigger.refresh();
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(boot);
  let rt;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => { fitAll(); measure(); ScrollTrigger.refresh(); }, 150);
  });
})();
