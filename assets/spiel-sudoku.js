/* Calc-Kurs · Minispiel „Sudoku“ (für die Spieleauswahl in spiel.js). Wunsch der Lehrkraft, 14.12.2026.
   Ein Tabellenblatt mit Spalten A–D bzw. A–F und Zeilen 1–4 bzw. 1–6:
   4×4 (Zahlen 1–4, Kästen 2×2) für eine schnelle Runde, 6×6 (Zahlen 1–6, Kästen 2 Zeilen × 3 Spalten) zum Knobeln.
   Regel: In jeder Zeile, jeder Spalte und jedem Kasten steht jede Zahl genau einmal.
   Bedienen wie in Calc: Zelle anklicken (das Namenfeld zeigt die Adresse) oder eine Adresse ins Namenfeld tippen und Enter,
   Zahl tippen oder auf die Zahlenknöpfe, Pfeiltasten bewegen die Markierung, Entf/⌫ löscht.
   Doppelte Zahlen in Zeile, Spalte oder Kasten werden sofort markiert (✘), damit niemand lange in die falsche Richtung rechnet.
   Tipp-Frage (2× pro Rätsel, aus api.fragen): richtig = eine leere Zelle wird richtig ausgefüllt.
   Jedes Rätsel hat genau eine Lösung (beim Erzeugen mit einem kleinen Löser geprüft).
   Rekord: kürzeste Zeit je Größe (lokaler Speicher „spiel:rekord:sudoku4“ / „…sudoku6“).
   Die Spielzeit läuft nur, solange ein Rätsel läuft und die Seite sichtbar ist (nicht bei Tipp-Frage oder Ende).
   Ruhig gestaltet: keine Animation, kein Ton.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";

  const TIPPS = 2;
  const SP = "ABCDEF";
  const GROESSE = {
    4: { n: 4, kr: 2, kk: 2, rest: 6 },    // Kasten 2 Zeilen × 2 Spalten, höchstens 6 Vorgaben stehen lassen (wenn eindeutig)
    6: { n: 6, kr: 2, kk: 3, rest: 13 },   // Kasten 2 Zeilen × 3 Spalten
  };
  const mische = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const name = (r, c) => SP[c] + (r + 1);

  // Lösung erzeugen: Grundmuster, dann Zahlen, Zeilen im Band, Bänder, Spalten im Stapel und Stapel mischen
  function loesung(g) {
    const { n, kr, kk } = g;
    const basis = (r, c) => ((kk * (r % kr) + Math.floor(r / kr) + c) % n);
    const zahlen = mische([...Array(n)].map((_, i) => i + 1));
    const reihen = [];
    mische([...Array(n / kr)].map((_, i) => i)).forEach((b) => mische([...Array(kr)].map((_, i) => i)).forEach((k) => reihen.push(b * kr + k)));
    const spalten = [];
    mische([...Array(n / kk)].map((_, i) => i)).forEach((s) => mische([...Array(kk)].map((_, i) => i)).forEach((k) => spalten.push(s * kk + k)));
    return reihen.map((r) => spalten.map((c) => zahlen[basis(r, c)]));
  }

  const kastenVon = (g, r, c) => Math.floor(r / g.kr) * (g.n / g.kk) + Math.floor(c / g.kk);

  // Zählt Lösungen (bis höchstens 2) – für „genau eine Lösung“
  function anzahlLoesungen(g, feld) {
    const f = feld.map((z) => z.slice());
    let anzahl = 0;
    const passt = (r, c, v) => {
      for (let i = 0; i < g.n; i++) if (f[r][i] === v || f[i][c] === v) return false;
      const r0 = Math.floor(r / g.kr) * g.kr, c0 = Math.floor(c / g.kk) * g.kk;
      for (let i = 0; i < g.kr; i++) for (let j = 0; j < g.kk; j++) if (f[r0 + i][c0 + j] === v) return false;
      return true;
    };
    (function los() {
      if (anzahl > 1) return;
      for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) {
        if (f[r][c]) continue;
        for (let v = 1; v <= g.n; v++) if (passt(r, c, v)) { f[r][c] = v; los(); f[r][c] = 0; }
        return;
      }
      anzahl += 1;
    })();
    return anzahl;
  }

  function raetsel(g) {
    const l = loesung(g);
    const feld = l.map((z) => z.slice());
    let vorgaben = g.n * g.n;
    for (const k of mische([...Array(g.n * g.n)].map((_, i) => i))) {
      if (vorgaben <= g.rest) break;
      const r = Math.floor(k / g.n), c = k % g.n, v = feld[r][c];
      feld[r][c] = 0;
      if (anzahlLoesungen(g, feld) !== 1) feld[r][c] = v; else vorgaben -= 1;
    }
    return { loesung: l, vorgabe: feld };
  }

  function sudoku(el, api) {
    const T = api.T;
    const store = window.Kurs.store;
    const fragen = api.fragen || [];
    const ab = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); ab.push(() => t.removeEventListener(e, f, o)); };

    let mode = "start";   // start · spiel · frage · ende · aus
    let g, rz, werte, sel, zeit, tipps, geholfen, stapel = [], uhrId = 0;

    el.innerHTML =
      '<div class="spiel-top"><span class="sd-zeit"></span><span class="sd-frei"></span><span class="spiel-rekord"></span></div>' +
      '<div class="spiel-feld sd-over" hidden><div class="spiel-over"></div></div>' +
      '<div class="sd">' +
      `<div class="sd-namen"><label><span>${T("Namenfeld")}</span> <input type="text" class="sd-name" maxlength="3" autocomplete="off" spellcheck="false" aria-label="Namenfeld"></label></div>` +
      '<table class="sd-brett" tabindex="0"></table>' +
      '<div class="sd-tasten"></div>' +
      '<p class="sd-meldung" aria-live="polite"></p>' +
      '</div>' +
      `<p class="note spiel-hilfe">${T("In jeder Zeile, jeder Spalte und jedem dicken Kasten steht jede Zahl genau einmal.")} ` +
      `${T("Klick eine Zelle an und tipp eine Zahl. Oder tipp eine Adresse wie B3 ins Namenfeld und drück Enter.")}</p>`;
    const brett = el.querySelector(".sd-brett");
    const tasten = el.querySelector(".sd-tasten");
    const namenfeld = el.querySelector(".sd-name");
    const meldung = el.querySelector(".sd-meldung");
    const overBox = el.querySelector(".sd-over");
    const over = overBox.querySelector(".spiel-over");
    const zeitEl = el.querySelector(".sd-zeit");
    const freiEl = el.querySelector(".sd-frei");
    const rekordEl = el.querySelector(".spiel-rekord");
    const sdBox = el.querySelector(".sd");

    const fmt = (s) => { s = Math.floor(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
    const rekordKey = () => "spiel:rekord:sudoku" + g.n;
    const rekord = () => +(store.get(rekordKey()) || 0);
    function sag(html) { meldung.innerHTML = html; }
    function zeigeOver(html) { over.innerHTML = html; overBox.hidden = !html; }

    // Doppelte Zahlen finden (Zeile, Spalte, Kasten)
    function doppelte() {
      const d = new Set();
      for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) {
        const v = werte[r][c];
        if (!v) continue;
        for (let r2 = 0; r2 < g.n; r2++) for (let c2 = 0; c2 < g.n; c2++) {
          if ((r2 === r && c2 === c) || werte[r2][c2] !== v) continue;
          if (r2 === r || c2 === c || kastenVon(g, r2, c2) === kastenVon(g, r, c)) d.add(r + "," + c);
        }
      }
      return d;
    }
    const frei = () => werte.flat().filter((v) => !v).length;

    function hud() {
      zeitEl.textContent = "⏱ " + T("Deine Zeit") + ": " + fmt(zeit);
      freiEl.textContent = "▦ " + T("Leere Zellen") + ": " + frei();
      const b = rekord();
      rekordEl.textContent = "🏆 " + T("Rekord") + " " + g.n + "×" + g.n + ": " + (b ? fmt(b) : "–");
      const tb = tasten.querySelector(".sd-tipp");
      if (tb) { tb.querySelector("span").textContent = (TIPPS - tipps) + "×"; tb.disabled = mode !== "spiel" || tipps >= TIPPS; }
      tasten.querySelectorAll(".sd-zahl, .sd-loeschen").forEach((b2) => { b2.disabled = mode !== "spiel"; });
    }

    function baueBrett() {
      let h = "<tr><th></th>" + [...SP.slice(0, g.n)].map((b) => `<th>${b}</th>`).join("") + "</tr>";
      for (let r = 0; r < g.n; r++) {
        h += `<tr><th>${r + 1}</th>`;
        for (let c = 0; c < g.n; c++) {
          const kl = [];
          if (c % g.kk === 0 && c) kl.push("kl");          // dicke Linie links: neuer Kasten
          if (r % g.kr === 0 && r) kl.push("ko");          // dicke Linie oben
          h += `<td data-r="${r}" data-c="${c}" class="${kl.join(" ")}"></td>`;
        }
        h += "</tr>";
      }
      brett.innerHTML = h;
      brett.className = "sd-brett n" + g.n;
      tasten.innerHTML = [...Array(g.n)].map((_, i) => `<button type="button" class="btn secondary sd-zahl" data-v="${i + 1}">${i + 1}</button>`).join("") +
        `<button type="button" class="btn secondary sd-loeschen" aria-label="${T("Löschen")}">⌫</button>` +
        (fragen.length ? `<button type="button" class="btn secondary sd-tipp">💡 ${T("Tipp-Frage")} <span></span></button>` : "");
    }
    const zelle = (r, c) => brett.rows[r + 1].cells[c + 1];

    function male() {
      const d = doppelte();
      for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) {
        const z = zelle(r, c), v = werte[r][c];
        z.textContent = v ? (d.has(r + "," + c) ? "✘" + v : String(v)) : "";
        z.classList.toggle("vorgabe", !!rz.vorgabe[r][c]);
        z.classList.toggle("doppelt", d.has(r + "," + c));
        z.classList.toggle("geholfen", geholfen.has(r + "," + c));
        z.classList.toggle("ziel", !!sel && sel[0] === r && sel[1] === c);
        z.classList.toggle("linie", mode === "spiel" && !!sel && (sel[0] === r || sel[1] === c) && !(sel[0] === r && sel[1] === c));
      }
      if (sel && document.activeElement !== namenfeld) namenfeld.value = name(sel[0], sel[1]);
      hud();
    }

    // ---- Spielzeit: läuft nur, solange gerätselt wird
    let tick = 0;
    function uhrAn() {
      uhrAus();
      tick = performance.now();
      uhrId = setInterval(() => {
        const jetzt = performance.now(), dt = (jetzt - tick) / 1000;
        tick = jetzt;
        if (mode !== "spiel" || !api.uhr.sichtbar()) return;
        zeit += dt;
        hud();
        api.uhr.verbrauche(dt);   // Zeit um → die Auswahl ruft stop()
      }, 250);
    }
    function uhrAus() { if (uhrId) clearInterval(uhrId); uhrId = 0; }

    function startWahl() {
      mode = "start"; uhrAus();
      sdBox.hidden = true;
      zeitEl.textContent = ""; freiEl.textContent = ""; rekordEl.textContent = "";
      const r4 = +(store.get("spiel:rekord:sudoku4") || 0), r6 = +(store.get("spiel:rekord:sudoku6") || 0);
      zeigeOver(`<p class="spiel-titel">🔢 ${T("Sudoku")}</p><p>${T("Welche Größe?")}</p>` +
        `<div class="sd-wahl"><button type="button" class="btn sd-start" data-n="4">4×4 · ${T("schnell")}</button>` +
        `<button type="button" class="btn sd-start" data-n="6">6×6 · ${T("zum Knobeln")}</button></div>` +
        `<p class="spiel-klein">🏆 ${T("Rekord")} 4×4: ${r4 ? fmt(r4) : "–"} · 6×6: ${r6 ? fmt(r6) : "–"}</p>`);
    }

    function neu(n) {
      g = GROESSE[n];
      rz = raetsel(g);
      werte = rz.vorgabe.map((z) => z.slice());
      zeit = 0; tipps = 0; geholfen = new Set();
      sel = null;
      for (let r = 0; r < g.n && !sel; r++) for (let c = 0; c < g.n && !sel; c++) if (!werte[r][c]) sel = [r, c];
      baueBrett();
      sdBox.hidden = false;
      zeigeOver("");
      mode = "spiel";
      male();
      sag(T("Los geht's! Die grauen Zahlen sind vorgegeben."));
      uhrAn();
      brett.focus({ preventScroll: true });
    }

    function setze(v) {
      if (mode !== "spiel" || !sel) return;
      const [r, c] = sel;
      if (rz.vorgabe[r][c]) { sag(T("Diese Zahl ist vorgegeben. Die kannst du nicht ändern.")); return; }
      if (geholfen.has(r + "," + c)) { sag(T("Diese Zahl hat dir die Tipp-Frage geschenkt. Sie stimmt sicher.")); return; }
      werte[r][c] = v;
      const d = doppelte();
      male();
      if (v && d.has(r + "," + c)) sag("✘ " + T("Die Zahl") + " " + v + " " + T("steht in dieser Zeile, Spalte oder diesem Kasten schon."));
      else sag(v ? `<strong>${name(r, c)}</strong>: ${v}` : "");
      if (!frei() && !d.size) fertig();
    }

    function bewege(dr, dc) {
      if (!sel) sel = [0, 0];
      sel = [Math.min(g.n - 1, Math.max(0, sel[0] + dr)), Math.min(g.n - 1, Math.max(0, sel[1] + dc))];
      male();
    }

    function geheZu(text) {
      const t = text.trim().toUpperCase().replace(/\s+/g, "");
      const m = /^([A-Z])(\d{1,2})$/.exec(t);
      if (!m) {
        sag("✘ " + (/^\d+[A-Z]$/.test(t) ? T("Andersherum: erst der Buchstabe (Spalte), dann die Zahl (Zeile). Zum Beispiel B3.")
          : T("So heißt keine Zelle. Erst der Buchstabe (Spalte), dann die Zahl (Zeile). Zum Beispiel B3.")));
        return;
      }
      const c = SP.indexOf(m[1]), r = +m[2] - 1;
      if (c < 0 || c >= g.n || r < 0 || r >= g.n) { sag("✘ " + T("Diese Zelle gibt es hier nicht.") + " A–" + SP[g.n - 1] + ", 1–" + g.n + "."); return; }
      sel = [r, c];
      male();
      sag(`${T("Markiert")}: <strong>${name(r, c)}</strong>`);
      brett.focus({ preventScroll: true });
    }

    function fertig() {
      mode = "ende"; uhrAus();
      const alt = rekord(), neuerRekord = !alt || zeit < alt;
      if (neuerRekord) store.set(rekordKey(), String(Math.max(1, Math.floor(zeit))));
      male();
      sag("");
      zeigeOver(`<p class="spiel-titel">${neuerRekord ? "🏆 " + T("Neuer Rekord!") : "🎉 " + T("Gelöst!")}</p>` +
        `<p>${g.n}×${g.n} ${T("in")} <strong>${fmt(zeit)}</strong></p>` +
        `<div class="sd-wahl"><button type="button" class="btn sd-start" data-n="${g.n}">↺ ${T("Neues Rätsel")} ${g.n}×${g.n}</button>` +
        `<button type="button" class="btn secondary sd-start" data-n="${g.n === 4 ? 6 : 4}">${g.n === 4 ? "6×6" : "4×4"}</button></div>`);
    }

    // ---- Tipp-Frage
    let frage = null;
    function tippFrage() {
      if (mode !== "spiel" || tipps >= TIPPS || !fragen.length) return;
      tipps += 1;
      mode = "frage";
      if (!stapel.length) stapel = mische(fragen);
      frage = stapel.pop();
      const reihe = mische(frage.options.map((_, k) => k));
      hud();
      zeigeOver(`<p class="spiel-titel">💡 ${T("Tipp-Frage")} ${tipps}/${TIPPS}</p>` +
        `<p class="spiel-klein">${T("Richtig: Du bekommst eine richtige Zahl geschenkt.")}</p>` +
        `<p class="spiel-frage">${T(frage.q)}</p>` +
        `<div class="spiel-antworten">${reihe.map((k) => `<button type="button" class="btn secondary spiel-antwort" data-k="${k}">${T(frage.options[k])}</button>`).join("")}</div>`);
      overBox.classList.add("frage");
    }

    function antwort(k) {
      const f = frage;
      let text;
      if (k === f.right) {
        // eine leere oder falsch belegte Zelle richtig ausfüllen – die markierte zuerst
        const kand = [];
        for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) if (werte[r][c] !== rz.loesung[r][c]) kand.push([r, c]);
        const z = (sel && kand.find(([r, c]) => r === sel[0] && c === sel[1])) || kand[Math.floor(Math.random() * kand.length)];
        const ersetzt = z && werte[z[0]][z[1]];
        if (z) { werte[z[0]][z[1]] = rz.loesung[z[0]][z[1]]; geholfen.add(z[0] + "," + z[1]); sel = z; }
        text = `<p class="spiel-titel">✔ ${T("Richtig!")}</p>` + (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "") +
          (z ? `<p>🎁 <strong>${name(z[0], z[1])}</strong> = ${rz.loesung[z[0]][z[1]]}</p>` : "") + (ersetzt ? `<p class="spiel-klein">${T("Deine Zahl in dieser Zelle war falsch.")}</p>` : "");
      } else {
        text = `<p class="spiel-titel">✘ ${T("Leider falsch.")}</p><p>${T("Richtig ist")}: ${T(f.options[f.right])}</p>` +
          (f.why ? `<p class="spiel-klein">${T(f.why)}</p>` : "");
      }
      zeigeOver(text + `<button type="button" class="btn sd-weiter">▶ ${T("Weiter rätseln")}</button>`);
      const b = over.querySelector(".sd-weiter"); if (b) b.focus({ preventScroll: true });
    }

    function weiter() {
      overBox.classList.remove("frage");
      zeigeOver("");
      mode = "spiel";
      male();
      sag("");
      if (!frei() && !doppelte().size) { fertig(); return; }
      brett.focus({ preventScroll: true });
    }

    // ---- Steuerung
    on(brett, "click", (ev) => {
      const td = ev.target.closest("td");
      if (!td || mode !== "spiel") return;
      sel = [+td.dataset.r, +td.dataset.c];
      male();
      sag("");
      brett.focus({ preventScroll: true });
    });
    on(brett, "keydown", (ev) => {
      if (mode !== "spiel") return;
      const k = ev.key;
      const pfeil = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (pfeil) { ev.preventDefault(); bewege(...pfeil); return; }
      if (/^[1-9]$/.test(k)) { ev.preventDefault(); if (+k <= g.n) setze(+k); else sag(T("Hier gibt es nur die Zahlen 1 bis") + " " + g.n + "."); return; }
      if (k === "Backspace" || k === "Delete" || k === "0") { ev.preventDefault(); setze(0); return; }
      if (k === "Enter") { ev.preventDefault(); bewege(1, 0); }
    });
    on(namenfeld, "keydown", (ev) => { if (ev.key === "Enter" && mode === "spiel") { ev.preventDefault(); geheZu(namenfeld.value); } });
    on(namenfeld, "focus", () => namenfeld.select());
    on(tasten, "click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (b.classList.contains("sd-zahl")) setze(+b.dataset.v);
      else if (b.classList.contains("sd-loeschen")) setze(0);
      else if (b.classList.contains("sd-tipp")) tippFrage();
      if (mode === "spiel") brett.focus({ preventScroll: true });   // danach gehen auch Pfeiltasten und Zahlen
    });
    on(over, "click", (ev) => {
      const s = ev.target.closest(".sd-start");
      if (s && (mode === "start" || mode === "ende")) { neu(+s.dataset.n); return; }
      if (ev.target.closest(".spiel-antwort") && mode === "frage" && !over.querySelector(".sd-weiter")) antwort(+ev.target.closest(".spiel-antwort").dataset.k);
      else if (ev.target.closest(".sd-weiter") && mode === "frage") weiter();
    });

    startWahl();

    return {
      stop() {
        mode = "aus";
        uhrAus();
        ab.forEach((f) => f());
      },
    };
  }

  (window.SpielKatalog = window.SpielKatalog || []).push({
    id: "sudoku", icon: "🔢", name: "Sudoku", neuBis: "2027-03-31",
    info: "Jede Zahl einmal pro Zeile, Spalte und Kasten. 4×4 oder 6×6.", start: sudoku,
  });
})();
