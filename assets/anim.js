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
   * Helfer h: h.c (die MiniCalc), h.select(a), h.type(a, text), h.flash([a…]), h.fill(src, [ziele]), h.wait(ms), h.set(a, v), h.mark([a…]), h.zeile(a, text) (nur Eingabezeile, Formel Stück für Stück)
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

    const h = {
      get c() { return c; },
      wait: sleep,
      select(a) { c.select(a, false, true); },
      set(a, v) { c.set(a, v, "anim"); },
      /** „Schau hier hin“: Zellen umrahmen, bevor sich etwas ändert. Verschwindet beim nächsten Schritt von selbst. */
      mark(list) { list.forEach((a) => { const td = c.tds[a]; if (td) td.classList.add("achtung"); }); },
      flash(list) {
        list.forEach((a) => { const td = c.tds[a]; if (td) { td.classList.remove("flash"); void td.offsetWidth; td.classList.add("flash"); } });
      },
      /** Tippt text Zeichen für Zeichen in die Eingabezeile und schreibt es dann in die Zelle. */
      async type(a, text) {
        c.select(a, false, true);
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
        if (c.sel !== a) c.select(a, false, true);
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
      async fill(src, targets) {
        c.select(src, false, true);
        await sleep(300);
        await c.fill(src, targets, 300);
        await sleep(300);
      },
    };

    function fresh() {
      box.innerHTML = "";
      const o = Object.assign({}, opts.calc, { cells: Object.assign({}, opts.calc.cells), editable: [], actions: [] });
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
