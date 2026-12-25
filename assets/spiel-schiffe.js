/* Calc-Kurs · Minispiel „Schiffe versenken“ (für die Spieleauswahl in spiel.js).
   Zwei Tabellenblätter A–H × 1–8: oben der Computer, unten die eigene Flotte.
   Geschossen wird mit Zellbezügen: „C4“ ins Namenfeld tippen und Enter – oder Zelle anklicken und „Feuer!“.
   So übt man nebenbei, wie Zellen heißen (erst die Spalte, dann die Zeile).
   Regeln: Schiffe 4, 3, 3, 2, 2 Felder, berühren sich nicht. Treffer = nochmal schießen.
   Ist ein Schiff versenkt, werden die Felder rundherum als Wasser markiert.
   Tipp-Frage (2× pro Spiel, aus api.fragen): richtig = der Radar zeigt ein Feld mit Schiff, falsch = der Computer ist dran.
   Die Spielzeit läuft nur, solange ein Spiel läuft und die Seite sichtbar ist (nicht während der Tipp-Frage).
   Ruhig gestaltet: keine Animation, kein Ton.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";

  const N = 8;
  const FLOTTE = [4, 3, 3, 2, 2];
  const SP = "ABCDEFGH";
  const TIPPS = 2;
  const name = (r, c) => SP[c] + (r + 1);
  const mische = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Flotte zufällig setzen: Schiffe berühren sich nicht (auch nicht über Eck)
  function verteile() {
    for (;;) {
      const belegt = Array.from({ length: N }, () => Array(N).fill(-1));
      const schiffe = [];
      let ok = true;
      for (const len of FLOTTE) {
        let gesetzt = false;
        for (let v = 0; v < 200 && !gesetzt; v++) {
          const quer = Math.random() < 0.5;
          const r0 = Math.floor(Math.random() * (quer ? N : N - len + 1));
          const c0 = Math.floor(Math.random() * (quer ? N - len + 1 : N));
          const zellen = [];
          for (let k = 0; k < len; k++) zellen.push(quer ? [r0, c0 + k] : [r0 + k, c0]);
          const frei = zellen.every(([r, c]) => {
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
              const rr = r + dr, cc = c + dc;
              if (rr >= 0 && rr < N && cc >= 0 && cc < N && belegt[rr][cc] >= 0) return false;
            }
            return true;
          });
          if (!frei) continue;
          zellen.forEach(([r, c]) => { belegt[r][c] = schiffe.length; });
          schiffe.push({ zellen, treffer: 0 });
          gesetzt = true;
        }
        if (!gesetzt) { ok = false; break; }
      }
      if (ok) return { belegt, schiffe, schuss: Array.from({ length: N }, () => Array(N).fill("")) };
    }
  }

  // Schuss auf ein Meer. Ergebnis: "wasser" · "treffer" · "versenkt" · "alle"
  function schiesse(m, r, c) {
    const i = m.belegt[r][c];
    if (i < 0) { m.schuss[r][c] = "w"; return "wasser"; }
    m.schuss[r][c] = "t";
    const s = m.schiffe[i];
    s.treffer += 1;
    if (s.treffer < s.zellen.length) return "treffer";
    s.zellen.forEach(([r1, c1]) => {
      m.schuss[r1][c1] = "v";
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r1 + dr, cc = c1 + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N && !m.schuss[rr][cc]) m.schuss[rr][cc] = "r";   // rundherum Wasser
      }
    });
    return m.schiffe.every((x) => x.treffer === x.zellen.length) ? "alle" : "versenkt";
  }

  // Ziel aus dem Namenfeld lesen: Buchstabe A–H, dann Zahl 1–8
  function lies(text) {
    const t = text.trim().toUpperCase().replace(/\s+/g, "");
    const m = /^([A-Z])(\d{1,2})$/.exec(t);
    if (!m) return /^\d+[A-Z]$/.test(t) ? { fehler: "dreh" } : { fehler: "form" };
    const c = SP.indexOf(m[1]), r = +m[2] - 1;
    if (c < 0 || r < 0 || r >= N) return { fehler: "rand" };
    return { r, c };
  }

  function schiffeVersenken(el, api) {
    const T = api.T;
    const store = window.Kurs.store;
    const fragen = api.fragen || [];
    const ab = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); ab.push(() => t.removeEventListener(e, f, o)); };
    let best = +(store.get("spiel:rekord:schiffe") || 0);   // wenigste Schüsse bis zum Sieg

    let mode = "start";   // start · du · computer · frage · ende · aus
    let gegner, meins, schuesse, tipps, ziel, zuletzt, radar, uhrId, stapel = [], kiZiele = [];

    el.innerHTML =
      '<div class="spiel-top"><span class="sv-schuesse"></span><span class="sv-rest"></span><span class="spiel-rekord"></span></div>' +
      '<div class="spiel-feld sv-over" hidden><div class="spiel-over"></div></div>' +
      '<div class="sv">' +
      `<div class="sv-box sv-gegner"><p class="sv-kopf">🎯 ${T("Meer vom Computer")}</p><table class="sv-brett"></table>` +
      `<div class="sv-namen"><label><span>${T("Namenfeld")}</span> <input type="text" class="sv-ziel" maxlength="3" autocomplete="off" spellcheck="false" aria-label="Namenfeld"></label>` +
      `<button type="button" class="btn sv-feuer">🔥 ${T("Feuer!")}</button>` +
      (fragen.length ? `<button type="button" class="btn secondary sv-tipp">💡 ${T("Tipp-Frage")} <span></span></button>` : "") + "</div>" +
      '<p class="sv-meldung" aria-live="polite"></p></div>' +
      `<div class="sv-box sv-meins"><p class="sv-kopf">🚢 ${T("Deine Flotte")}</p><table class="sv-brett"></table></div>` +
      '</div>' +
      `<p class="note spiel-hilfe">${T("Schieß mit einem Zellbezug: Tipp z. B. C4 ins Namenfeld und drück Enter. Oder klick eine Zelle an und dann auf „Feuer!“. Erst die Spalte (Buchstabe), dann die Zeile (Zahl).")} ` +
      `${T("Treffer = nochmal schießen. Das gilt auch für den Computer. Schiffe berühren sich nie, auch nicht an den Ecken.")}</p>`;
    const [brettG, brettM] = el.querySelectorAll(".sv-brett");
    const eingabe = el.querySelector(".sv-ziel");
    const feuerEl = el.querySelector(".sv-feuer");
    const tippEl = el.querySelector(".sv-tipp");
    const meldung = el.querySelector(".sv-meldung");
    const overBox = el.querySelector(".sv-over");
    const over = overBox.querySelector(".spiel-over");
    const schuesseEl = el.querySelector(".sv-schuesse");
    const restEl = el.querySelector(".sv-rest");
    const rekordEl = el.querySelector(".spiel-rekord");

    function tabelle(t) {
      let h = "<tr><th></th>" + [...SP].map((b) => `<th>${b}</th>`).join("") + "</tr>";
      for (let r = 0; r < N; r++) {
        h += `<tr><th>${r + 1}</th>`;
        for (let c = 0; c < N; c++) h += `<td data-r="${r}" data-c="${c}"></td>`;
        h += "</tr>";
      }
      t.innerHTML = h;
    }
    tabelle(brettG); tabelle(brettM);
    const zelle = (t, r, c) => t.rows[r + 1].cells[c + 1];

    const versenktZahl = (m) => m.schiffe.filter((s) => s.treffer === s.zellen.length).length;

    function hud() {
      schuesseEl.textContent = T("Schüsse") + ": " + schuesse;
      restEl.textContent = "🚢 " + T("Schiffe übrig") + ": " + T("Computer") + " " + (FLOTTE.length - versenktZahl(gegner)) + " · " + T("du") + " " + (FLOTTE.length - versenktZahl(meins));
      rekordEl.textContent = "🏆 " + T("Rekord") + ": " + (best ? best + " " + T("Schüsse") : "–");
      if (tippEl) {
        tippEl.querySelector("span").textContent = (TIPPS - tipps) + "×";
        tippEl.disabled = mode !== "du" || tipps >= TIPPS;
      }
      feuerEl.disabled = mode !== "du";
      eingabe.disabled = mode !== "du";
      el.querySelector(".sv-gegner").classList.toggle("dran", mode === "du");
    }

    const SYMBOL = { w: "·", r: "·", t: "✖", v: "✖" };
    function male() {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = gegner.schuss[r][c], zg = zelle(brettG, r, c);
        zg.className = "sv-z" + (g ? " s-" + g : "") + (mode === "ende" && !g && gegner.belegt[r][c] >= 0 ? " s-schiff" : "") +
          (radar && radar[0] === r && radar[1] === c && !g ? " s-radar" : "") +
          (ziel && ziel[0] === r && ziel[1] === c ? " ziel" : "") +
          (zuletzt && zuletzt.wer === "du" && zuletzt.r === r && zuletzt.c === c ? " neu" : "");
        zg.textContent = SYMBOL[g] || (radar && radar[0] === r && radar[1] === c ? "?" : "");
        const m = meins.schuss[r][c], zm = zelle(brettM, r, c);
        zm.className = "sv-z" + (meins.belegt[r][c] >= 0 ? " s-schiff" : "") + (m ? " s-" + m : "") +
          (zuletzt && zuletzt.wer === "pc" && zuletzt.r === r && zuletzt.c === c ? " neu" : "");
        zm.textContent = SYMBOL[m] || "";
      }
      hud();
    }

    function sag(html) { meldung.innerHTML = html; }

    function zeigeOver(html) { over.innerHTML = html; overBox.hidden = !html; }

    // ---- Spielzeit: läuft nur im Spiel (du / computer), nicht bei Start, Tipp-Frage, Ende
    let tick = 0;
    function uhrAn() {
      uhrAus();
      tick = performance.now();
      uhrId = setInterval(() => {
        const jetzt = performance.now(), dt = (jetzt - tick) / 1000;
        tick = jetzt;
        if (mode !== "du" && mode !== "computer") return;
        if (!api.uhr.sichtbar()) return;
        api.uhr.verbrauche(dt);   // Zeit um → die Auswahl ruft stop()
      }, 250);
    }
    function uhrAus() { if (uhrId) clearInterval(uhrId); uhrId = 0; }

    function neu() {
      gegner = verteile(); meins = verteile();
      schuesse = 0; tipps = 0; ziel = null; zuletzt = null; radar = null; kiZiele = [];
      mode = "start";
      eingabe.value = "";
      male();
      overBox.classList.remove("frage");
      zeigeOver("");
      startKnoepfe();
    }

    function startKnoepfe() {
      sag(`${T("Deine Flotte ist bereit.")} <button type="button" class="btn secondary sv-mischen">🔀 ${T("Neu verteilen")}</button> ` +
        `<button type="button" class="btn sv-los">▶ ${T("Los!")}</button>`);
    }

    function los() {
      mode = "du";
      uhrAn();
      male();
      sag(T("Du bist dran. Wohin schießt du?"));
      eingabe.focus({ preventScroll: true });
    }

    const ERG = { wasser: "Wasser.", treffer: "Treffer!", versenkt: "Treffer – versenkt!", alle: "Treffer – versenkt!" };

    function feuer() {
      if (mode !== "du") return;
      let r, c;
      if (eingabe.value.trim()) {
        const z = lies(eingabe.value);
        if (z.fehler === "dreh") { sag("✘ " + T("Andersherum: erst der Buchstabe (Spalte), dann die Zahl (Zeile). Zum Beispiel C4.")); return; }
        if (z.fehler === "rand") { sag("✘ " + T("Diese Zelle gibt es hier nicht. Das Meer geht nur von A bis H und von 1 bis 8.")); return; }
        if (z.fehler) { sag("✘ " + T("So heißt keine Zelle. Erst der Buchstabe (Spalte), dann die Zahl (Zeile). Zum Beispiel C4.")); return; }
        ({ r, c } = z);
      } else if (ziel) [r, c] = ziel;
      else { sag(T("Tipp eine Zelle ins Namenfeld, z. B. C4. Oder klick eine Zelle an.")); eingabe.focus({ preventScroll: true }); return; }
      if (gegner.schuss[r][c] === "r") { sag(T("Hier ist sicher Wasser:") + " <strong>" + name(r, c) + "</strong>. " + T("Schiffe berühren sich nie.")); return; }
      if (gegner.schuss[r][c]) { sag(T("Da ist schon geschossen:") + " <strong>" + name(r, c) + "</strong>. " + T("Such dir eine andere Zelle.")); return; }

      schuesse += 1;
      const e = schiesse(gegner, r, c);
      zuletzt = { wer: "du", r, c };
      ziel = null; eingabe.value = "";
      if (radar && radar[0] === r && radar[1] === c) radar = null;
      if (e === "alle") { male(); return gewonnen(); }
      male();
      sag(`${T("Du schießt auf")} <strong>${name(r, c)}</strong>: ${T(ERG[e])}` + (e === "wasser" ? "" : " " + T("Du darfst nochmal.")));
      if (e === "wasser") pcZug();
      else eingabe.focus({ preventScroll: true });
    }

    // ---- Computer: sucht zufällig. Nach einem Treffer schießt er nur jedes zweite Mal gezielt daneben weiter.
    // So ist er schlagbar: im Mittel braucht er etwa 38 Schüsse (gezielt immer: 34, mit Schachbrett-Suche: 32).
    function pcWahl() {
      const offen = (r, c) => r >= 0 && r < N && c >= 0 && c < N && !meins.schuss[r][c];
      let treffer = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (meins.schuss[r][c] === "t") treffer.push([r, c]);
      if (treffer.length && Math.random() < 0.5) {
        // nur die Treffer, die mit dem ersten zusammenhängen (= dasselbe Schiff; Schiffe berühren sich nicht)
        const kette = [treffer[0]];
        for (let k = 0; k < kette.length; k++) {
          const [r, c] = kette[k];
          [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => {
            if (treffer.some(([a, b]) => a === rr && b === cc) && !kette.some(([a, b]) => a === rr && b === cc)) kette.push([rr, cc]);
          });
        }
        treffer = kette;
        let kand = [];
        if (treffer.length > 1) {   // Richtung bekannt: an den Enden der Reihe weiter
          const quer = treffer[0][0] === treffer[1][0];
          const reihe = treffer.slice().sort((a, b) => quer ? a[1] - b[1] : a[0] - b[0]);
          const a = reihe[0], b = reihe[reihe.length - 1];
          kand = quer ? [[a[0], a[1] - 1], [b[0], b[1] + 1]] : [[a[0] - 1, a[1]], [b[0] + 1, b[1]]];
        } else {
          const [r, c] = treffer[0];
          kand = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
        }
        kand = mische(kand.filter(([r, c]) => offen(r, c)));
        if (kand.length) return kand[0];
      }
      const frei = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (offen(r, c)) frei.push([r, c]);
      return frei[Math.floor(Math.random() * frei.length)];
    }

    let pcId = 0;
    function pcZug() {
      mode = "computer";
      hud();
      pcId = setTimeout(() => {
        if (mode !== "computer") return;
        const [r, c] = pcWahl();
        const e = schiesse(meins, r, c);
        zuletzt = { wer: "pc", r, c };
        male();
        sag(`${T("Der Computer schießt auf")} <strong>${name(r, c)}</strong>: ${T(ERG[e])}`);
        if (e === "alle") return verloren();
        if (e === "wasser") {
          pcId = setTimeout(() => {
            if (mode !== "computer") return;
            mode = "du"; male();
            sag(`${T("Der Computer schießt auf")} <strong>${name(r, c)}</strong>: ${T("Wasser.")} ${T("Du bist dran.")}`);
            eingabe.focus({ preventScroll: true });
          }, 700);
        } else pcZug();
      }, 900);
    }

    function merke() {
      if (!best || schuesse < best) { best = schuesse; store.set("spiel:rekord:schiffe", String(best)); return true; }
      return false;
    }

    function gewonnen() {
      mode = "ende"; uhrAus();
      const rekord = merke();
      male();
      sag("");
      zeigeOver(`<p class="spiel-titel">${rekord ? "🏆 " + T("Neuer Rekord!") : "🎉 " + T("Gewonnen!")}</p>` +
        `<p>${T("Du hast alle Schiffe versenkt.")} ${T("Schüsse")}: <strong>${schuesse}</strong></p>` +
        `<p class="spiel-klein">${T("Je weniger Schüsse, desto besser.")}</p>` +
        `<button type="button" class="btn sv-nochmal">↺ ${T("Nochmal")}</button>`);
    }

    function verloren() {
      mode = "ende"; uhrAus();
      male();   // im Ende-Modus zeigt das Meer vom Computer seine übrigen Schiffe
      const rest = FLOTTE.length - versenktZahl(gegner);
      zeigeOver(`<p class="spiel-titel">${T("Der Computer war schneller!")}</p>` +
        `<p>${T("Er hatte noch")} <strong>${rest}</strong> ${rest === 1 ? T("Schiff übrig.") : T("Schiffe übrig.")}</p>` +
        `<p class="spiel-klein">${T("Im Meer vom Computer siehst du jetzt, wo seine Schiffe lagen.")}</p>` +
        `<button type="button" class="btn sv-nochmal">↺ ${T("Nochmal")}</button>`);
    }

    // ---- Tipp-Frage
    let frage = null;
    function tippFrage() {
      if (mode !== "du" || tipps >= TIPPS || !fragen.length) return;
      tipps += 1;
      mode = "frage";
      if (!stapel.length) stapel = mische(fragen);
      const f = stapel.pop();
      const reihe = mische(f.options.map((_, k) => k));
      frage = f;
      hud();
      zeigeOver(`<p class="spiel-titel">💡 ${T("Tipp-Frage")} ${tipps}/${TIPPS}</p>` +
        `<p class="spiel-klein">${T("Richtig: Der Radar zeigt dir ein Feld mit Schiff. Falsch: Der Computer ist dran.")}</p>` +
        `<p class="spiel-frage">${T(f.q)}</p>` +
        `<div class="spiel-antworten">${reihe.map((k) => `<button type="button" class="btn secondary spiel-antwort" data-k="${k}">${T(f.options[k])}</button>`).join("")}</div>`);
      overBox.classList.add("frage");
    }

    function antwort(k) {
      const f = frage;
      if (k === f.right) {
        const kand = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (gegner.belegt[r][c] >= 0 && !gegner.schuss[r][c]) kand.push([r, c]);
        radar = kand[Math.floor(Math.random() * kand.length)] || null;
        zeigeOver(`<p class="spiel-titel">✔ ${T("Richtig!")}</p>` + (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          (radar ? `<p>📡 ${T("Der Radar findet ein Schiff auf")} <strong>${name(radar[0], radar[1])}</strong>.</p>` : "") +
          `<button type="button" class="btn sv-weiter">▶ ${T("Weiter spielen")}</button>`);
        over.dataset.danach = "du";
      } else {
        zeigeOver(`<p class="spiel-titel">✘ ${T("Leider falsch.")}</p><p>${T("Richtig ist")}: ${T(f.options[f.right])}</p>` +
          (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          `<button type="button" class="btn sv-weiter">▶ ${T("Weiter – der Computer ist dran")}</button>`);
        over.dataset.danach = "computer";
      }
      const b = over.querySelector(".sv-weiter"); if (b) b.focus({ preventScroll: true });
    }

    function weiter() {
      overBox.classList.remove("frage");
      zeigeOver("");
      if (over.dataset.danach === "computer") { male(); pcZug(); return; }
      mode = "du"; male();
      sag(T("Du bist dran. Wohin schießt du?"));
      eingabe.focus({ preventScroll: true });
    }

    // ---- Steuerung
    on(brettG, "click", (ev) => {
      const td = ev.target.closest("td");
      if (!td || mode !== "du") return;
      const r = +td.dataset.r, c = +td.dataset.c;
      if (ziel && ziel[0] === r && ziel[1] === c) return feuer();   // zweiter Klick auf dieselbe Zelle = Feuer
      ziel = [r, c];
      eingabe.value = name(r, c);   // wie in Calc: das Namenfeld zeigt die markierte Zelle
      male();
    });
    on(eingabe, "keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); feuer(); } });
    on(eingabe, "input", () => { ziel = null; male(); });
    on(feuerEl, "click", feuer);
    if (tippEl) on(tippEl, "click", tippFrage);
    on(meldung, "click", (ev) => {
      if (ev.target.closest(".sv-mischen") && mode === "start") { meins = verteile(); male(); startKnoepfe(); }
      else if (ev.target.closest(".sv-los") && mode === "start") los();
    });
    on(over, "click", (ev) => {
      if (ev.target.closest(".sv-nochmal") && mode === "ende") neu();
      else if (ev.target.closest(".spiel-antwort") && mode === "frage" && over.querySelector(".sv-weiter") === null) antwort(+ev.target.closest(".spiel-antwort").dataset.k);
      else if (ev.target.closest(".sv-weiter") && mode === "frage") weiter();
    });

    neu();

    return {
      stop() {
        mode = "aus";
        uhrAus();
        clearTimeout(pcId);
        ab.forEach((f) => f());
      },
    };
  }

  (window.SpielKatalog = window.SpielKatalog || []).push({
    id: "schiffe", icon: "🚢", name: "Schiffe versenken", neuBis: "2027-02-28",
    info: "Schieß mit Zellbezügen wie C4 auf die Flotte vom Computer.", start: schiffeVersenken,
  });
})();
