/* Formel-Fragen – mehrere Fragen zu einer Tabelle, jede Antwort ist eine Formel in einer eigenen Zelle.
   Die Fragen werden der Reihe nach geprüft; die Liste zeigt, was schon geschafft ist.
   Benutzt MiniCalc (minicalc.js) und Kurs.feedback (kurs.js).
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);
  const clean = (s) => String(s).replace(/\s/g, "").toUpperCase();
  const same = (a, b) => (typeof b === "number"
    ? typeof a === "number" && Math.abs(a - b) < 0.005
    : String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase());

  /**
   * opts: { cols, rows, cells, styles, formats, decimal, select, drag (true = Ausfüllkästchen zum Ziehen),
   *         tasks: [{ cell, q (HTML), want:(calc)=>Wert, fn: /REGEX/ (Funktion im Rohtext), fnName, hint:(calc, v)=>HTML,
   *                bereich: "B4:B7" (diese Zellen muss die Funktion benutzen), nurZellen: true (keine getippte Zahl in der Formel),
   *                pruefe:(calc, ROH)=>HTML oder null (Ergebnis stimmt, aber die Formel noch nicht, z. B. $ fehlt),
   *                fehler:(calc, code)=>HTML oder null (eigener Hinweis bei #NV, #NAME? …) }],
   *         done (HTML), onDone }
   */
  function Fragen(box, fbEl, opts) {
    const { feedback } = window.Kurs;
    const el = document.createElement("div");
    const list = document.createElement("ol");
    list.className = "fragen";
    box.append(el, fbEl, list);   // Meldung direkt unter der Tabelle, sonst liegt sie oft außerhalb des Bildschirms
    fbEl.style.scrollMarginBottom = "14px";
    const tasks = opts.tasks;
    const solved = new Set();
    list.innerHTML = tasks.map((t, i) => `<li data-i="${i}"><span class="fr-st">○</span> <code>${t.cell}</code>: <span class="t">${T(t.q)}</span></li>`).join("");
    const calc = new MiniCalc(el, {
      cols: opts.cols, rows: opts.rows, cells: opts.cells, styles: opts.styles || {}, formats: opts.formats || {},
      decimal: opts.decimal || "comma", editable: tasks.map((t) => t.cell), select: opts.select || tasks[0].cell,
      drag: !!opts.drag, leerOk: !!opts.leerOk,
      actions: [{ label: T("↺ Zurücksetzen"), secondary: true, onClick: (c) => { solved.clear(); c.reset(); paint(); fbEl.className = "fb"; } }],
    });
    function paint() {
      list.querySelectorAll("li").forEach((li) => {
        const ok = solved.has(+li.dataset.i);
        li.classList.toggle("ok", ok);
        li.querySelector(".fr-st").textContent = ok ? "✔" : "○";
      });
    }
    /** Folgefehler: Die Formel benutzt eine frühere Antwort, die selbst noch nicht stimmt. */
    function davor(t, c) {
      const f = tasks.slice(0, tasks.indexOf(t)).find((x) => judge(x, c) !== true && !same(MiniCalc.probe(c, { [x.cell]: 987.5 }, t.cell), c.get(t.cell)));
      return f ? T(`Zuerst muss <code>${f.cell}</code> stimmen. Deine Formel rechnet damit weiter.`) : null;
    }
    function judge(t, c) {
      const raw = clean(c.getRaw(t.cell));
      if (!raw) return null;
      if (!raw.startsWith("=")) return T("Eine Formel beginnt <strong>immer</strong> mit <code>=</code>.");
      if (MiniCalc.punktZahl(raw)) return T("Im deutschen Calc schreibst du Kommazahlen mit <strong>Komma</strong>, z. B. <code>4,95</code>.");
      const v = c.get(t.cell);
      if (v instanceof MiniCalc.CalcError) {
        const eigen = t.fehler && t.fehler(c, v.code);
        if (eigen) return eigen;
        if (/;[<>=]/.test(raw)) return T("Ein Vergleich als Kriterium steht in Anführungszeichen, z. B. <code>\"&gt;=20\"</code>.");
        return v.code === "#NAME?"
          ? T(`${t.cell} zeigt #NAME?: Funktionsname richtig? Text und Vergleiche in Anführungszeichen?`)
          : T(`${t.cell} zeigt ${v.code}. Prüfe Bereiche, Semikolons und Klammern.`);
      }
      if (t.fn && !t.fn.test(raw)) return T(`Nimm die Funktion <strong>${t.fnName}</strong>.`);
      if (t.nurZellen && MiniCalc.getippteZahl(raw)) return T("Tippe keine Zahlen in die Formel. Nimm die Zellen, dann rechnet Calc neu.");
      if (!same(v, t.want(c)) || (t.bereich && !MiniCalc.deckt(c, raw, t.bereich))) return davor(t, c) || (t.hint ? t.hint(c, v) : T("Das Ergebnis stimmt noch nicht."));
      const noch = t.pruefe && t.pruefe(c, raw);
      return noch || true;
    }
    calc.on((c, src) => {
      c.weiter = null;
      if (src === "reset") return;
      // Ein gemeinsamer Rechendurchgang für alle Prüfungen – wichtig bei Zufallszahlen
      const keep = c._memo;
      c._memo = new Map();
      try { check(c, src); } finally { c._memo = keep; }
      setTimeout(zeigen, 60);   // erst nach dem Sprung in die nächste Zelle, sonst bricht er das Rollen ab
    });
    /** Meldung ins Bild holen, wenn sie unter dem Rand liegt – aber nur, wenn Tabelle und Meldung zusammen hineinpassen. */
    function zeigen() {
      const a = el.getBoundingClientRect(), b = fbEl.getBoundingClientRect();
      if (b.height && b.bottom > innerHeight && b.bottom - a.top < innerHeight) fbEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    const check = (c, src) => {
      tasks.forEach((t, i) => { if (judge(t, c) === true) solved.add(i); else solved.delete(i); });
      paint();
      if (solved.size === tasks.length) {
        feedback(fbEl, T(opts.done || "🏆 Alle Fragen gelöst!"), "ok");
        if (opts.onDone) opts.onDone(c);
        return;
      }
      const cur = tasks.find((t) => t.cell === c.sel) || tasks.find((t, i) => !solved.has(i));
      const r = judge(cur, c);
      c.bleib = r !== true && !!r;
      const sag = (html) => (html.replace(/<[^>]+>/g, "").startsWith(cur.cell) ? html : `<code>${cur.cell}</code>: ` + html);
      if (r === true) {
        // Nach dem Ziehen steht die Auswahl noch auf der richtigen Zelle – der Fehler ist dann in der Zelle darunter
        const falsch = src === "fill" && tasks.find((t, i) => !solved.has(i) && c.getRaw(t.cell));
        if (falsch) { feedback(fbEl, `<code>${falsch.cell}</code>: ` + judge(falsch, c), "hint"); return; }
        const next = tasks.find((t, i) => !solved.has(i));
        if (next && !opts.drag) c.weiter = next.cell;   // Enter springt dorthin, wo es laut Meldung weitergeht
        feedback(fbEl, T(`✔ ${cur.cell} stimmt!`) + (next ? " " + T(`Weiter mit <code>${next.cell}</code>.`) : ""), "ok");
      } else if (r) feedback(fbEl, sag(r), "hint");
      else feedback(fbEl, T(`Klick <code>${cur.cell}</code> an und tippe deine Formel.`), "info");
    };
    feedback(fbEl, T(`Klick <code>${tasks[0].cell}</code> an und tippe deine Formel.`), "info");
    return calc;
  }

  window.Fragen = Fragen;
})();
