/* „Weißt du noch?“ – kurze Abruf-Aufgaben zu früheren Bausteinen (ohne Punkte, ohne Nachschauen).
   Vier Sorten: "tippen" (Formel/Zahl in die Mini-Tabelle), "zelle" (richtige Zelle anklicken), "wahl" (eine Antwort anklicken),
   "baustein" (Sortieren, Paare, Anklicken … aus bausteine.js, nur im Modus „ueben“).
   mode "ueben": eine Aufgabe nach der anderen („Weiter“ erst nach Lösung, „Zurück“ möglich), mehrere Versuche, „Lösung zeigen“.
   mode "diagnose": eine Aufgabe nach der anderen, ein Versuch – am Ende steht, welche Bausteine man wiederholen soll.
   Benutzt MiniCalc (minicalc.js) und Kurs.feedback (kurs.js).
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);
  const clean = (s) => String(s).replace(/\s/g, "").toUpperCase();
  const near = (a, b) => (typeof b === "number"
    ? typeof a === "number" && Math.abs(a - b) < 0.005
    : String(a ?? "").trim().toLowerCase() === String(b).trim().toLowerCase());
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

  /** Wert einer Zelle, wenn andere Zellen probeweise anders gefüllt wären (z. B. WENN mit einem zweiten Alter testen). */
  const probe = (c, changes, cell) => MiniCalc.probe(c, changes, cell);

  /* ---------- fertige Prüfungen für typische Aufgaben ---------- */
  /** Fehlerwert erklären. Fehler:522 heißt: Die Formel zählt ihre eigene Zelle mit. */
  const errMsg = (v, rest) => v.code === "Fehler:522"
    ? "Calc zeigt Fehler:522: Deine Formel zählt ihre eigene Zelle mit. Nimm nur die Zellen darüber."
    : `Calc zeigt ${v.code}. ` + rest;
  const NEED_EQ = "Eine Formel beginnt <strong>immer</strong> mit <code>=</code>.";
  const NO_REF = "Tippe keine Zahlen in die Formel. Nimm die Zellen, dann rechnet Calc neu.";
  const FALSCHE_ZELLE = "Eine Zelle in deiner Formel stimmt nicht. Klick die Formel an und prüf: Welche Zellen brauchst du?";
  const ohneZelle = (raw) => (MiniCalc.getippteZahl(raw) ? NO_REF : FALSCHE_ZELLE);
  const KOMMA = "Im deutschen Calc schreibst du Kommazahlen mit <strong>Komma</strong>, z. B. <code>4,95</code>.";
  const checks = {
    /** Formel mit Zellbezügen: o = { refs:["B2","C2"], value, bad:{"/100":"Hinweis"} } */
    formel: (o) => (c, raw, v) => {
      if (!raw.startsWith("=")) return NEED_EQ;
      if (/\dX\d|[A-Z]\dX/.test(raw)) return "Mal ist in Calc das Sternchen <code>*</code>, nicht x.";
      for (const k of Object.keys(o.bad || {})) if (raw.includes(k)) return o.bad[k];
      if (!o.refs.every((r) => raw.replace(/\$/g, "").includes(r))) return ohneZelle(raw);
      if (v instanceof MiniCalc.CalcError) return errMsg(v, "Prüfe deine Formel.");
      return near(v, o.value) || "Das Ergebnis stimmt noch nicht. Prüfe das Rechenzeichen und die Reihenfolge der Zellen.";
    },
    /** Funktion über einen Bereich: o = { fn:"SUMME", en:"SUM", range:"B2:B5" (sonst aus solution), value, wrong:{MAX:"…"} } */
    funktion: (o) => (c, raw, v, item) => {
      if (!raw.startsWith("=")) return NEED_EQ;
      for (const k of Object.keys(o.wrong || {})) if (raw.includes(k + "(")) return o.wrong[k];
      if (!raw.includes(o.fn + "(") && !raw.includes(o.en + "(") && v instanceof MiniCalc.CalcError && v.code === "#NAME?" && /^=[A-ZÄÖÜ]+\(/.test(raw))
        return `Calc kennt diese Funktion nicht (#NAME?). Sie heißt <code>${o.fn}</code>.`;
      if (!raw.includes(o.fn + "(") && !raw.includes(o.en + "(")) {
        return /^=[A-Z]\d+([+][A-Z]\d+)+$/.test(raw) && near(v, o.value)
          ? "Das geht, aber nur bei wenigen Zellen. Nimm eine Funktion für den ganzen Bereich."
          : "Hier brauchst du eine Funktion mit einem Bereich in Klammern.";
      }
      if (raw.includes(";") && !raw.includes(":") && !near(v, o.value)) return "Mit <code>;</code> nimmt Calc nur die Zellen, die du aufschreibst. „bis“ ist der Doppelpunkt.";
      if (v instanceof MiniCalc.CalcError) return errMsg(v, "Stimmt der Name? Ist die Klammer zu?");
      if (!near(v, o.value)) return "Das Ergebnis stimmt noch nicht. Hast du den ganzen Bereich genommen?";
      const range = o.range || (/[A-Z]\d+:[A-Z]\d+/.exec((item && item.solution) || "") || [])[0];
      if (!range || MiniCalc.deckt(c, raw, range)) return true;
      if (/\([^:;]*\+/.test(raw)) return "Dein Ergebnis stimmt. Kürzer geht es mit dem Doppelpunkt: Er heißt „bis“.";
      const [a, b] = range.split(":");
      return `Das Ergebnis passt nur zufällig. Nimm alle Zellen von ${a} bis ${b}.`;
    },
    /** Formel zum Ausfüllen mit einer festen Zelle: o = { fix:"B1", move:"B4", value } */
    dollar: (o) => (c, raw, v) => {
      if (!raw.startsWith("=")) return NEED_EQ;
      const plain = raw.replace(/\$/g, "");
      if (!plain.includes(o.fix) || !plain.includes(o.move)) return ohneZelle(raw);
      if (v instanceof MiniCalc.CalcError) return errMsg(v, "Prüfe deine Formel.");
      if (!near(v, o.value)) return "Das Ergebnis stimmt noch nicht. Prüfe das Rechenzeichen und die Reihenfolge der Zellen.";
      const m = o.move, f = o.fix;
      if (raw.includes(m[0] + "$" + m.slice(1))) return `${m} soll beim Ziehen mitwandern. Nur ${f} bekommt <code>$</code>.`;
      if (!raw.includes(f[0] + "$" + f.slice(1))) return `Das Ergebnis stimmt. Aber beim Ziehen rutscht ${f} nach unten. Halte ${f} mit <code>$</code> fest.`;
      return true;
    },
    /** WENN-Formel: o = { cell:"A2", cases:[[12,5],[14,8]], edge:[14, Hinweis], at:"B2", number:true, fix:"B1", refs:["B1"] (diese Zellen müssen vorkommen) } */
    wenn: (o) => (c, raw, v) => {
      if (!raw.startsWith("=")) return NEED_EQ;
      if (!raw.startsWith("=WENN(") && !raw.startsWith("=IF(")) return "Hier brauchst du <strong>WENN</strong>: <code>=WENN(Frage;Dann;Sonst)</code>";
      if (v instanceof MiniCalc.CalcError) {
        return v.code === "#NAME?"
          ? "Calc zeigt #NAME?: Text braucht Anführungszeichen, zum Beispiel <code>\"Ja\"</code>."
          : `Calc zeigt ${v.code}. Prüfe die zwei Semikolons und die Klammer.`;
      }
      if (o.refs && !o.refs.every((r) => raw.replace(/\$/g, "").includes(r))) return ohneZelle(raw);
      if (o.number && typeof v === "string") return "In Anführungszeichen wird die Zahl zu Text. Zahlen schreibst du ohne Anführungszeichen.";
      if (o.fix) {
        const f = o.fix;
        if (!raw.replace(/\$/g, "").includes(f)) return `Tippe die Grenze nicht in die Formel. Sie steht in ${f}.`;
        if (!raw.includes(f[0] + "$" + f.slice(1))) return `Beim Ziehen rutscht ${f} nach unten. Halte ${f} mit <code>$</code> fest.`;
        const m = o.cell;
        if (raw.includes(m[0] + "$" + m.slice(1))) return `${m} soll beim Ziehen mitwandern. Nur ${f} bekommt <code>$</code>.`;
      }
      for (const [inp, want] of o.cases) {
        const got = probe(c, { [o.cell]: inp }, o.at);
        if (near(got, want)) continue;
        if (o.number && typeof got === "string") return "In Anführungszeichen wird die Zahl zu Text. Zahlen schreibst du ohne Anführungszeichen.";
        // Der Grenz-Hinweis passt nur, wenn an der Grenze die andere Antwort herauskommt (sonst liegt es am Text oder am Sonst-Teil)
        const andere = o.cases.some(([, w]) => !near(w, want) && near(got, w));
        return o.edge && inp === o.edge[0] && andere ? o.edge[1] : "Die Formel passt noch nicht für alle Fälle. Prüfe Frage, Dann und Sonst.";
      }
      return true;
    },
  };

  /** Reihenfolge der Antworten: gemischt, aber für dieselbe Frage immer gleich (F5, Sprachwechsel, „Zurück“). */
  const reihenfolge = (item) => {
    let h = 7;
    for (const z of item.q + item.options.join("|")) h = (Math.imul(h, 31) + z.codePointAt(0)) >>> 0;
    const ids = item.options.map((_, i) => i);
    for (let i = ids.length - 1; i > 0; i--) {
      h = (Math.imul(h ^ (h >>> 15), 2246822519) + 12345) >>> 0;
      const j = (h >>> 8) % (i + 1);
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  };

  /* ---------- eine Aufgabe zeichnen ---------- */
  function renderItem(item, host, diag, onResult, mem) {
    const rec = (ev) => { if (mem) mem.save(ev); };
    const { feedback } = window.Kurs;
    const wrap = el("div", "wdh-item");
    wrap.appendChild(el("p", "wdh-q", (item.from ? `<span class="chip">${T(item.from)}</span> ` : "") + `<span>${T(item.q)}</span>`));
    const fb = el("p", "fb");
    fb.setAttribute("aria-live", "polite");
    let finished = false;
    const more = () => (item.href ? ` <a class="wdh-link" href="${item.href}">${T("↪ Dort nachlesen")}</a>` : "");
    const finish = (ok) => { if (!finished) { finished = true; onResult(ok); } };

    if (item.type === "baustein") {   // item.bau(box, onDone) baut den Lernbaustein; die Rückmeldung bringt er selbst mit
      const b = el("div", item.rot ? "bs-rot" : "");   // rot: gelöste Zellen rot färben statt grün
      wrap.appendChild(b);
      host.appendChild(wrap);
      item.bau(b, () => { rec({ k: "baustein" }); finish(true); });
      if (mem && mem.ev && mem.ev.k === "baustein") finish(true);   // schon gelöst (F5, Sprachwechsel, „Zurück“): „Weiter“ bleibt frei
      return;
    }

    if (item.type === "wahl") {
      if (item.table) {   // Kontext zum Anschauen: feste Tabelle, die Zelle aus table.select ist markiert (Eingabezeile zeigt ihren Inhalt)
        const t = item.table, tb = el("div");
        wrap.appendChild(tb);
        new MiniCalc(tb, { cols: t.cols, rows: t.rows, cells: t.cells, styles: t.styles || {}, formats: t.formats || {},
          decimal: "comma", editable: [], select: t.select || "A1" });
      }
      const box = el("div", "choices");
      const knoepfe = [];   // nach der Nummer in item.options, nicht nach dem Platz auf der Seite
      reihenfolge(item).forEach((oi) => {
        const b = knoepfe[oi] = el("button", "choice", T(item.options[oi]));
        b.type = "button";
        b.addEventListener("click", () => {
          rec({ k: "wahl", oi });
          const ok = oi === item.right;
          if (diag && !ok) {
            // Start-Check/Selbsttest: zählt als „noch nicht sicher“, aber man darf eine andere Antwort wählen
            b.disabled = true; b.classList.add("wrong");
            const why = item.miss && item.miss[oi] ? T(item.miss[oi]) + " " : "";
            feedback(fb, T("✘ Nicht ganz.") + " " + why + T("Du kannst eine andere Antwort wählen oder weitergehen.") + more(), "hint");
            finish(false);
            return;
          }
          knoepfe.forEach((x, xi) => { x.disabled = true; if (xi === item.right) x.classList.add("right"); });
          if (!ok) b.classList.add("wrong");
          const miss = !ok && item.miss && item.miss[oi] ? T(item.miss[oi]) + " " : "";
          feedback(fb, T(ok ? "✔ Richtig!" : "✘ Nicht ganz.") + " " + miss + T(item.why) + (ok ? "" : more()), ok ? "ok" : "hint");
          finish(ok);
        });
        box.appendChild(b);
      });
      wrap.append(box, fb);
      host.appendChild(wrap);
      if (mem && mem.ev && mem.ev.k === "wahl") { const b = knoepfe[mem.ev.oi]; if (b) b.click(); }
      return;
    }

    const tblBox = el("div");
    wrap.append(tblBox, fb);
    host.appendChild(wrap);
    const t = item.table;
    let armed = false, locked = false;
    const lock = (c) => {
      locked = true;
      c.editable.delete(item.cell);
      if (c.tds[item.cell]) c.tds[item.cell].classList.remove("input");
      c.el.querySelectorAll(".mc-actions .btn").forEach((b) => { b.disabled = true; });
      c.select(item.cell, false);
    };
    const giveUp = (c) => {
      if (locked) return;
      rec({ k: "loesung" });
      if (item.type === "tippen") c.set(item.cell, item.solution, "solution");
      lock(c);
      feedback(fb, T(item.type === "tippen" ? "So geht es:" : "Gesucht war:") + ` <code>${esc(item.type === "tippen" ? item.solution : item.cell)}</code>. ` + T(item.why || "") + more(), "info");
      finish(false);
    };
    const calc = new MiniCalc(tblBox, {
      cols: t.cols, rows: t.rows, cells: t.cells, styles: t.styles || {}, formats: t.formats || {}, decimal: "comma",
      editable: item.type === "tippen" ? [item.cell] : [], select: item.type === "tippen" ? item.cell : "A1",
      actions: [{ label: T(diag ? "Weiß ich nicht" : "Lösung zeigen"), secondary: true, onClick: giveUp }],
      onSelect: (c, a) => {
        if (item.type !== "zelle" || !armed || locked) return;
        if (a === item.cell) {
          rec({ k: "zelle" });
          lock(c);
          feedback(fb, T("✔ Richtig!") + " " + T(item.why || ""), "ok");
          finish(true);
        } else if (diag) {
          lock(c);
          feedback(fb, T("✘ Nicht ganz.") + " " + T(item.miss(a)) + more(), "hint");
          finish(false);
        } else feedback(fb, T(item.miss(a)), "hint");
      },
    });
    armed = true;
    if (item.type === "tippen") {
      calc.on((c, src) => {
        if (src !== "edit" || locked) return;
        rec({ k: "tippen", raw: c.getRaw(item.cell) });
        const raw = clean(c.getRaw(item.cell));
        if (!raw) return;
        const r = raw.startsWith("=") && MiniCalc.punktZahl(raw) ? KOMMA : item.check(c, raw, c.get(item.cell), item);
        if (r === true) {
          lock(c);
          feedback(fb, T("✔ Richtig!") + " " + T(item.why || ""), "ok");
          finish(true);
        } else if (diag) {
          // Zählt als „noch nicht sicher“, aber verbessern darf man trotzdem (Lösung nur über „Weiß ich nicht“).
          feedback(fb, T("✘ Nicht ganz.") + " " + T(r) + " " + T("Du kannst es verbessern oder weitergehen.") + more(), "hint");
          finish(false);
        } else {
          feedback(fb, T(r), "hint");   // weiter probieren ist erlaubt
        }
      });
    }
    // Zwischenstand wiederherstellen (nach Sprachwechsel/F5)
    const ev = mem && mem.ev;
    if (!ev) return;
    if (ev.k === "loesung") giveUp(calc);
    else if (ev.k === "zelle") calc.select(item.cell, false);
    else if (ev.k === "tippen" && ev.raw) calc.set(item.cell, ev.raw, "edit");
  }

  /**
   * box: Ziel-Element · items: [{ type, from, q, href, why, … }] · opts: { mode:"ueben"|"diagnose", key, done }
   *   tippen: { table:{cols,rows,cells,styles,formats}, cell, check:(calc, ROH, wert)=>true|Hinweis, solution }
   *   zelle:  { table, cell, miss:(adresse)=>Hinweis }
   *   wahl:   { options:[…], right, miss:[…], table?:{cols,rows,cells,styles,formats,select} }
   *   baustein: { q, bau:(box, onDone)=>Bausteine.sortieren(box, { …, onDone }) }
   *   diagnose zusätzlich je Aufgabe: { title } (Name des Bausteins) und href (Link dorthin)
   */
  /** Nach „Weiter“ ist die neue Aufgabe oft kürzer als die alte. Steht ihr Anfang dann über dem Fenster, dorthin rollen. */
  const zeigeAnfang = (box) => { if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start", behavior: "instant" }); };

  function Wdh(box, items, opts = {}) {
    const store = window.Kurs.store;
    const mem = window.Kurs.sitzung("wdh:" + (box.id || opts.key || "1"));
    if (opts.mode !== "diagnose") {
      // Eine Aufgabe nach der anderen (Schüler ließen sich von mehreren Aufgaben untereinander verwirren).
      // „Weiter“ erst, wenn die Aufgabe gelöst oder die Lösung gezeigt ist; „Zurück“ zeigt die alte Aufgabe gelöst.
      const n = items.length, st = mem.get() || {};
      const evs = st.evs || [];
      let fertig = !!st.fertig;
      const show = (i) => {
        mem.set({ evs, i, fertig });
        box.innerHTML = "";
        if (n > 1) box.appendChild(el("p", "wdh-step", T(`Aufgabe ${i + 1} von ${n}`)));
        const row = el("div", "btn-row");
        const end = el("p", "wdh-end");
        if (i > 0) {
          const back = el("button", "btn secondary", T("← Zurück"));
          back.type = "button";
          back.addEventListener("click", () => show(i - 1));
          row.appendChild(back);
        }
        const next = el("button", "btn", T("Weiter →"));
        next.type = "button";
        next.hidden = true;
        next.addEventListener("click", () => { show(i + 1); zeigeAnfang(box); });
        renderItem(items[i], box, false, () => {
          if (i + 1 < n) { next.hidden = false; return; }
          // Im Register zeigt schon der Knopf „Weiter“ den nächsten Schritt
          if (opts.done || !box.closest("#lernen")) end.innerHTML = T(opts.done || "Weiter geht es mit Schritt 1.");
          if (!fertig) { fertig = true; mem.set({ evs, i, fertig }); }
          if (opts.onDone) opts.onDone();
        }, { ev: evs[i], save: (ev) => { evs[i] = ev; mem.set({ evs, i, fertig }); } });
        row.appendChild(next);
        box.append(row, end);
      };
      show(Number.isInteger(st.i) && st.i >= 0 && st.i < n ? st.i : 0);
      return;
    }

    const n = items.length;
    const key = "calc-" + (opts.key || "diagnose");
    const result = (wrong) => {
      box.innerHTML = "";
      const good = n - wrong.length;
      box.appendChild(el("p", "wdh-res", T(`Dein Ergebnis: ${good} von ${n}`)));
      if (!wrong.length) box.appendChild(el("p", "fb show ok", T(opts.allGood || "🏆 Alles sitzt. Weiter mit Schritt 1!")));
      else {
        box.appendChild(el("p", "", T(opts.repeat || "Das solltest du zuerst wiederholen. Fang oben an:")));
        const ul = el("ul", "wdh-list");
        const first = wrong.slice().sort((a, b) => a - b).slice(0, 3);   // höchstens drei, in Kurs-Reihenfolge
        first.forEach((i) => ul.appendChild(el("li", "", `<a href="${items[i].href}">${T(items[i].title)}</a>`)));
        box.appendChild(ul);
        const rest = wrong.slice().sort((a, b) => a - b).slice(3);
        if (rest.length) box.appendChild(el("p", "", T("Danach noch:") + " " + rest.map((i) => T(items[i].title)).join(", ")));
        box.appendChild(el("p", "", wrong.length > 3
          ? T("Fang mit diesen drei an.") + " " + T(opts.tip || "Mach dort Schritt 2 und 3. Dann komm hierher zurück.")
          : T(opts.tip || "Mach dort Schritt 2 und 3. Dann komm hierher zurück.")));
      }
      if (good && wrong.length) {
        box.appendChild(el("p", "wdh-good", T("Das sitzt:") + " " + items.map((it, i) => (wrong.includes(i) ? null : T(it.title))).filter(Boolean).join(", ")));
      }
      const again = el("button", "btn secondary", T("↺ Noch einmal testen"));
      again.type = "button";
      again.addEventListener("click", () => { store.set(key, ""); mem.set(null); step(0, []); });
      box.appendChild(again);
      if (opts.onDone) opts.onDone();
    };
    const step = (i, wrong) => {
      mem.set({ i, wrong });
      box.innerHTML = "";
      box.appendChild(el("p", "wdh-step", T(`Aufgabe ${i + 1} von ${n}`)));
      const row = el("div", "btn-row");
      const next = el("button", "btn", T(i + 1 < n ? "Weiter →" : "Ergebnis zeigen"));
      next.type = "button";
      next.hidden = true;
      let answered = false;
      next.addEventListener("click", () => {
        if (!answered) wrong.push(i);   // ohne Antwort weiter = nicht gekonnt
        if (i + 1 < n) { step(i + 1, wrong); zeigeAnfang(box); return; }
        store.set(key, JSON.stringify(wrong));
        result(wrong);
        zeigeAnfang(box);
      });
      renderItem(items[i], box, true, (ok) => { answered = true; if (!ok) wrong.push(i); next.hidden = false; });
      row.appendChild(next);
      box.appendChild(row);
    };
    let saved = null;
    try { saved = JSON.parse(store.get(key) || "null"); } catch (e) { saved = null; }
    const halb = mem.get();
    if (Array.isArray(saved) && saved.every((i) => Number.isInteger(i) && i >= 0 && i < n)) result(saved);
    else if (halb && Number.isInteger(halb.i) && halb.i > 0 && halb.i < n && Array.isArray(halb.wrong)) step(halb.i, halb.wrong.slice());
    else step(0, []);
  }

  Wdh.checks = checks;
  Wdh.probe = probe;
  window.Wdh = Wdh;
})();
