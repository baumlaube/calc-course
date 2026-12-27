/* Regeln – bedingte Formatierung für MiniCalc, mit einem Dialog wie in LibreOffice Calc
   (Format → Bedingte Formatierung → Bedingung … → Weitere Regeln …). Die erste passende Bedingung gewinnt – wie in Calc.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);
  const OPS = [
    ["=", "gleich"], ["<", "kleiner als"], [">", "größer als"], ["<=", "kleiner oder gleich"],
    [">=", "größer oder gleich"], ["<>", "ungleich"], ["between", "zwischen"],
  ];
  // Wie in Calc steht zuerst „gleich“ und „Akzent“ da (LibreOffice 24.2, geprüft 27.12.2026). Akzent macht nur fett.
  const STYLES = [["accent", "Akzent"], ["good", "Gut"], ["neutral", "Neutral"], ["bad", "Schlecht"]];
  const CLASSES = ["cf-good", "cf-bad", "cf-neutral", "cf-accent"];

  // „30“ → Zahl, „"nein"“ → Text (wie im Calc-Dialog: Text in Anführungszeichen)
  function parseVal(s) {
    s = String(s ?? "").trim().replace(/[„“”]/g, '"');   // Handys tippen „…“
    const m = /^"(.*)"$/.exec(s);
    if (m) return m[1];
    if (/^=?\$?[A-Za-z]\$?\d+$/.test(s)) return { ref: s.replace("=", "").toUpperCase() };   // Zelle wie $B$2
    if (/^-?\d+(?:,\d+)?\s*%$/.test(s)) return parseFloat(s.replace(",", ".")) / 100;
    if (/^-?\d+(?:,\d+)?$/.test(s)) return parseFloat(s.replace(",", "."));   // „0.2“ mit Punkt versteht Calc nicht (geprüft in 24.2)
    return s === "" ? null : { bad: s };   // Text ohne Anführungszeichen
  }
  function cmp(v, op, a, b) {
    if (v === null || v === undefined || v === "" || a === null || (a && a.bad !== undefined)) return false;
    if (typeof v === "string" || typeof a === "string") {
      const x = String(v).toLowerCase(), y = String(a).toLowerCase();
      return op === "=" ? x === y : op === "<>" ? x !== y : false;
    }
    switch (op) {
      case "=": return v === a;
      case "<>": return v !== a;
      case "<": return v < a;
      case ">": return v > a;
      case "<=": return v <= a;
      case ">=": return v >= a;
      case "between": return typeof b === "number" && v >= Math.min(a, b) && v <= Math.max(a, b);
      default: return false;
    }
  }
  /** Welche Vorlage bekommt der Wert v? (erste passende Regel) */
  function styleFor(v, rules) {
    for (const r of rules) if (cmp(v, r.op, r.a, r.b)) return r.style;
    return null;
  }
  /** Färbt die Zellen einer MiniCalc nach den Regeln. Gibt {Adresse: Vorlage} zurück. */
  function apply(calc, cells, rules) {
    const out = {};
    const first = /^([A-Z])(\d+)$/.exec(cells[0] || "A1");
    // Zellbezug als Wert: relativ zur ersten Zelle des Bereichs – ohne $ wandert er mit, wie in Calc
    const val = (x, a) => {
      if (!x || x.ref === undefined) return x;
      const m = /^([A-Z])(\d+)$/.exec(a);
      const f = MiniCalc.shiftFormula("=" + x.ref, +m[2] - +first[2], m[1].charCodeAt(0) - first[1].charCodeAt(0));
      return calc.get(f.slice(1).replace(/\$/g, ""));
    };
    for (const a of cells) {
      const td = calc.tds[a];
      const st = styleFor(calc.get(a), rules.map((r) => Object.assign({}, r, { a: val(r.a, a), b: val(r.b, a) })));
      out[a] = st;
      if (!td) continue;
      CLASSES.forEach((c) => td.classList.remove(c));
      if (st) td.classList.add("cf-" + st);
    }
    return out;
  }

  /**
   * Dialog wie in Calc. opts: { calc, cells:[…], range:"B2:B9", max: 3, onOk(rules, result) }
   * schieben: true zeigt „Nach oben“ und „Nach unten“ wie in Calc. Sie wirken auf die angeklickte Bedingung, „Löschen“ auch.
   * Für „Bearbeiten …“ (verwalten): start: [{ op, a: "3", style }] füllt die Felder vor, nurLesen: true färbt nicht selbst.
   */
  function dialog(box, opts) {
    const rules = [];
    let applied = [];
    box.classList.add("dlg");
    box.innerHTML = `<div class="dlg-title">${T("Bedingte Formatierung für")} <strong>${opts.range}</strong></div>
      <div class="dlg-rules"></div>
      <div class="dlg-btns"><button type="button" class="btn secondary dlg-add">${T("Hinzufügen")}</button>
      <button type="button" class="btn secondary dlg-del">${T("Löschen")}</button>
      ${opts.schieben ? `<button type="button" class="btn secondary dlg-hoch">${T("Nach oben")}</button>
      <button type="button" class="btn secondary dlg-runter">${T("Nach unten")}</button>` : ""}
      <button type="button" class="btn dlg-ok">OK</button></div>`;
    const list = box.querySelector(".dlg-rules");
    const opHtml = OPS.map(([v, t]) => `<option value="${v}">${T(t)}</option>`).join("");
    // Die angeklickte Bedingung (nur mit schieben): „Nach oben“, „Nach unten“ und „Löschen“ gelten für sie
    let aktiv = null;
    const nummern = () => [...list.children].forEach((r, i) => { r.querySelector(".dlg-n").textContent = `${T("Bedingung")} ${i + 1}`; });
    const waehlen = (row) => {
      if (!opts.schieben) return;
      aktiv = row;
      [...list.children].forEach((r) => r.classList.toggle("an", r === row));
      box.querySelector(".dlg-hoch").disabled = !row || !row.previousElementSibling;
      box.querySelector(".dlg-runter").disabled = !row || !row.nextElementSibling;
    };
    const schiebe = (hoch) => {
      const ziel = hoch ? aktiv.previousElementSibling : aktiv.nextElementSibling;
      if (!ziel) return;
      if (hoch) ziel.before(aktiv); else ziel.after(aktiv);
      nummern(); waehlen(aktiv);
    };
    const stHtml = STYLES.map(([v, t]) => `<option value="${v}">${T(t)}</option>`).join("");
    function addRow(pre = {}) {
      if (list.children.length >= (opts.max || 3)) return;
      const n = list.children.length + 1;
      const row = document.createElement("div");
      row.className = "dlg-rule";
      row.innerHTML = `<div class="dlg-n">${T("Bedingung")} ${n}</div>
        <div class="dlg-line"><span class="dlg-fix">${T("Zellwert ist")}</span>
          <select class="dlg-op" aria-label="${T("Bedingung")}">${opHtml}</select>
          <input class="dlg-a" size="6" aria-label="${T("Wert")}" autocomplete="off">
          <span class="dlg-und" hidden>${T("und")}</span>
          <input class="dlg-b" size="6" aria-label="${T("zweiter Wert")}" autocomplete="off" hidden></div>
        <div class="dlg-line"><span class="dlg-fix">${T("Vorlage anwenden")}</span>
          <select class="dlg-st" aria-label="${T("Vorlage")}">${stHtml}</select>
          <span class="dlg-prev" aria-hidden="true">123</span></div>`;
      list.appendChild(row);
      const op = row.querySelector(".dlg-op"), st = row.querySelector(".dlg-st"), prev = row.querySelector(".dlg-prev");
      op.value = pre.op || "=";
      row.querySelector(".dlg-a").value = pre.rawA ?? pre.a ?? "";
      row.querySelector(".dlg-b").value = pre.rawB ?? pre.b ?? "";
      st.value = pre.style || "accent";
      const sync = () => {
        const bt = op.value === "between";
        row.querySelector(".dlg-b").hidden = !bt;
        row.querySelector(".dlg-und").hidden = !bt;
        prev.className = "dlg-prev cf-" + st.value;
      };
      op.addEventListener("change", sync);
      st.addEventListener("change", sync);
      sync();
      ["click", "focusin"].forEach((ev) => row.addEventListener(ev, () => waehlen(row)));
      waehlen(row);
    }
    function read() {
      return [...list.children].map((row) => ({
        op: row.querySelector(".dlg-op").value,
        a: parseVal(row.querySelector(".dlg-a").value),
        b: parseVal(row.querySelector(".dlg-b").value),
        style: row.querySelector(".dlg-st").value,
        rawA: row.querySelector(".dlg-a").value,
        rawB: row.querySelector(".dlg-b").value,
      }));
    }
    box.querySelector(".dlg-add").addEventListener("click", () => addRow());
    box.querySelector(".dlg-del").addEventListener("click", () => { 
      if (list.children.length < 2) return;
      (aktiv || list.lastChild).remove();
      nummern(); waehlen(list.lastChild);
    });
    if (opts.schieben) {
      box.querySelector(".dlg-hoch").addEventListener("click", () => schiebe(true));
      box.querySelector(".dlg-runter").addEventListener("click", () => schiebe(false));
    }
    box.querySelector(".dlg-ok").addEventListener("click", () => {
      applied = read();
      if (opts.nurLesen) { opts.onOk(applied, null); return; }
      const res = apply(opts.calc, opts.cells, applied);
      if (opts.onOk) opts.onOk(applied, res);
    });
    // Ändert sich eine Zahl, passt sich die Farbe an – wie in Calc
    if (!opts.nurLesen) opts.calc.on((c, src) => {
      if (src === "reset") applied = [];
      const res = apply(c, opts.cells, applied);
      if (opts.onChange && src !== "reset") opts.onChange(applied, res, src);
    });
    (opts.start && opts.start.length ? opts.start : [{}]).forEach(addRow);
    return { rules: () => applied, reset: () => { applied = []; apply(opts.calc, opts.cells, []); list.innerHTML = ""; addRow(); } };
  }

  /**
   * „Verwalten“ wie in Calc: erst das Menü Format → Bedingte Formatierung (Bedingung … oder Verwalten …), dann die Liste aller
   * Bedingungen mit Hinzufügen …, Bearbeiten … und Entfernen. Erst OK in der Liste färbt neu – wie in Calc.
   * opts: { calc, eintraege: [{ range: "B2:B9", cells: […], rules: [{ op, a: "3", style }] }], onNeu(), onOk(eintraege, result), onSchritt("auf" | "geaendert" | "weg") }
   * onNeu: Jemand will wieder eine neue Bedingung machen, statt die falsche zu ändern.
   */
  function verwalten(box, opts) {
    const schritt = (art) => { if (opts.onSchritt) opts.onSchritt(art); };
    const wert = (x) => (typeof x === "string" ? parseVal(x) : x);
    const fest = (liste) => liste.map((e) => Object.assign({}, e, { rules: e.rules.map((r) => Object.assign({ rawA: r.a, rawB: r.b }, r, { a: wert(r.a), b: wert(r.b) })) }));
    let gilt = fest(opts.eintraege), arbeit = [], wahl = 0;
    /** Mehrere Einträge können sich überlappen: Der erste, der passt, färbt die Zelle. */
    function faerben() {
      const out = {};
      gilt.forEach((e) => e.cells.forEach((a) => { out[a] = out[a] || styleFor(opts.calc.get(a), e.rules); }));
      Object.entries(opts.calc.tds).forEach(([a, td]) => {
        CLASSES.forEach((c) => td.classList.remove(c));
        if (out[a]) td.classList.add("cf-" + out[a]);
      });
      return out;
    }
    const satz = (r) => r ? `${T("Zellwert")} ${r.op === "between" ? T("zwischen") : r.op} ${r.rawA || ""}${r.op === "between" ? " " + T("und") + " " + (r.rawB || "") : ""}`.replace(/</g, "&lt;") : "";
    const knopf = (cls, text) => `<button type="button" class="btn secondary ${cls}">${T(text)}</button>`;
    function menue() {
      box.className = "dlg";
      box.innerHTML = `<div class="dlg-title">${T("Menü Format → Bedingte Formatierung")}</div><div class="dlg-btns">${knopf("vw-neu", "Bedingung …")}${knopf("vw-auf", "Verwalten …")}</div>`;
      box.querySelector(".vw-neu").addEventListener("click", () => opts.onNeu());
      box.querySelector(".vw-auf").addEventListener("click", () => { arbeit = gilt.slice(); wahl = 0; liste(); schritt("auf"); });
    }
    function liste() {
      box.className = "dlg";
      box.innerHTML = `<div class="dlg-title">${T("Bedingte Formatierung verwalten")}</div>
        <div class="vw-liste" dir="ltr"><div class="vw-kopf"><span>${T("Bereich")}</span><span>${T("Erste Bedingung")}</span></div></div>
        <div class="dlg-btns">${knopf("vw-neu", "Hinzufügen …")}${knopf("vw-edit", "Bearbeiten …")}${knopf("vw-weg", "Entfernen")}
        <button type="button" class="btn vw-ok">OK</button></div>`;
      const l = box.querySelector(".vw-liste");
      arbeit.forEach((e, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "vw-zeile";
        b.setAttribute("aria-pressed", String(i === wahl));
        b.innerHTML = `<span>${e.range}</span><span>${satz(e.rules[0])}</span>`;
        b.addEventListener("click", () => { wahl = i; l.querySelectorAll(".vw-zeile").forEach((x, k) => x.setAttribute("aria-pressed", String(k === i))); });
        l.appendChild(b);
      });
      const edit = box.querySelector(".vw-edit"), weg = box.querySelector(".vw-weg");
      edit.disabled = weg.disabled = !arbeit.length;
      box.querySelector(".vw-neu").addEventListener("click", () => opts.onNeu());
      edit.addEventListener("click", bearbeiten);
      weg.addEventListener("click", () => { arbeit = arbeit.filter((_, i) => i !== wahl); wahl = 0; liste(); schritt("weg"); });
      box.querySelector(".vw-ok").addEventListener("click", () => { gilt = arbeit; menue(); opts.onOk(gilt, faerben()); });
    }
    function bearbeiten() {
      const e = arbeit[wahl];
      dialog(box, { calc: opts.calc, cells: e.cells, range: e.range, start: e.rules, nurLesen: true,
        onOk: (rules) => { arbeit = arbeit.map((x, i) => (i === wahl ? Object.assign({}, x, { rules }) : x)); liste(); schritt("geaendert"); } });
    }
    menue();
    faerben();
    return { neu: (eintraege) => { gilt = fest(eintraege); menue(); faerben(); } };
  }

  /** Datenbalken und Farbskala für die Expedition */
  function databar(calc, cells) {
    const vals = cells.map((a) => calc.get(a)).filter((v) => typeof v === "number");
    const max = Math.max(...vals, 0);
    cells.forEach((a) => {
      const v = calc.get(a), td = calc.tds[a];
      const p = typeof v === "number" && max > 0 ? Math.round((v / max) * 100) : 0;
      td.style.backgroundImage = `linear-gradient(90deg, rgba(99,142,198,.75) ${p}%, transparent ${p}%)`;
    });
  }
  function colorscale(calc, cells) {
    const vals = cells.map((a) => calc.get(a)).filter((v) => typeof v === "number");
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const mix = (c1, c2, t) => c1.map((x, i) => Math.round(x + (c2[i] - x) * t));
    cells.forEach((a) => {
      const v = calc.get(a), td = calc.tds[a];
      if (typeof v !== "number") return;
      const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
      const rgb = t < 0.5 ? mix([248, 105, 107], [255, 235, 132], t * 2) : mix([255, 235, 132], [99, 190, 123], (t - 0.5) * 2);
      td.style.backgroundColor = `rgb(${rgb.join(",")})`;
      td.style.color = "#111";
    });
  }

  /** Häufigster Anfängerfehler: Vorlage oder Zahl vergessen. Gibt einen Hinweis zurück oder "". */
  function vergessen(rules) {
    if (rules.some((r) => r.a === null || (r.op === "between" && r.b === null))) return T("Ein Feld ist noch leer. Trag dort den Wert ein.");
    if (rules.some((r) => [r.a, r.b].some((x) => x && x.bad !== undefined && /^-?\d+\.\d+\s*%?$/.test(x.bad)))) return T("Schreib Kommazahlen mit Komma, nicht mit Punkt.");
    if (rules.some((r) => r.style === "accent")) return T("Bei „Vorlage anwenden“ steht noch <strong>Akzent</strong>. Akzent macht die Zahlen nur fett. Wähl dort die passende Vorlage.");
    return "";
  }

  window.Regeln = { apply, vergessen, dialog, verwalten, styleFor, parseVal, databar, colorscale };
})();
