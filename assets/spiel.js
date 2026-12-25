/* Calc-Kurs · Belohnungs-Minispiele nach den Pflichtaufgaben in Calc (Block #spiel, Sperre in register.js): Spieleauswahl mit gemeinsamer Spielzeit.
   Spiel(el, opts) zeigt die Auswahl aller Spiele aus window.SpielKatalog. Die Schüler wählen selbst.
   Pro Lektion höchstens opts.minuten Spielzeit – zusammen für alle Spiele (gezählt wird nur, während eine Runde läuft).
   Ein Spiel meldet sich so an: SpielKatalog.push({ id, icon, name, info, neuBis?, start(buehne, api) → { stop() } }).
   neuBis: "JJJJ-MM-TT" = bis zu diesem Tag steht das Spiel als erste Kachel mit NEU-Schild.
   api.uhr.verbrauche(dt) zieht Spielzeit ab (false = Zeit um, das Spiel hält an), api.fragen = Rettungsfragen.
   Eingebaut: „Zellen-Sprint“ (hier), „Schiffe versenken“ (spiel-schiffe.js), „Sudoku“ (spiel-sudoku.js),
   „Zahlen verschmelzen“ (spiel-verschmelzen.js).
   Zellen-Sprint: Die gelbe Zelle rennt über das Tabellenblatt, springt über Fehlermeldungen und sammelt ✔.
   Zwei Stufen (Schülerwunsch, 22.12.2026): „Normal“ mit Tempo-Obergrenze, „Turbo“ wird wie in der ersten Fassung immer schneller.
   Ohne Ton. Schnell laufende Gitterlinien flimmern auf Schulbildschirmen (tat Schülern in den Augen weh): Darum hat Normal
   eine Obergrenze, und in Turbo verschwinden die senkrechten Linien und Spaltenbuchstaben bei hohem Tempo.
   Ist die Zeit um, gibt es neue Zeit nur, wenn man den Lernblock noch einmal durcharbeitet:
   „Lernblock neu starten“ setzt das Register zurück; ist der Kurz-Check wieder geschafft, ist die Zeit wieder voll.
   Rettung: Sind alle Leben weg, darf man sich bis zu zweimal pro Runde mit einer Frage aus api.fragen
   (Format wie beim Kurz-Check: {q, options, right, why}) ein Leben zurückholen. Falsch = Runde vorbei.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);

  const katalog = window.SpielKatalog = window.SpielKatalog || [];

  /* ---------------- Zellen-Sprint ---------------- */
  function zellenSprint(el, api) {
    const store = window.Kurs.store;
    const ab = [];   // Aufräumen beim Wechsel zu einem anderen Spiel
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); ab.push(() => t.removeEventListener(e, f, o)); };
    const REKORD = { normal: "spiel:rekord", turbo: "spiel:rekord:sprint-turbo" };
    const NAME = { normal: "Normal", turbo: "Turbo" };
    const rekordVon = (s) => +(store.get(REKORD[s]) || 0);
    let stufe = "normal", best = rekordVon(stufe);

    el.innerHTML =
      '<div class="spiel-top"><span class="spiel-leben"></span><span class="spiel-punkte"></span><span class="spiel-rekord"></span></div>' +
      '<div class="spiel-feld"><canvas></canvas><div class="spiel-over"></div></div>' +
      `<p class="note spiel-hilfe">${T("Springen: Leertaste, Pfeil nach oben oder aufs Spielfeld tippen. Lang drücken = höher springen.")}` +
      ((api.fragen || []).length ? " " + T("Alle Leben weg? Mit einer richtigen Antwort holst du dir ein Leben zurück – zweimal pro Runde.") : "") + "</p>";
    const cv = el.querySelector("canvas");
    const ctx = cv.getContext("2d");
    const over = el.querySelector(".spiel-over");
    const feld = el.querySelector(".spiel-feld");
    const punkteEl = el.querySelector(".spiel-punkte");
    const lebenEl = el.querySelector(".spiel-leben");
    const rekordEl = el.querySelector(".spiel-rekord");

    // Welt: 240 Einheiten hoch, Breite je nach Feld
    const H = 240, GROUND = 200, SIZE = 26, COL = 64, ROW = 24;
    let W = 640, scale = 1;
    const LEBEN = 3;
    const FEHLER = ["#WERT!", "#NAME?", "#DIV/0!", "#BEZUG!", "###"];
    const RETTUNGEN = 2;
    const fragen = api.fragen || [];
    // Tempo: in 20 s auf 330, danach langsam weiter bis 400 (nach gut einer Minute).
    // Obergrenze, weil das Gitter sonst flimmert; Schüler fanden 330 als Ende zu langweilig (12/2026).
    const TEMPO = 210, TEMPO_MITTE = 330, TEMPO_MAX = 400;
    // Turbo: alle Sekunden 6 schneller, ohne Ende. Zwischen 330 und 420 blenden die laufenden Linien aus.
    const linien = () => (stufe === "turbo" ? Math.max(0, Math.min(1, (420 - speed) / 90)) : 1);
    let stapel = [];   // gemischte Fragen; erst wenn alle dran waren, kommt eine Frage wieder
    const mische = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    let mode = "start";   // start · run · frage · weiter · dead · aus
    let p, obs, coins, speed, dist, score, holding, spawnIn, coinIn, scroll, last, leben, schutz, gerettet, frage;

    function resize() {
      const w = cv.clientWidth || 640, dpr = window.devicePixelRatio || 1;
      W = Math.max(320, Math.round(w / (cv.clientHeight || 240) * H));
      cv.width = Math.round(w * dpr);
      cv.height = Math.round((cv.clientHeight || 240) * dpr);
      scale = cv.height / H;
    }

    function reset() {
      p = { y: GROUND - SIZE, vy: 0, ground: true, jumpT: 0 };
      obs = []; coins = [];
      speed = TEMPO; dist = 0; score = 0; scroll = 0;
      spawnIn = 1.2; coinIn = 0.8; holding = false;
      leben = LEBEN; schutz = 0; gerettet = 0;   // schutz: Sekunden nach einem Treffer, in denen nichts passiert
    }

    function hud() {
      lebenEl.textContent = "❤".repeat(leben) + "♡".repeat(LEBEN - leben);
      lebenEl.title = T("Leben");
      punkteEl.textContent = T("Punkte") + ": " + Math.floor(score);
      rekordEl.textContent = "🏆 " + T("Rekord") + " " + T(NAME[stufe]) + ": " + best;
    }

    // Bestwert merken (seitenweit, über alle Lektionen)
    function merke() {
      const s = Math.floor(score);
      if (s > best) { best = s; store.set(REKORD[stufe], String(best)); return true; }
      return false;
    }
    const bestwert = () => `<p>🏆 ${T("Dein Bestwert")}: <strong>${best}</strong></p>`;

    // Wann die Anzeige zuletzt gewechselt hat: Wer gerade noch aufs Spielfeld klickt, um zu springen,
    // soll nicht aus Versehen einen Knopf treffen, der genau dort erscheint (z. B. „Lernblock neu starten“).
    let gezeigt = 0;
    const SPERRE = 1200;
    function zeige(html) { over.innerHTML = html; over.hidden = !html; feld.classList.remove("frage"); gezeigt = performance.now(); }

    // Am Handy ist das Spielfeld zu flach für die Stufen-Knöpfe: dann wächst das Feld mit (wie bei der Rettungsfrage)
    function passt() { if (over.scrollHeight > feld.clientHeight + 1) feld.classList.add("frage"); }

    function startScreen() {
      mode = "start";
      reset();
      zeige(`<p class="spiel-titel">${T("Zellen-Sprint")}</p><p>${T("Spring über die Fehler, sammle die ✔!")}</p>` +
        `<p>${T("Welche Stufe?")}</p>` +
        `<div class="spiel-stufen"><button type="button" class="btn spiel-go" data-s="normal">▶ ${T("Normal")}</button>` +
        `<button type="button" class="btn spiel-go" data-s="turbo">🔥 ${T("Turbo")} · ${T("wird immer schneller")}</button></div>` +
        `<p class="spiel-klein">🏆 ${T("Rekord")} ${T("Normal")}: ${rekordVon("normal") || "–"} · ${T("Turbo")}: ${rekordVon("turbo") || "–"}</p>`);
      passt();
    }

    function run(s = stufe) {
      if (api.uhr.rest() <= 0) return;
      stufe = s; best = rekordVon(s);
      reset();
      mode = "run";
      zeige("");
      last = performance.now();
      requestAnimationFrame(loop);
    }

    function crash(vorher = "") {
      mode = "dead";
      const s = Math.floor(score);
      const rekord = merke();
      hud();
      zeige(vorher + `<p class="spiel-titel">${rekord ? "🏆 " + T("Neuer Rekord!") : T("Alle Leben weg!")}</p>` +
        `<p>${T("Punkte")}: <strong>${s}</strong></p>` + (rekord ? "" : bestwert()) +
        `<div class="spiel-stufen"><button type="button" class="btn spiel-go" data-s="${stufe}">↺ ${T("Nochmal")} · ${T(NAME[stufe])}</button>` +
        (stufe === "normal" ? `<button type="button" class="btn secondary spiel-go" data-s="turbo">🔥 ${T("Turbo")}</button>`
          : `<button type="button" class="btn secondary spiel-go" data-s="normal">${T("Normal")}</button>`) + "</div>");
      passt();
    }

    // Rettungsfrage: Timer steht still (die Schleife läuft nicht), Antworten in neuer Reihenfolge
    function rettung() {
      mode = "frage";
      gerettet += 1;
      if (!stapel.length) stapel = mische(fragen);
      const f = stapel.pop();
      const reihe = mische(f.options.map((_, k) => k));
      frage = { f, reihe };
      zeige(`<p class="spiel-titel">💡 ${T("Rettung")} ${gerettet}/${RETTUNGEN}</p>` +
        `<p class="spiel-klein">${T("Beantworte die Frage richtig. Dann bekommst du ein Leben zurück.")}</p>` +
        `<p class="spiel-frage">${T(f.q)}</p>` +
        `<div class="spiel-antworten">${reihe.map((k) => `<button type="button" class="btn secondary spiel-antwort" data-k="${k}">${T(f.options[k])}</button>`).join("")}</div>` +
        `<button type="button" class="btn spiel-nein">${T("Nein danke")}</button>`);
      feld.classList.add("frage");
      // kein Fokus auf eine Antwort: wer beim Treffer noch die Leertaste hält, würde sonst ungewollt antworten
      if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
    }

    function antwort(k) {
      const f = frage.f;
      if (k === f.right) {
        mode = "weiter";
        zeige(`<p class="spiel-titel">✔ ${T("Richtig!")} ❤</p>` + (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          `<button type="button" class="btn spiel-weiter">▶ ${T("Weiter spielen")}</button>`);
        feld.classList.add("frage");
        const b = over.querySelector(".spiel-weiter"); if (b) b.focus({ preventScroll: true });
        return;
      }
      crash(`<p><strong>✘ ${T("Leider falsch.")}</strong> ${T("Richtig ist")}: ${T(f.options[f.right])}</p>` +
        (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : ""));
      feld.classList.add("frage");
    }

    function weiter() {
      leben = 1; schutz = 2;
      obs = obs.filter((o) => o.x > 60 + 220);   // Platz vor der Zelle, damit man nicht sofort wieder trifft
      mode = "run";
      zeige("");
      hud();
      last = performance.now();
      requestAnimationFrame(loop);
    }

    function jump() {
      if (mode !== "run") return;
      if (p.ground) { p.vy = -430; p.ground = false; p.jumpT = 0; }
    }

    function spawn() {
      const t = FEHLER[Math.floor(Math.random() * FEHLER.length)];
      const hoch = dist > 1500 && Math.random() < 0.25;   // später auch höhere Blöcke
      const w = 18 + t.length * 7;
      obs.push({ x: W + 20, w, h: hoch ? 46 : 26, t });
      const gap = Math.max(0.65, 1.5 - dist / 6000) + Math.random() * 0.7;
      spawnIn = gap;
    }

    function loop(now) {
      if (mode !== "run") return;
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // nur zählen, wenn das Spiel sichtbar ist (Reiter offen, Browser-Tab vorne)
      if (!el.offsetParent || document.hidden) { requestAnimationFrame(loop); return; }

      if (!api.uhr.verbrauche(dt)) { draw(); return; }   // Zeit um: die Auswahl übernimmt

      speed = stufe === "turbo" ? speed + dt * 6 : Math.min(TEMPO_MAX, speed + dt * (speed < TEMPO_MITTE ? 6 : 1.5));
      dist += speed * dt;
      score += speed * dt / 20;
      scroll = (scroll + speed * dt) % COL;

      // Springen: lang drücken = höher (weniger Schwerkraft am Anfang des Sprungs)
      p.jumpT += dt;
      const g = holding && p.vy < 0 && p.jumpT < 0.25 ? 900 : 1900;
      p.vy += g * dt;
      p.y += p.vy * dt;
      if (p.y >= GROUND - SIZE) { p.y = GROUND - SIZE; p.vy = 0; p.ground = true; }

      spawnIn -= dt; if (spawnIn <= 0) spawn();
      coinIn -= dt;
      if (coinIn <= 0) { coins.push({ x: W + 20, y: GROUND - 40 - Math.random() * 80 }); coinIn = 0.9 + Math.random() * 1.3; }
      obs.forEach((o) => { o.x -= speed * dt; });
      coins.forEach((m) => { m.x -= speed * dt; });
      obs = obs.filter((o) => o.x + o.w > -10);
      coins = coins.filter((m) => m.x > -20 && !m.got);

      const px = 60, pad = 4;
      schutz = Math.max(0, schutz - dt);
      for (const o of obs) {
        if (schutz || o.hit) continue;
        if (px + SIZE - pad > o.x && px + pad < o.x + o.w && p.y + SIZE - pad > GROUND - o.h) {
          o.hit = true;
          leben -= 1;
          hud();
          if (leben <= 0) { draw(); if (fragen.length && gerettet < RETTUNGEN) rettung(); else crash(); return; }
          schutz = 1.5;   // kurz unverwundbar, der Block blinkt
        }
      }
      for (const m of coins) {
        if (Math.abs(px + SIZE / 2 - m.x) < 22 && Math.abs(p.y + SIZE / 2 - m.y) < 22) { m.got = true; score += 10; }
      }
      draw();
      hud();
      requestAnimationFrame(loop);
    }

    function draw() {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      // Tabellenblatt
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#dfe5ec"; ctx.lineWidth = 1;
      const sicht = linien();
      ctx.globalAlpha = sicht;
      if (sicht) for (let x = -scroll; x < W; x += COL) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, GROUND); ctx.stroke(); }
      ctx.globalAlpha = 1;
      for (let y = ROW; y < GROUND; y += ROW) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // Spaltenköpfe A, B, C … laufen mit
      ctx.fillStyle = "#e8eef6"; ctx.fillRect(0, 0, W, ROW);
      ctx.fillStyle = "#5a6573"; ctx.font = "bold 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const first = Math.floor((dist - scroll + 0.0001) / COL);
      ctx.globalAlpha = sicht;
      if (sicht) for (let k = 0, x = -scroll; x < W; k++, x += COL) {
        const n = first + k;
        let s = "", m = n;
        do { s = String.fromCharCode(65 + (m % 26)) + s; m = Math.floor(m / 26) - 1; } while (m >= 0);
        ctx.fillText(s, x + COL / 2, ROW / 2);
      }
      ctx.globalAlpha = 1 - sicht;   // statt der Buchstaben: eine ruhige Tempo-Anzeige
      if (sicht < 1) ctx.fillText(T("Tempo") + " " + (Math.floor(speed / TEMPO * 10) / 10).toFixed(1).replace(".", ",") + "×", W / 2, ROW / 2);
      ctx.globalAlpha = 1;
      // Boden
      ctx.fillStyle = "#16324f"; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = "#9cc3ef"; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText("=SUMME(Spaß)", 12, GROUND + 20);

      // ✔ zum Sammeln
      ctx.font = "bold 20px system-ui, sans-serif"; ctx.textAlign = "center";
      coins.forEach((m) => {
        ctx.fillStyle = "#2e7d32"; ctx.beginPath(); ctx.arc(m.x, m.y, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText("✔", m.x, m.y + 1);
      });
      // Fehler-Blöcke
      ctx.font = "bold 11px ui-monospace, monospace";
      obs.forEach((o) => {
        ctx.fillStyle = "#fde2e1"; ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
        ctx.strokeStyle = "#c62828"; ctx.lineWidth = 2; ctx.strokeRect(o.x + 1, GROUND - o.h + 1, o.w - 2, o.h - 2);
        ctx.fillStyle = "#c62828"; ctx.fillText(o.t, o.x + o.w / 2, GROUND - o.h / 2 + 1);
      });
      // Spieler: die gelbe Zelle mit Ausfüllkästchen (blinkt nach einem Treffer)
      const px = 60;
      ctx.save();
      if (schutz && Math.floor(schutz * 8) % 2) ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#ffcc33"; ctx.fillRect(px, p.y, SIZE, SIZE);
      ctx.strokeStyle = "#16324f"; ctx.lineWidth = 3; ctx.strokeRect(px + 1.5, p.y + 1.5, SIZE - 3, SIZE - 3);
      ctx.fillStyle = "#16324f"; ctx.fillRect(px + SIZE - 5, p.y + SIZE - 5, 7, 7);
      // Risse: je verlorenem Leben mehr
      const risse = [
        [[0.15, 0], [0.4, 0.35], [0.3, 0.55], [0.5, 0.8]],
        [[1, 0.25], [0.7, 0.45], [0.75, 0.7], [0.55, 1]],
      ];
      ctx.strokeStyle = "#16324f"; ctx.lineWidth = 2; ctx.lineJoin = "round";
      risse.slice(0, LEBEN - leben).forEach((linie) => {
        ctx.beginPath();
        linie.forEach(([x, y], k) => { const X = px + x * SIZE, Y = p.y + y * SIZE; if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.stroke();
      });
      ctx.restore();
    }

    // Steuerung
    const down = (ev) => {
      if (mode !== "run") return;
      holding = true; jump();
      ev.preventDefault();
    };
    const up = () => { holding = false; };
    on(cv, "pointerdown", down);
    on(window, "pointerup", up);
    on(document, "keydown", (ev) => {
      if (!el.offsetParent || !(ev.key === " " || ev.key === "ArrowUp")) return;
      if (mode !== "run" && ev.target.closest && ev.target.closest("button, input, textarea, select, a")) return;   // Knopf: Leertaste drückt ihn
      ev.preventDefault();   // sonst scrollt die Leertaste die Seite (vor allem beim Gedrückthalten)
      if (ev.repeat) return;
      {
        if (mode === "run") { holding = true; jump(); ev.preventDefault(); }
        else if (mode === "start" || (mode === "dead" && performance.now() - gezeigt > SPERRE)) { const b = over.querySelector(".spiel-go"); if (b) { ev.preventDefault(); run(); } }
      }
    });
    on(document, "keyup", (ev) => { if (ev.key === " " || ev.key === "ArrowUp") holding = false; });
    on(over, "click", (ev) => {
      const go = ev.target.closest(".spiel-go");
      if (go) { if (mode === "start" || performance.now() - gezeigt > 500) run(go.dataset.s); }   // nach einem Treffer nicht aus Versehen die Stufe wechseln
      else if (ev.target.closest(".spiel-antwort, .spiel-nein") && performance.now() - gezeigt < SPERRE) return;   // galt noch dem Springen
      else if (ev.target.closest(".spiel-antwort") && mode === "frage") antwort(+ev.target.closest(".spiel-antwort").dataset.k);
      else if (ev.target.closest(".spiel-nein") && mode === "frage") crash();
      else if (ev.target.closest(".spiel-weiter") && mode === "weiter") weiter();
    });

    on(window, "resize", () => { resize(); draw(); });
    // Der Reiter ist anfangs versteckt: Größe erst messen, wenn er sichtbar wird
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(cv);
    ab.push(() => ro.disconnect());

    resize();
    startScreen();
    hud();
    draw();

    return {
      stop() {   // anderes Spiel gewählt oder Zeit um
        if (mode === "run" || mode === "frage" || mode === "weiter") merke();
        mode = "aus";
        ab.forEach((f) => f());
      },
    };
  }

  katalog.unshift({ id: "sprint", icon: "🏃", name: "Zellen-Sprint", info: "Spring über die Fehler, sammle die ✔!", start: zellenSprint });

  /* ---------------- Auswahl mit gemeinsamer Spielzeit ---------------- */
  /**
   * el: leeres div im Spielblock unter den Calc-Aufgaben
   * opts: { key: "k9-05" (wie beim Register), minuten: 5, nachfuellen: "check" (Register-Schritt, der die Zeit wieder auffüllt), after: "ueben",
   *         fragen: [{q, options, right, why}] (Rettungsfragen zur Lektion, optional) }
   */
  function Spiel(el, opts = {}) {
    const store = window.Kurs.store;
    const MAX = Math.round((opts.minuten || 5) * 60);
    const skey = "spiel:" + opts.key;
    let st = {};
    try { st = JSON.parse(store.get(skey) || "{}"); } catch (e) { st = {}; }
    if (typeof st.left !== "number") st.left = MAX;
    const save = () => store.set(skey, JSON.stringify(st));

    el.classList.add("spiel");
    el.innerHTML =
      '<div class="spiel-kopf"><span class="spiel-zeit"></span>' +
      `<button type="button" class="btn secondary spiel-wechsel" hidden>☰ ${T("Anderes Spiel")}</button></div>` +
      '<div class="spiel-wahl"></div><div class="spiel-buehne"></div>' +
      '<div class="spiel-feld spiel-ende" hidden><div class="spiel-over"></div></div>';
    const zeitEl = el.querySelector(".spiel-zeit");
    const wechselEl = el.querySelector(".spiel-wechsel");
    const wahl = el.querySelector(".spiel-wahl");
    const buehne = el.querySelector(".spiel-buehne");
    const ende = el.querySelector(".spiel-ende");
    const endeText = ende.querySelector(".spiel-over");
    let aktiv = null;   // laufendes Spiel { stop() }

    function fmtZeit(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
    const zeitAnzeige = () => { zeitEl.textContent = "⏱ " + T("Spielzeit") + " " + fmtZeit(st.left) + " " + T("für alle Spiele"); };

    const uhr = {
      rest: () => st.left,
      sichtbar: () => !!el.offsetParent && !document.hidden,
      verbrauche(dt) {
        if (st.left <= 0) return false;
        st.left -= dt;
        if (Math.floor(st.left) !== Math.floor(st.left + dt)) save();
        zeitAnzeige();
        if (st.left <= 0) { zeitUm(); return false; }
        return true;
      },
    };

    function stoppe() { if (aktiv) { aktiv.stop(); aktiv = null; } buehne.innerHTML = ""; }

    // Neue Spiele (neuBis: "JJJJ-MM-TT") stehen bis zu diesem Tag vorne und tragen ein NEU-Schild
    const istNeu = (g) => !!g.neuBis && new Date() < new Date(g.neuBis + "T23:59:59");
    const reihe = () => katalog.filter(istNeu).concat(katalog.filter((g) => !istNeu(g)));

    function zeigeWahl() {
      stoppe();
      ende.hidden = true; buehne.hidden = true; wahl.hidden = false; wechselEl.hidden = true;
      wahl.innerHTML = `<p class="spiel-wahl-frage">${T("Was möchtest du spielen?")}</p><div class="spiel-kacheln">` +
        reihe().map((g) => `<button type="button" class="spiel-kachel${istNeu(g) ? " neu" : ""}" data-id="${g.id}"><span class="spiel-kachel-icon">${g.icon}</span>` +
          (istNeu(g) ? `<span class="spiel-neu-schild">${T("NEU")}</span>` : "") +
          `<strong>${T(g.name)}</strong><span>${T(g.info)}</span></button>`).join("") + "</div>";
      zeitAnzeige();
    }

    function starte(id) {
      const g = katalog.find((x) => x.id === id);
      if (!g || st.left <= 0) return;
      stoppe();
      wahl.hidden = true; ende.hidden = true; buehne.hidden = false;
      wechselEl.hidden = katalog.length < 2;
      buehne.dataset.spiel = id;
      aktiv = g.start(buehne, { uhr, fragen: opts.fragen || [], T });
    }

    // Wann die Anzeige zuletzt gewechselt hat: Wer gerade noch aufs Spielfeld klickt,
    // soll nicht aus Versehen einen Knopf treffen, der genau dort erscheint (z. B. „Lernblock neu starten“).
    let gezeigt = 0;
    const SPERRE = 1200;
    function zeigeEnde(html) {
      endeText.innerHTML = html;
      wahl.hidden = true; buehne.hidden = true; ende.hidden = false; wechselEl.hidden = true;
      gezeigt = performance.now();
    }

    function zeitUm() {
      st.left = 0; save();
      stoppe();
      zeitAnzeige();
      if (st.redo) {   // „Lernblock neu starten“ wurde schon gedrückt
        zeigeEnde(`<p class="spiel-titel">⏱ ${T("Spielzeit vorbei!")}</p><p>${T("Schaff den Lernblock noch einmal bis zum Kurz-Check. Dann hast du wieder 5 Minuten.")}</p>`);
        return;
      }
      zeigeEnde(`<p class="spiel-titel">⏱ ${T("Spielzeit vorbei!")}</p>` +
        (document.querySelector("#ueben .badge.plus, #ueben .badge.expedition")
          ? `<p>${T("Super gemacht. Noch Zeit? Oben warten weitere Aufgaben in Calc.")}</p>` +
            `<button type="button" class="btn spiel-calc">${T("Zu den weiteren Aufgaben ↑")}</button>`
          : `<p>${T("Super gemacht.")}</p>`) +
        `<p class="spiel-klein">${T("Noch eine Runde? Dann arbeite den Lernblock noch einmal durch. Danach hast du wieder 5 Minuten.")}</p>` +
        `<button type="button" class="btn secondary spiel-neu">↺ ${T("Lernblock neu starten")}</button>`);
    }

    wahl.addEventListener("click", (ev) => { const k = ev.target.closest(".spiel-kachel"); if (k) starte(k.dataset.id); });
    wechselEl.addEventListener("click", zeigeWahl);
    ende.addEventListener("click", (ev) => {
      if (performance.now() - gezeigt < SPERRE && ev.target.closest(".spiel-calc, .spiel-neu, .spiel-neu-ja")) return;
      if (ev.target.closest(".spiel-calc")) {
        const block = opts.after && document.getElementById(opts.after);
        const plus = block && block.querySelector(".badge.plus, .badge.expedition");
        const after = plus ? plus.closest("h3") : block;
        if (after) after.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (ev.target.closest(".spiel-neu")) {   // erst nachfragen – es löscht den ganzen Lernblock
        zeigeEnde(`<p class="spiel-titel">↺ ${T("Lernblock neu starten?")}</p>` +
          `<p>${T("Alle Reiter werden wieder grau. Du fängst beim Start an.")}</p>` +
          `<button type="button" class="btn secondary spiel-neu-ja">${T("Ja, neu starten")}</button> ` +
          `<button type="button" class="btn spiel-neu-nein">${T("Nein, zurück")}</button>`);
      } else if (ev.target.closest(".spiel-neu-nein")) zeitUm();
      else if (ev.target.closest(".spiel-neu-ja")) {
        st.redo = true; save();
        store.set("register:" + opts.key, "{}");
        window.Kurs.sitzung.clear();
        location.hash = "";
        window.scrollTo(0, 0);
        location.reload();
      }
    });

    // Zeit wieder auffüllen, wenn der Lernblock nach „neu starten“ wieder geschafft ist
    document.addEventListener("register-done", (ev) => {
      if (ev.detail === (opts.nachfuellen || "check") && st.redo) {
        st.left = MAX; st.redo = false; save();
        zeigeWahl();
      }
    });

    // Spiele aus weiteren Dateien (defer) melden sich evtl. erst nach diesem Aufruf an
    const los = () => { if (st.left <= 0) zeitUm(); else zeigeWahl(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", los); else los();
  }

  window.Spiel = Spiel;
})();
