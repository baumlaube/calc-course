/* Lernbausteine für alle herrseibert.de-Kurse (Skill „lernbausteine“, Vorlage: ~/.claude/skills/lernbausteine/).
   Sortieren · Paare · Bild beschriften · Reihenfolge · Schätzen · Anklicken.
   Mechanik angeregt durch LearningApps.org – eigener Code, eigenes Aussehen, keine fremden Inhalte.
   Regeln: Ziehen ODER Klicken (Karte, dann Ziel) · Prüfen erst auf Knopfdruck · Rückmeldung verrät nie die Lösung ·
   gelöst = Klasse „fertig“ am Baustein (.schrittweise) – register.js gibt „Weiter“ dann selbst frei.
   Diese Datei NICHT im Kurs ändern: Vorlage im Skill ändern, dann ~/.claude/skills/lernbausteine/abgleich.py <kurs>.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  // Reiner Code (nur <code>…</code>, Zahlen, Zeichen) wird nie übersetzt – sonst ginge das <code> verloren.
  const nurCode = (x) => typeof x === "string" && !/\p{L}{2}/u.test(x.replace(/<code>[\s\S]*?<\/code>/g, "").replace(/<[^>]*>/g, ""));
  const T = (x) => (window.T && !nurCode(x) ? window.T(x) : x);
  const h = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const mische = (a) => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  };
  const knopf = (text, cls = "btn") => { const b = h("button", cls, text); b.type = "button"; return b; };

  /* Gerüst: Rahmen, Aufgabe, Inhalt, Knopfleiste, Rückmeldung. Liefert Hilfsfunktionen zurück. */
  function geruest(el, art, opts) {
    el.innerHTML = "";
    el.classList.add("bs", "bs-" + art, "schrittweise");
    el.classList.remove("fertig");
    if (opts.aufgabe) el.appendChild(h("p", "bs-aufgabe", T(opts.aufgabe)));
    const inhalt = el.appendChild(h("div", "bs-inhalt"));
    const leiste = el.appendChild(h("div", "bs-leiste"));
    const fb = el.appendChild(h("p", "bs-fb"));
    fb.setAttribute("aria-live", "polite");
    const melde = (html, art2) => {
      fb.className = "bs-fb " + art2;
      fb.innerHTML = T(html);
      void fb.offsetWidth;
      fb.classList.add("zeig");
    };
    const fertig = (html, art2) => {
      el.classList.add("fertig");
      melde(html || opts.ok || T("✔ Richtig!"), art2 || "ok");
      leiste.querySelectorAll("button").forEach((b) => { b.disabled = true; });
      if (typeof opts.onDone === "function") opts.onDone();
    };
    return { inhalt, leiste, melde, fertig };
  }

  /* ---------- Zuordnen: Grundlage für Sortieren, Paare und Bild ----------
     ziele: [{ id, html, cls?, style?, platz?: 1 }] · karten: [{ html, ziel }]  */
  function zuordnen(el, art, opts, ziele, karten, aufbau) {
    const g = geruest(el, art, opts);
    let gewaehlt = null;
    const ablage = h("div", "bs-ablage");
    ablage.setAttribute("aria-label", T("Karten"));
    const zielEls = {};
    const kartenEls = mische(karten).map((k, i) => {
      const b = h("button", "bs-karte", T(k.html));
      b.type = "button";
      b.draggable = true;
      b.dataset.ziel = String(k.ziel);
      b.dataset.nr = String(i);
      if (k.tipp) b.dataset.tipp2 = k.tipp;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (el.classList.contains("fertig")) return;
        if (gewaehlt === b) { waehle(null); return; }
        // Eine gewählte Karte auf eine liegende Karte: dorthin legen, wo diese liegt
        if (gewaehlt && b.parentElement !== ablage) { lege(gewaehlt, b.parentElement); return; }
        waehle(b);
      });
      b.addEventListener("dragstart", (ev) => { waehle(b); ev.dataTransfer.setData("text/plain", b.dataset.nr); ev.dataTransfer.effectAllowed = "move"; });
      return b;
    });
    kartenEls.forEach((b) => ablage.appendChild(b));

    function waehle(b) {
      if (gewaehlt) gewaehlt.classList.remove("gewaehlt");
      gewaehlt = b;
      if (b) b.classList.add("gewaehlt");
      el.classList.toggle("bs-waehlt", !!b);
    }
    function lege(b, ort) {
      if (!ort || el.classList.contains("fertig")) return;
      b.classList.remove("falsch", "richtig");
      const fach = ort.matches(".bs-ablage") ? ort : ort.querySelector(".bs-fach") || ort;
      const ziel = ort.closest(".bs-ziel");
      // Ziel mit nur einem Platz (Paare, Bild): liegende Karte geht zurück in die Ablage
      if (ziel && ziel.dataset.platz === "1") fach.querySelectorAll(".bs-karte").forEach((x) => { if (x !== b) { x.classList.remove("falsch", "richtig"); ablage.appendChild(x); } });
      fach.appendChild(b);
      waehle(null);
      g.melde("", "");
    }
    function zielKlick(z) {
      z.addEventListener("click", () => { if (gewaehlt) lege(gewaehlt, z); });
      z.addEventListener("dragover", (ev) => { ev.preventDefault(); z.classList.add("ueber"); });
      z.addEventListener("dragleave", () => z.classList.remove("ueber"));
      z.addEventListener("drop", (ev) => {
        ev.preventDefault();
        z.classList.remove("ueber");
        const b = kartenEls[Number(ev.dataTransfer.getData("text/plain"))];
        if (b) lege(b, z);
      });
    }
    ziele.forEach((z) => {
      const e = h("div", "bs-ziel " + (z.cls || ""));
      e.dataset.id = String(z.id);
      if (z.platz) e.dataset.platz = String(z.platz);
      if (z.style) e.setAttribute("style", z.style);
      e.setAttribute("role", "button");
      e.tabIndex = 0;
      e.addEventListener("keydown", (ev) => { if ((ev.key === "Enter" || ev.key === " ") && gewaehlt) { ev.preventDefault(); lege(gewaehlt, e); } });
      if (z.html != null) e.appendChild(h("div", "bs-ziel-kopf", T(z.html)));
      e.appendChild(h("div", "bs-fach"));
      zielKlick(e);
      zielEls[z.id] = e;
    });
    zielKlick(ablage);

    aufbau(g.inhalt, ablage, zielEls);
    el.addEventListener("click", (ev) => { if (gewaehlt && !ev.target.closest(".bs-karte, .bs-ziel, .bs-ablage")) waehle(null); });

    const pruefen = knopf(T("Prüfen"));
    g.leiste.appendChild(pruefen);
    let versuche = 0;
    pruefen.addEventListener("click", () => {
      waehle(null);
      const offen = kartenEls.filter((b) => b.parentElement === ablage).length;
      if (offen) { g.melde(offen === 1 ? T("Eine Karte liegt noch unten. Leg zuerst alle Karten ab.") : T(`Noch ${offen} Karten liegen unten. Leg zuerst alle Karten ab.`), "info"); return; }
      versuche++;
      let falsch = 0;
      const tipps = [];
      kartenEls.forEach((b) => {
        const ok = b.closest(".bs-ziel").dataset.id === b.dataset.ziel;
        b.classList.toggle("falsch", !ok);
        b.classList.toggle("richtig", ok);
        if (!ok) { falsch++; if (b.dataset.tipp2 && versuche >= 2) tipps.push(T(b.dataset.tipp2)); }
      });
      if (!falsch) { g.fertig(); return; }
      // Falsche Karten zurück in die Ablage: man sieht, welche, aber nicht, wohin sie gehören.
      setTimeout(() => kartenEls.forEach((b) => { if (b.classList.contains("falsch")) { b.classList.remove("richtig"); ablage.appendChild(b); } }), 900);
      const satz = falsch === 1 ? T("Eine Karte liegt falsch. Sie geht zurück nach unten – überleg noch einmal.")
        : T(`${falsch} Karten liegen falsch. Sie gehen zurück nach unten – überleg noch einmal.`);
      g.melde(satz + (tipps.length ? "<br>" + tipps.map((t) => "💡 " + t).join("<br>") : ""), "fix");
    });
    return el;
  }

  /** Sortieren: Karten in 2–4 Körbe.
   *  opts: { aufgabe, koerbe: ["WHERE", …], karten: [{ text, korb: 0, tipp? }], ok, onDone } */
  function sortieren(el, opts) {
    const ziele = opts.koerbe.map((k, i) => ({ id: i, html: k }));
    const karten = opts.karten.map((k) => ({ html: k.text, ziel: k.korb, tipp: k.tipp }));
    return zuordnen(el, "sortieren", opts, ziele, karten, (inhalt, ablage, zielEls) => {
      const reihe = h("div", "bs-koerbe");
      reihe.style.setProperty("--n", String(opts.koerbe.length));
      Object.values(zielEls).forEach((z) => reihe.appendChild(z));
      inhalt.append(reihe, ablage);
    });
  }

  /** Paare: links fest, rechts Karten anlegen. opts: { aufgabe, paare: [[links, rechts, tipp?], …], geordnet?, ok, onDone }
   *  geordnet: true = links in der angegebenen Reihenfolge lassen (z. B. die Zeilen einer Abfrage), sonst gemischt. */
  function paare(el, opts) {
    const ziele = opts.paare.map((p, i) => ({ id: i, html: p[0], platz: 1 }));
    const karten = opts.paare.map((p, i) => ({ html: p[1], ziel: i, tipp: p[2] }));
    return zuordnen(el, "paare", opts, ziele, karten, (inhalt, ablage, zielEls) => {
      const liste = h("div", "bs-paare");
      (opts.geordnet ? Object.values(zielEls) : mische(Object.values(zielEls))).forEach((z) => liste.appendChild(z));
      inhalt.append(liste, ablage);
    });
  }

  /** Bild beschriften: Begriffe an Stellen eines Bildes.
   *  opts: { aufgabe, bild, alt, stellen: [{ x: %, y: %, text }], ok, onDone }  (x/y = Mitte der Stelle in Prozent) */
  function bild(el, opts) {
    const ziele = opts.stellen.map((s, i) => ({ id: i, platz: 1, cls: "bs-stelle", html: `<span class="bs-nr">${i + 1}</span>`, style: `left:${s.x}%;top:${s.y}%` }));
    const karten = opts.stellen.map((s, i) => ({ html: s.text, ziel: i, tipp: s.tipp }));
    return zuordnen(el, "bild", opts, ziele, karten, (inhalt, ablage, zielEls) => {
      const rahmen = h("div", "bs-bildrahmen");
      const img = h("img");
      img.src = opts.bild;
      img.alt = T(opts.alt || "");
      rahmen.appendChild(img);
      Object.values(zielEls).forEach((z) => rahmen.appendChild(z));
      inhalt.append(rahmen, ablage);
    });
  }

  /** Reihenfolge: Schritte in die richtige Ordnung bringen (▲▼ oder ziehen).
   *  opts: { aufgabe, schritte: ["zuerst", …, "zuletzt"], ok, onDone } */
  function reihenfolge(el, opts) {
    const g = geruest(el, "reihe", opts);
    const liste = h("ol", "bs-reihe");
    g.inhalt.appendChild(liste);
    let ordnung = opts.schritte.map((s, i) => i);
    const richtig = () => ordnung.every((x, i) => x === i);
    do { ordnung = mische(ordnung); } while (ordnung.length > 1 && richtig());
    let gezogen = null;
    function zeichne() {
      liste.innerHTML = "";
      ordnung.forEach((nr, pos) => {
        const li = h("li", "bs-schritt");
        li.draggable = !el.classList.contains("fertig");
        li.dataset.nr = String(nr);
        li.appendChild(h("span", "bs-schritt-text", T(opts.schritte[nr])));
        const hoch = knopf("▲", "bs-pfeil"), runter = knopf("▼", "bs-pfeil");
        hoch.title = T("nach oben"); runter.title = T("nach unten");
        hoch.disabled = pos === 0; runter.disabled = pos === ordnung.length - 1;
        hoch.addEventListener("click", () => tausche(pos, pos - 1));
        runter.addEventListener("click", () => tausche(pos, pos + 1));
        if (el.classList.contains("fertig")) { hoch.disabled = runter.disabled = true; }
        li.append(hoch, runter);
        li.addEventListener("dragstart", (ev) => { gezogen = pos; ev.dataTransfer.setData("text/plain", String(pos)); ev.dataTransfer.effectAllowed = "move"; });
        li.addEventListener("dragover", (ev) => { ev.preventDefault(); li.classList.add("ueber"); });
        li.addEventListener("dragleave", () => li.classList.remove("ueber"));
        li.addEventListener("drop", (ev) => {
          ev.preventDefault();
          if (gezogen == null || gezogen === pos) return;
          const [x] = ordnung.splice(gezogen, 1);
          ordnung.splice(pos, 0, x);
          gezogen = null;
          g.melde("", "");
          zeichne();
        });
        liste.appendChild(li);
      });
    }
    function tausche(a, b) {
      if (b < 0 || b >= ordnung.length || el.classList.contains("fertig")) return;
      [ordnung[a], ordnung[b]] = [ordnung[b], ordnung[a]];
      g.melde("", "");
      zeichne();
      const f = liste.children[b] && liste.children[b].querySelector(a > b ? ".bs-pfeil" : ".bs-pfeil:last-child");
      if (f && !f.disabled) f.focus();
    }
    zeichne();
    const pruefen = knopf(T("Prüfen"));
    g.leiste.appendChild(pruefen);
    pruefen.addEventListener("click", () => {
      if (richtig()) { g.fertig(); zeichne(); return; }
      const stimmt = ordnung.filter((x, i) => x === i).length;
      // Nur die Anzahl – welche stimmen, verrät der Baustein nicht.
      g.melde(T(`${stimmt} von ${ordnung.length} stehen schon an der richtigen Stelle. Verschieb die anderen.`), "fix");
    });
    return el;
  }

  /** Getippte Zahl lesen: „30.700“, „30 700 €“, „7,50“, „−3“. Punkt vor genau drei Ziffern = Tausenderpunkt,
   *  außer die Zahl passt mit Dezimalpunkt zur Lösung (0.125). Nicht lesbar → NaN. */
  function liesZahl(text, richtig) {
    const roh = String(text).replace(/[\s\u00a0\u202f€%]/g, "").replace(/[−–]/g, "-").replace(/^\+/, "");
    if (!/^-?(\d+([.,]\d+)*|[.,]\d+)$/.test(roh)) return NaN;
    if (/^-?\d*\.\d+$/.test(roh) && Number(roh) === richtig) return Number(roh);
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(roh)) return Number(roh.replace(/\./g, "").replace(",", "."));
    return Number(roh.replace(",", "."));
  }
  /** Zahl zeigen wie auf der Seite: 30.700 · 7,5. Vierstellige ohne Einheit bleiben ohne Punkt (könnte eine Jahreszahl sein). */
  const zeigZahl = (x, einheit) => x.toLocaleString("de-DE", { maximumFractionDigits: 10, useGrouping: Boolean(einheit) || Math.abs(x) >= 10000 });

  /** Schätzen: erst festlegen, dann die Wahrheit sehen. Nur die erste Zahl zählt.
   *  opts: { frage, richtig: Zahl, toleranz: 0, min?, max?, einheit?, warum?, onDone } – mit min/max kommt ein Zahlenstrahl dazu. */
  function schaetzen(el, opts) {
    const g = geruest(el, "schaetzen", Object.assign({}, opts, { aufgabe: opts.frage }));
    const reihe = h("div", "bs-schaetz-reihe");
    const eingabe = h("input", "bs-zahl");
    // Kein type="number": Das liest „30.700“ als 30,7. Mit Minus die volle Tastatur, das Ziffernfeld am iPhone hat keins.
    eingabe.type = "text";
    eingabe.inputMode = opts.richtig < 0 || opts.min < 0 ? "text" : "decimal";
    eingabe.autocomplete = "off";
    eingabe.setAttribute("aria-label", T("Deine Schätzung"));
    reihe.appendChild(eingabe);
    if (opts.einheit) reihe.appendChild(h("span", "bs-einheit", T(opts.einheit)));
    let strahl = null;
    if (opts.min != null && opts.max != null) {
      strahl = h("input", "bs-strahl");
      strahl.type = "range";
      strahl.min = opts.min; strahl.max = opts.max; strahl.step = opts.schritt || 1;
      strahl.value = Math.round((opts.min + opts.max) / 2);
      strahl.setAttribute("aria-label", T("Zahlenstrahl"));
      strahl.classList.add("unberuehrt");   // blass, solange noch keine Zahl gewählt ist – sonst sieht die Mitte wie eine Antwort aus
      strahl.addEventListener("input", () => { eingabe.value = zeigZahl(Number(strahl.value), opts.einheit); strahl.classList.remove("unberuehrt"); });
      eingabe.addEventListener("input", () => { const v = liesZahl(eingabe.value, opts.richtig); if (!Number.isNaN(v)) { strahl.value = v; strahl.classList.remove("unberuehrt"); } });
      const skala = h("div", "bs-skala");
      skala.append(h("span", "", String(opts.min)), strahl, h("span", "", String(opts.max)));
      g.inhalt.appendChild(skala);
    }
    g.inhalt.prepend(reihe);
    const fest = knopf(T("Festlegen"));
    g.leiste.appendChild(fest);
    const los = () => {
      const v = liesZahl(eingabe.value, opts.richtig);
      if (Number.isNaN(v)) { g.melde(T("Gib zuerst eine Zahl ein."), "info"); eingabe.focus(); return; }
      eingabe.disabled = true;
      if (strahl) strahl.disabled = true;
      const d = Math.abs(v - opts.richtig);
      const tol = opts.toleranz || 0;
      const soll = zeigZahl(opts.richtig, opts.einheit);
      const warum = opts.warum ? " " + T(opts.warum) : "";
      if (d <= tol) g.fertig((d === 0 ? T(`✔ Genau! Es sind ${soll}.`) : T(`✔ Gut geschätzt! Es sind ${soll}.`)) + warum);
      else {
        el.classList.add("daneben");
        g.fertig(T(`Es sind ${soll}. Du hast ${zeigZahl(v, opts.einheit)} geschätzt.`) + warum, "info");
      }
      if (strahl) { strahl.value = opts.richtig; strahl.classList.add("wahr"); }
    };
    fest.addEventListener("click", los);
    eingabe.addEventListener("keydown", (ev) => { if (ev.key === "Enter") los(); });
    return el;
  }

  /** Anklicken: die passenden Zeilen (oder Zellen) einer Tabelle anklicken.
   *  opts: { aufgabe, kopf: ["id", …], zeilen: [[…], …], richtig: [Zeilennummern ab 0] bzw. ["z,s"], art: "zeilen"|"zellen", ok, onDone } */
  function anklicken(el, opts) {
    const g = geruest(el, "anklicken", opts);
    const zellen = opts.art === "zellen";
    const soll = new Set(opts.richtig.map(String));
    const wahl = new Set();
    const scroll = h("div", "bs-tbl-scroll");
    const tab = h("table", "bs-tabelle" + (zellen ? " bs-zellen" : ""));
    if (opts.kopf) {
      const tr = h("tr");
      if (zellen && opts.zeilennummern) tr.appendChild(h("th", "", ""));
      opts.kopf.forEach((k) => tr.appendChild(h("th", "", k)));
      tab.appendChild(h("thead")).appendChild(tr);
    }
    const tb = tab.appendChild(h("tbody"));
    const umschalten = (key, e) => {
      if (el.classList.contains("fertig")) return;
      if (wahl.has(key)) wahl.delete(key); else wahl.add(key);
      e.classList.toggle("an", wahl.has(key));
      e.setAttribute("aria-pressed", wahl.has(key) ? "true" : "false");
      g.melde("", "");
    };
    const bedienbar = (e, key) => {
      e.tabIndex = 0;
      e.setAttribute("role", "button");
      e.setAttribute("aria-pressed", "false");
      e.addEventListener("click", () => umschalten(key, e));
      e.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); umschalten(key, e); } });
    };
    opts.zeilen.forEach((z, zi) => {
      const tr = h("tr");
      if (zellen && opts.zeilennummern) tr.appendChild(h("th", "bs-znr", String(zi + 1 + (opts.ab || 0))));
      z.forEach((w, si) => {
        const td = h("td", "", w == null ? "" : String(w));
        if (zellen) bedienbar(td, zi + "," + si);
        tr.appendChild(td);
      });
      if (!zellen) bedienbar(tr, String(zi));
      tb.appendChild(tr);
    });
    scroll.appendChild(tab);
    g.inhalt.appendChild(scroll);
    const pruefen = knopf(T("Prüfen"));
    g.leiste.appendChild(pruefen);
    pruefen.addEventListener("click", () => {
      const fehlen = [...soll].filter((k) => !wahl.has(k)).length;
      const zuviel = [...wahl].filter((k) => !soll.has(k)).length;
      if (!fehlen && !zuviel) { g.fertig(); return; }
      // Ganze Sätze je Fall – so lassen sie sich übersetzen (kein eingesetztes „Zeile/Zelle“).
      const teile = [];
      if (!wahl.size) teile.push(zellen ? T("Klick zuerst die passenden Zellen an.") : T("Klick zuerst die passenden Zeilen an."));
      else {
        if (zuviel === 1) teile.push(zellen ? T("1 Zelle gehört nicht dazu.") : T("1 Zeile gehört nicht dazu."));
        else if (zuviel) teile.push(zellen ? T(`${zuviel} Zellen gehören nicht dazu.`) : T(`${zuviel} Zeilen gehören nicht dazu.`));
        if (fehlen === 1) teile.push(zellen ? T("1 Zelle fehlt noch.") : T("1 Zeile fehlt noch."));
        else if (fehlen) teile.push(zellen ? T(`${fehlen} Zellen fehlen noch.`) : T(`${fehlen} Zeilen fehlen noch.`));
      }
      g.melde(teile.join(" "), "fix");
    });
    return el;
  }

  /** Mehrere Bausteine nacheinander: der nächste erscheint erst, wenn der vorige gelöst ist.
   *  Bausteine.folge(el, [ (box) => Bausteine.sortieren(box, {…}), … ]) */
  function folge(el, liste) {
    el.classList.add("bs-folge", "schrittweise");
    el.innerHTML = "";
    const boxen = liste.map(() => el.appendChild(h("div", "bs-folge-teil")));
    boxen.forEach((b, i) => { if (i) b.hidden = true; });
    const beob = () => {
      const n = boxen.findIndex((b) => !b.classList.contains("fertig"));
      boxen.forEach((b, i) => { if (i <= (n < 0 ? boxen.length : n)) b.hidden = false; });
      el.classList.toggle("fertig", n < 0);
    };
    liste.forEach((f, i) => f(boxen[i]));
    new MutationObserver(beob).observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return el;
  }

  window.Bausteine = { sortieren, paare, bild, reihenfolge, schaetzen, anklicken, folge };
})();
