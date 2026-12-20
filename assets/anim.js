/* Calc-Kurs · Erklär-Animation: Eine MiniCalc-Tabelle „spielt sich selbst“, Schritt für Schritt.
   Über der Tabelle steht ein kurzer Satz (übersetzbar über T()). Der Schüler klickt „Weiter ▶“ –
   so bestimmt er das Tempo selbst (wichtig für DaZ). Am Ende: „↺ Nochmal ansehen“ und opts.onDone().
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);
  const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, reduce() ? 0 : ms));

  /**
   * el: leeres div
   * opts: { calc: MiniCalc-Optionen (Startzustand), steps: [{ say: …, run: async (h) => {…}, knopf: Text des nächsten Knopfs (optional) }], onDone }
   * Mehrere Blätter (calc.sheets): h.blatt(name) wechselt das Blatt; h.blatt(name, true) wie ein Reiter-Klick beim
   *   Formeltippen (die Formel bleibt in der Eingabezeile), h.enter(a) schreibt die Formel aus der Eingabezeile nach a
   *   und springt dafür aufs Blatt zurück, auf dem a steht (wie Enter in Calc).
   * Helfer h: h.c (die MiniCalc), h.select(a), h.type(a, text), h.flash([a…]), h.fill(src, [ziele]), h.wait(ms), h.set(a, v), h.mark([a…]), h.zeile(a, text) (nur Eingabezeile, Formel Stück für Stück), h.zeileMark(teil, n) (Stelle in der Eingabezeile gelb)
   * Muster „erst zeigen, dann ändern“: Schritt 1 sagt, was sich ändert, und markiert die Zellen (h.mark, knopf: "✎ Ändern ▶"),
   *   Schritt 2 wartet kurz und ändert erst dann. So sieht man den Zustand vorher, bevor er weg ist.
   */
  function Anim(el, opts) {
    el.classList.add("anim");
    el.innerHTML =
      '<div class="anim-say" aria-live="polite"></div>' +
      '<div class="anim-calc"></div>' +
      '<div class="anim-ctl"><span class="anim-dots" aria-hidden="true"></span><button type="button" class="btn anim-btn"></button></div>';
    const say = el.querySelector(".anim-say");
    const box = el.querySelector(".anim-calc");
    const btn = el.querySelector(".anim-btn");
    const dots = el.querySelector(".anim-dots");
    const steps = opts.steps;
    dots.innerHTML = steps.map(() => "<i></i>").join("");
    let c, i = -1, busy = false, done = false;
    /** Am Handy ist die Tabelle breiter als der Bildschirm: zur Zelle scrollen, in der gerade etwas passiert. */
    const sicht = (a) => {
      const td = c && c.tds[a];
      if (!td) return;
      let s = td.parentElement;
      while (s && s !== box && !(s.scrollWidth > s.clientWidth + 1)) s = s.parentElement;
      if (!s || s === box) return;
      const sr = s.getBoundingClientRect(), tr = td.getBoundingClientRect();
      let d = 0;
      if (tr.right > sr.right) d = tr.right - sr.right + 12;
      else if (tr.left < sr.left + 40) d = tr.left - sr.left - 44;
      if (d) s.scrollBy({ left: d, behavior: reduce() ? "auto" : "smooth" });
    };

    const h = {
      get c() { return c; },
      wait: sleep,
      select(a) { c.select(a, false, true); sicht(a); },
      set(a, v) { c.set(a, v, "anim"); },
      /** „Schau hier hin“: Zellen umrahmen, bevor sich etwas ändert. Verschwindet beim nächsten Schritt von selbst. */
      mark(list) { list.forEach((a) => { const td = c.tds[a]; if (td) td.classList.add("achtung"); }); },
      flash(list) {
        list.forEach((a) => { const td = c.tds[a]; if (td) { td.classList.remove("flash"); void td.offsetWidth; td.classList.add("flash"); } });
      },
      /** Tippt text Zeichen für Zeichen in die Eingabezeile und schreibt es dann in die Zelle. */
      async type(a, text) {
        c.select(a, false, true);
        sicht(a);
        c.input.classList.add("anim-typing");
        const speed = text.length > 20 ? 35 : 70;
        for (let k = 1; k <= text.length; k++) {
          c.input.value = text.slice(0, k);
          if (text.startsWith("=")) c.showRefs(c.input.value);
          if (!reduce()) await sleep(speed);
        }
        await sleep(350);
        c.input.classList.remove("anim-typing");
        c.set(a, typeof text === "string" && /^-?\d+(,\d+)?$/.test(text) ? parseFloat(text.replace(",", ".")) : text, "anim");
        c.select(a, false, true);
        h.flash([a]);
        await sleep(400);
      },
      /** Tippt nur in die Eingabezeile, ohne Enter: So entsteht eine Formel Teil für Teil über mehrere Schritte.
          Beginnt text mit dem, was schon in der Zeile steht, wird nur der Rest getippt. Fertig macht sie erst h.type(). */
      async zeile(a, text) {
        if (c.sel !== a) { c.select(a, false, true); sicht(a); }
        let cur = c.input.value;
        if (!text.startsWith(cur)) cur = "";
        c.input.classList.add("anim-typing");
        for (let k = cur.length + 1; k <= text.length; k++) {
          c.input.value = text.slice(0, k);
          if (text.startsWith("=")) c.showRefs(c.input.value);
          if (!reduce()) await sleep(70);
        }
        c.input.value = text;
        if (text.startsWith("=")) c.showRefs(text);
        await sleep(300);
        c.input.classList.remove("anim-typing");
      },
      /** Gelber Leuchtstift in der Eingabezeile: markiert das n-te Vorkommen von teil in der Formel.
          So sieht man, über welche Stelle der Text gerade spricht. Verschwindet beim nächsten Schritt. */
      zeileMark(teil, n = 1) {
        const zeileMark = h.zeileMark;
        zeileWeg();
        const inp = c.input, v = inp.value;
        let at = -1;
        for (let k = 0; k < n; k++) { at = v.indexOf(teil, at + 1); if (at < 0) return; }
        const cs = getComputedStyle(inp), br = box.getBoundingClientRect(), ir = inp.getBoundingClientRect();
        const pad = parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
        const o = document.createElement("div");
        o.className = "anim-leucht";
        o.setAttribute("aria-hidden", "true");
        Object.assign(o.style, { left: ir.left - br.left + pad + "px", top: ir.top - br.top + "px", height: ir.height + "px",
          width: inp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + "px",
          font: cs.font, letterSpacing: cs.letterSpacing });
        // Passt die Formel nicht in die Zeile (Handy), die Zeile so weit schieben, dass die Stelle zu sehen ist
        const ctx = (zeileMark.cv || (zeileMark.cv = document.createElement("canvas"))).getContext("2d");
        ctx.font = cs.font;
        const bis = ctx.measureText(v.slice(0, at + teil.length)).width;
        const breit = inp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        inp.scrollLeft = Math.max(0, bis - breit + 12);
        const t = document.createElement("span");
        t.style.transform = `translateX(${-inp.scrollLeft}px)`;
        const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        t.innerHTML = esc(v.slice(0, at)) + "<mark>" + esc(teil) + "</mark>";
        o.appendChild(t);
        box.appendChild(o);
      },
      async blatt(name, keep = false) { c.sheet(name, keep); await sleep(450); },
      /** Format-Code wie im Dialog „Zellen formatieren“ setzen (null = Standard). Die Werte bleiben gleich, nur die Anzeige ändert sich. */
      async format(list, code) {
        list.forEach((a) => { if (code) c.o.formats[a] = "code:" + code; else delete c.o.formats[a]; });
        c.render();
        if (c.sel) c.select(c.sel, false, true);   // Eingabezeile neu: bei Datum/Uhrzeit zeigt Calc dort 01.03.2027 bzw. 16:30:00
        h.flash(list);
        await sleep(450);
      },
      async enter(a) {
        const v = c.input.value;
        c.endPoint();
        c.set(a, v, "anim");
        c.select(a, false, true);
        h.flash([a]);
        await sleep(400);
      },
      async fill(src, targets) {
        c.select(src, false, true);
        await sleep(300);
        sicht(src);
        await c.fill(src, targets, 300);
        sicht(targets[targets.length - 1]);
        await sleep(300);
      },
    };

    function zeileWeg() { box.querySelectorAll(".anim-leucht").forEach((x) => x.remove()); }

    function fresh() {
      box.innerHTML = "";
      const o = Object.assign({}, opts.calc, { cells: Object.assign({}, opts.calc.cells), editable: [], actions: [] });
      if (o.sheets) o.sheets = o.sheets.map((x) => Object.assign({}, x, { cells: Object.assign({}, x.cells), editable: [] }));
      c = new MiniCalc(box, o);
      box.classList.add("anim-mc");
    }

    async function next() {
      if (busy) return;
      if (i >= steps.length - 1) { fresh(); i = -1; }   // „Nochmal“
      i += 1;
      busy = true;
      btn.disabled = true;
      dots.querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k <= i));
      Object.values(c.tds).forEach((td) => td.classList.remove("achtung"));
      zeileWeg();
      say.innerHTML = T(steps[i].say);
      say.classList.remove("pop"); void say.offsetWidth; say.classList.add("pop");
      if (steps[i].run) await steps[i].run(h);
      busy = false;
      btn.disabled = false;
      const last = i === steps.length - 1;
      btn.textContent = last ? T("↺ Nochmal ansehen") : T(steps[i].knopf || "Weiter ▶");   // knopf: z. B. „✎ Reparieren ▶“ nach dem Zeigen eines Fehlers
      if (last && !done) { done = true; if (opts.onDone) opts.onDone(); }
    }

    fresh();
    say.innerHTML = T(opts.intro || "Schau zu, was in der Tabelle passiert.");
    btn.textContent = T("▶ Start");
    btn.addEventListener("click", next);
  }

  window.Anim = Anim;
})();
