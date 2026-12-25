/* Calc-Kurs · Minispiel „Zahlen verschmelzen“ (für die Spieleauswahl in spiel.js). Idee aus der Spieleliste, 14.12.2026.
   Ein Tabellenblatt A–D × 1–4. Mit den Pfeiltasten, durch Wischen oder mit den Pfeilknöpfen rutschen alle Zahlen
   in eine Richtung. Treffen zwei gleiche Zahlen aufeinander, verschmelzen sie zu ihrer Summe (1+1 = 2, 2+2 = 4 …).
   Nach jedem Zug kommt eine neue 1 (manchmal eine 2) in eine leere Zelle.
   Calc-Bezug: Die Eingabezeile zeigt jede Verschmelzung als Formel, z. B. „B1: =8+8 → 16“.
   Punkte = Summe aller verschmolzenen Zahlen. Rekord = meiste Punkte (lokaler Speicher „spiel:rekord:verschmelzen“).
   Geht kein Zug mehr: bis zu zweimal pro Runde eine Rettungsfrage aus api.fragen. Richtig = die vier kleinsten Zahlen
   werden gelöscht (wie mit Entf), falsch = Runde vorbei.
   Die Spielzeit läuft nur, solange eine Runde läuft und die Seite sichtbar ist.
   Ruhig gestaltet: keine Animation, kein Ton. Neue und verschmolzene Zellen sind bis zum nächsten Zug umrandet.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";

  const N = 4;
  const SP = "ABCD";
  const RETTUNGEN = 2;
  const name = (r, c) => SP[c] + (r + 1);
  const mische = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Eine Reihe (4 Werte, in Zugrichtung geordnet) zusammenschieben. Gibt neue Reihe und die Verschmelzungen zurück.
  function schiebeReihe(reihe) {
    const zahlen = reihe.filter((v) => v);
    const neu = [], mischungen = [];
    for (let i = 0; i < zahlen.length; i++) {
      if (zahlen[i] === zahlen[i + 1]) { neu.push(zahlen[i] * 2); mischungen.push({ i: neu.length - 1, a: zahlen[i] }); i++; }
      else neu.push(zahlen[i]);
    }
    while (neu.length < N) neu.push(0);
    return { neu, mischungen };
  }

  // Zellen einer Reihe in Zugrichtung: für „links“ Zeile r von A nach D usw.
  function reihenFuer(richtung) {
    const out = [];
    for (let k = 0; k < N; k++) {
      const z = [];
      for (let j = 0; j < N; j++) {
        if (richtung === "links") z.push([k, j]);
        else if (richtung === "rechts") z.push([k, N - 1 - j]);
        else if (richtung === "hoch") z.push([j, k]);
        else z.push([N - 1 - j, k]);
      }
      out.push(z);
    }
    return out;
  }

  function verschmelzen(el, api) {
    const T = api.T;
    const store = window.Kurs.store;
    const fragen = api.fragen || [];
    const ab = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); ab.push(() => t.removeEventListener(e, f, o)); };
    let best = +(store.get("spiel:rekord:verschmelzen") || 0);

    let mode = "start";   // start · spiel · frage · ende · aus
    let feld, punkte, rettungen, markiert, neuZelle, bestStart = 0, stapel = [], uhrId = 0;

    el.innerHTML =
      '<div class="spiel-top"><span class="vs-punkte"></span><span class="vs-groesste"></span><span class="spiel-rekord"></span></div>' +
      '<div class="spiel-feld vs-over" hidden><div class="spiel-over"></div></div>' +
      '<div class="vs">' +
      `<div class="vs-eingabe"><span class="vs-fx">ƒx</span><span class="vs-formel" aria-live="polite"></span></div>` +
      '<table class="vs-brett" tabindex="0"></table>' +
      '<div class="vs-pfeile">' +
      `<button type="button" class="btn secondary vs-pfeil" data-r="hoch" aria-label="${T("nach oben")}">↑</button>` +
      `<button type="button" class="btn secondary vs-pfeil" data-r="links" aria-label="${T("nach links")}">←</button>` +
      `<button type="button" class="btn secondary vs-pfeil" data-r="runter" aria-label="${T("nach unten")}">↓</button>` +
      `<button type="button" class="btn secondary vs-pfeil" data-r="rechts" aria-label="${T("nach rechts")}">→</button>` +
      '</div></div>' +
      `<p class="note spiel-hilfe">${T("Alle Zahlen rutschen in eine Richtung: mit den Pfeiltasten, durch Wischen oder mit den Pfeilknöpfen.")} ` +
      `${T("Zwei gleiche Zahlen verschmelzen zu ihrer Summe. Wie groß wird deine größte Zahl?")}</p>`;
    const brett = el.querySelector(".vs-brett");
    const formel = el.querySelector(".vs-formel");
    const overBox = el.querySelector(".vs-over");
    const over = overBox.querySelector(".spiel-over");
    const punkteEl = el.querySelector(".vs-punkte");
    const groessteEl = el.querySelector(".vs-groesste");
    const rekordEl = el.querySelector(".spiel-rekord");
    const pfeile = el.querySelector(".vs-pfeile");

    let h = "<tr><th></th>" + [...SP].map((b) => `<th>${b}</th>`).join("") + "</tr>";
    for (let r = 0; r < N; r++) { h += `<tr><th>${r + 1}</th>`; for (let c = 0; c < N; c++) h += "<td></td>"; h += "</tr>"; }
    brett.innerHTML = h;
    const zelle = (r, c) => brett.rows[r + 1].cells[c + 1];

    function zeigeOver(html) { over.innerHTML = html; overBox.hidden = !html; }
    const groesste = () => Math.max(0, ...feld.flat());

    function hud() {
      punkteEl.textContent = "⭐ " + T("Punkte") + ": " + punkte;
      groessteEl.textContent = "🔝 " + T("Größte Zahl") + ": " + (groesste() || "–");
      rekordEl.textContent = "🏆 " + T("Rekord") + ": " + (best ? best + " " + T("Punkte") : "–");
      pfeile.querySelectorAll("button").forEach((b) => { b.disabled = mode !== "spiel"; });
    }

    function male() {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const v = feld[r][c], z = zelle(r, c);
        z.textContent = v || "";
        // Stufe 1–11 für die Hintergrundfarbe (1, 2, 4 … 1024+)
        z.className = v ? "w" + Math.min(11, Math.round(Math.log2(v)) + 1) : "";
        if (markiert.has(r + "," + c)) z.classList.add("verschmolzen");
        if (neuZelle && neuZelle[0] === r && neuZelle[1] === c) z.classList.add("neu");
      }
      hud();
    }

    function leere() { const l = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!feld[r][c]) l.push([r, c]); return l; }
    function neueZahl() {
      const l = leere();
      if (!l.length) return null;
      const [r, c] = l[Math.floor(Math.random() * l.length)];
      feld[r][c] = Math.random() < 0.85 ? 1 : 2;
      return [r, c];
    }

    function zugMoeglich() {
      if (leere().length) return true;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (c + 1 < N && feld[r][c] === feld[r][c + 1]) return true;
        if (r + 1 < N && feld[r][c] === feld[r + 1][c]) return true;
      }
      return false;
    }

    // ---- Spielzeit
    let tick = 0;
    function uhrAn() {
      uhrAus();
      tick = performance.now();
      uhrId = setInterval(() => {
        const jetzt = performance.now(), dt = (jetzt - tick) / 1000;
        tick = jetzt;
        if (mode !== "spiel" || !api.uhr.sichtbar()) return;
        api.uhr.verbrauche(dt);   // Zeit um → die Auswahl ruft stop()
      }, 250);
    }
    function uhrAus() { if (uhrId) clearInterval(uhrId); uhrId = 0; }

    function neu() {
      feld = Array.from({ length: N }, () => Array(N).fill(0));
      punkte = 0; rettungen = 0; markiert = new Set(); neuZelle = null; bestStart = best;
      neueZahl(); neueZahl();
      mode = "spiel";
      overBox.classList.remove("frage");
      zeigeOver("");
      formel.textContent = T("Schieb gleiche Zahlen zusammen!");
      male();
      uhrAn();
      brett.focus({ preventScroll: true });
    }

    function zug(richtung) {
      if (mode !== "spiel") return;
      const vorher = JSON.stringify(feld);
      const formeln = [];
      markiert = new Set();
      for (const reihe of reihenFuer(richtung)) {
        const { neu: werte, mischungen } = schiebeReihe(reihe.map(([r, c]) => feld[r][c]));
        reihe.forEach(([r, c], i) => { feld[r][c] = werte[i]; });
        mischungen.forEach(({ i, a }) => {
          const [r, c] = reihe[i];
          markiert.add(r + "," + c);
          punkte += a * 2;
          formeln.push(`${name(r, c)}: =${a}+${a} → ${a * 2}`);
        });
      }
      if (JSON.stringify(feld) === vorher) { formel.textContent = T("In diese Richtung rutscht nichts. Probier eine andere."); return; }
      neuZelle = neueZahl();
      formel.textContent = formeln.length ? formeln.join("  ·  ") : "";
      if (punkte > best) { best = punkte; store.set("spiel:rekord:verschmelzen", String(best)); }
      male();
      if (!zugMoeglich()) festgefahren();
    }

    function festgefahren() {
      mode = "ende";
      male();
      if (fragen.length && rettungen < RETTUNGEN) {
        zeigeOver(`<p class="spiel-titel">🧱 ${T("Kein Zug mehr möglich!")}</p>` +
          `<p>${T("Rettung")} ${rettungen + 1}/${RETTUNGEN}: ${T("Beantworte eine Frage. Richtig: Die vier kleinsten Zahlen werden gelöscht.")}</p>` +
          `<button type="button" class="btn vs-rettung">💡 ${T("Zur Frage")}</button> ` +
          `<button type="button" class="btn secondary vs-aufgeben">${T("Runde beenden")}</button>`);
        return;
      }
      ende();
    }

    function ende() {
      mode = "ende"; uhrAus();
      overBox.classList.remove("frage");
      const rekord = punkte > bestStart;
      zeigeOver(`<p class="spiel-titel">${rekord ? "🏆 " + T("Neuer Rekord!") : "🎉 " + T("Gut gespielt!")}</p>` +
        `<p>${T("Punkte")}: <strong>${punkte}</strong> · ${T("Größte Zahl")}: <strong>${groesste()}</strong></p>` +
        `<button type="button" class="btn vs-nochmal">↺ ${T("Nochmal")}</button>`);
    }

    // ---- Rettungsfrage
    let frage = null;
    function stelleFrage() {
      rettungen += 1;
      mode = "frage";
      if (!stapel.length) stapel = mische(fragen);
      frage = stapel.pop();
      const reihe = mische(frage.options.map((_, k) => k));
      zeigeOver(`<p class="spiel-titel">💡 ${T("Rettungsfrage")} ${rettungen}/${RETTUNGEN}</p>` +
        `<p class="spiel-frage">${T(frage.q)}</p>` +
        `<div class="spiel-antworten">${reihe.map((k) => `<button type="button" class="btn secondary spiel-antwort" data-k="${k}">${T(frage.options[k])}</button>`).join("")}</div>`);
      overBox.classList.add("frage");
    }

    function antwort(k) {
      const f = frage;
      if (k === f.right) {
        // die vier kleinsten Zahlen löschen
        const alle = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) alle.push([feld[r][c], r, c]);
        alle.sort((a, b) => a[0] - b[0]).slice(0, 4).forEach(([, r, c]) => { feld[r][c] = 0; });
        markiert = new Set(); neuZelle = null;
        zeigeOver(`<p class="spiel-titel">✔ ${T("Richtig!")}</p>` + (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          `<p>${T("Die vier kleinsten Zahlen sind gelöscht.")}</p>` +
          `<button type="button" class="btn vs-weiter">▶ ${T("Weiter spielen")}</button>`);
        over.dataset.danach = "spiel";
      } else {
        zeigeOver(`<p class="spiel-titel">✘ ${T("Leider falsch.")}</p><p>${T("Richtig ist")}: ${T(f.options[f.right])}</p>` +
          (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          `<button type="button" class="btn vs-weiter">▶ ${T("Weiter")}</button>`);
        over.dataset.danach = "ende";
      }
      const b = over.querySelector(".vs-weiter"); if (b) b.focus({ preventScroll: true });
    }

    function weiter() {
      overBox.classList.remove("frage");
      if (over.dataset.danach === "ende") { ende(); return; }
      zeigeOver("");
      mode = "spiel";
      formel.textContent = T("Platz gemacht – weiter geht's!");
      male();
      brett.focus({ preventScroll: true });
    }

    // ---- Steuerung: Pfeiltasten (nur wenn das Brett den Fokus hat), Wischen, Knöpfe
    const PFEIL = { ArrowUp: "hoch", ArrowDown: "runter", ArrowLeft: "links", ArrowRight: "rechts" };
    on(brett, "keydown", (ev) => { if (PFEIL[ev.key]) { ev.preventDefault(); zug(PFEIL[ev.key]); } });
    on(brett, "click", () => brett.focus({ preventScroll: true }));
    on(pfeile, "click", (ev) => { const b = ev.target.closest(".vs-pfeil"); if (b) { zug(b.dataset.r); if (!brett.hidden) brett.focus({ preventScroll: true }); } });
    let wisch = null;
    on(brett, "pointerdown", (ev) => { wisch = { x: ev.clientX, y: ev.clientY }; });
    on(brett, "pointerup", (ev) => {
      if (!wisch) return;
      const dx = ev.clientX - wisch.x, dy = ev.clientY - wisch.y;
      wisch = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;   // nur ein Tippen
      zug(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "rechts" : "links") : (dy > 0 ? "runter" : "hoch"));
    });
    on(brett, "pointercancel", () => { wisch = null; });
    on(over, "click", (ev) => {
      if (ev.target.closest(".vs-nochmal") && mode === "ende") neu();
      else if (ev.target.closest(".vs-los") && mode === "start") neu();
      else if (ev.target.closest(".vs-rettung") && mode === "ende") stelleFrage();
      else if (ev.target.closest(".vs-aufgeben") && mode === "ende") ende();
      else if (ev.target.closest(".spiel-antwort") && mode === "frage" && !over.querySelector(".vs-weiter")) antwort(+ev.target.closest(".spiel-antwort").dataset.k);
      else if (ev.target.closest(".vs-weiter") && mode === "frage") weiter();
    });

    // Startbild: leeres Brett, Knopf „Los!“ – die Zeit läuft erst ab dem Start
    feld = Array.from({ length: N }, () => Array(N).fill(0)); punkte = 0; markiert = new Set(); neuZelle = null;
    male();
    formel.textContent = "";
    zeigeOver(`<p class="spiel-titel">🧮 ${T("Zahlen verschmelzen")}</p>` +
      `<p>${T("Schieb gleiche Zahlen zusammen: 1 + 1 = 2, 2 + 2 = 4 …")}</p>` +
      `<button type="button" class="btn vs-los">▶ ${T("Los!")}</button>`);

    return {
      stop() {
        mode = "aus";
        uhrAus();
        ab.forEach((f) => f());
      },
    };
  }

  (window.SpielKatalog = window.SpielKatalog || []).push({
    id: "verschmelzen", icon: "🧮", name: "Zahlen verschmelzen", neuBis: "2027-03-31",
    info: "Schieb gleiche Zahlen zusammen, bis eine große Zahl entsteht.", start: verschmelzen,
  });
})();
