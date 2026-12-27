/* Stufen-Labor – kleinschrittige WENN-Übungen im Browser, eine Stufe nach der anderen.
   Jede Stufe: eine Frage, zwei Werte in A2:A3, die Formel kommt in B2 und wird nach B3 ausgefüllt.
   Benutzt MiniCalc (minicalc.js) und Kurs.feedback (kurs.js).
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);
  const clean = (s) => String(s).replace(/\s/g, "").toUpperCase();
  const same = (a, b) => (typeof a === "string" && typeof b === "string")
    ? a.trim().toLowerCase() === b.trim().toLowerCase()
    : (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.005);

  /**
   * box: Element für Stufenanzeige + Tabelle · fbEl: Rückmeldung · levels: [
   *   { title, q (HTML), head, ansHead, limit:{head,value} (Grenze in C2, muss mit $C$2 benutzt werden), vals:[a2,a3], fmt ("eur"|"pct"|…), want:(v)=>Ergebnis, ansFmt, tip (HTML), wenn (false = ohne WENN),
   *     probe: [Werte für A2, mit denen die Formel auch stimmen muss], zeichen: /A2>=50/ (Vergleich richtig → Hinweis zu Dann/Sonst statt zum Zeichen), rechnung,
   *     dann2/sonst3: HTML statt des allgemeinen Hinweises, wenn der Vergleich stimmt, aber B2 bzw. B3 nicht,
   *     hint3: (c)=>HTML für den Fall, dass nur Zeile 3 nicht stimmt, done (HTML) } ]
   * opts.onDone: wird nach der letzten Stufe aufgerufen
   */
  function Stufen(box, fbEl, levels, opts = {}) {
    const { feedback } = window.Kurs;
    let i = 0, calc = null, filled = false, solved = false;
    const mem = window.Kurs.sitzung("stufen:" + (box.id || "1"));   // Stufe und Inhalt von B2/B3
    const head = document.createElement("div");
    head.className = "stufen";
    const qEl = document.createElement("p");
    qEl.className = "stufen-q";
    const tblBox = document.createElement("div");
    box.append(head, tblBox, qEl);

    function chips() {
      head.innerHTML = levels.map((l, k) =>
        `<span class="stufe${k < i ? " done" : ""}${k === i ? " now" : ""}">${k < i ? "✔" : k + 1}</span>`).join("") +
        `<span class="stufen-t">${T(levels[i].title)}</span>`;
    }

    function check(c, src) {
      if (c.handle) c.handle.classList.remove("mc-pulse");
      if (src === "reset") return;
      if (src === "fill") filled = !!c.getRaw("B3");
      const L = levels[i];
      const raw = clean(c.getRaw("B2"));
      if (!raw) { feedback(fbEl, L.tip || T("Tippe in B2 deine WENN-Formel."), "info"); return; }
      if (!raw.startsWith("=")) { feedback(fbEl, T("Eine Formel beginnt <strong>immer</strong> mit <code>=</code>. Lass WENN die Antwort finden!"), "hint"); return; }
      if (/\d\.\d/.test(raw)) {
        feedback(fbEl, T("Im deutschen Calc schreibst du Kommazahlen mit <strong>Komma</strong>, z. B. <code>4,95</code>."), "hint"); return;
      }
      if (raw.includes("€")) {
        feedback(fbEl, T("In der Formel steht kein €. Schreib nur die Zahl, z. B. <code>4,95</code>."), "hint"); return;
      }
      const v = c.get("B2");
      if (v instanceof MiniCalc.CalcError) {
        if (/;=/.test(raw)) { feedback(fbEl, T("Das <code>=</code> steht nur einmal, ganz vorne. Im Dann-Teil und im Sonst-Teil schreibst du die Rechnung ohne <code>=</code>."), "hint"); return; }
        if (/",|,"/.test(raw) || (raw.includes(",") && !raw.includes(";"))) { feedback(fbEl, T("Zwischen den drei Teilen steht ein Semikolon <code>;</code> und kein Komma."), "hint"); return; }
        feedback(fbEl, v.code === "#NAME?" && L.textOnly === false && /^=(WENN|IF)\(/.test(raw)
          ? T("B2 zeigt #NAME?: In der Formel steht ein Wort, das Calc nicht kennt. Hier brauchst du nur Zellen und Zahlen.")
          : v.code === "#NAME?" && /^=(WENN|IF)\(/.test(raw)
          ? T("B2 zeigt #NAME?: Text steht immer in Anführungszeichen – auch die Antworten, z. B. <code>\"Ja\"</code>.")
          : v.code === "#NAME?"
          ? T("B2 zeigt #NAME?: Text steht immer in Anführungszeichen – auch die Antworten, z. B. <code>\"Ja\"</code>. Und die Funktion heißt WENN.")
          : T(`B2 zeigt ${v.code}. Prüfe: Text in Anführungszeichen, zwei Semikolons, Klammer zu am Ende.`), "hint");
        return;
      }
      if (L.wenn !== false && !/^=(WENN|IF)\(/.test(raw)) { feedback(fbEl, T("Fang mit <code>=WENN(</code> an."), "hint"); return; }
      const TEXT = T("Hier soll eine Zahl herauskommen, aber in der Antwort steht Text. Zahlen, Zellen und Rechnungen schreibst du <strong>ohne</strong> Anführungszeichen.");
      if (L.textOnly === false && typeof v === "string") { feedback(fbEl, TEXT, "hint"); return; }
      if (L.limit && /\d/.test(raw.replace(/\$?[A-Z]+\$?\d+/g, ""))) {
        feedback(fbEl, T("In deiner Formel steht eine Zahl. Nimm die Grenze aus <code>C2</code> – dann kannst du sie später ändern."), "hint"); return;
      }
      if (/[<>=]"-?\d/.test(raw)) {
        feedback(fbEl, T("Die Zahl in der Frage steht <strong>ohne</strong> Anführungszeichen, z. B. <code>A2&gt;7</code>. Mit Anführungszeichen ist sie für Calc Text."), "hint"); return;
      }
      // Vergleich schon richtig? Dann liegt es an Dann und Sonst, nicht am Zeichen.
      const zeichenOk = !!L.zeichen && L.zeichen.test(raw);
      const ANTWORTEN = T(L.rechnung
        ? "Dein Vergleich stimmt. Prüfe die Antworten: Was soll beim Dann-Teil herauskommen, was beim Sonst-Teil?"
        : "Dein Vergleich stimmt. Prüfe die Antworten: Was kommt zuerst, was danach? Sind die Wörter richtig geschrieben?");
      // Dann und Sonst vertauscht? Frage richtig, und mit getauschten Teilen würde alles stimmen.
      const teile = /^(=(?:WENN|IF)\([^;]*);([^;]*);([^;]*)\)$/.exec(c.getRaw("B2").trim());
      if (zeichenOk && teile) {
        const t = `${teile[1]};${teile[3]};${teile[2]})`;
        if (!same(v, L.want(c.get("A2"))) && [c.get("A2"), c.get("A3")].every((x) => same(MiniCalc.probe(c, { A2: x, B2: t }, "B2"), L.want(x)))) {
          feedback(fbEl, T("Deine Frage stimmt. Aber die zwei Antworten sind vertauscht: Zuerst kommt der Dann-Teil (Antwort Ja), danach der Sonst-Teil (Antwort Nein)."), "hint"); return;
        }
      }
      if (!same(v, L.want(c.get("A2")))) { feedback(fbEl, zeichenOk ? (L.dann2 ? T(L.dann2) : ANTWORTEN) : L.hint2 ? L.hint2(c) : T("B2 passt noch nicht. Lies deine Formel als Frage."), "hint"); return; }
      if (!filled) {   // B2 richtig – aber fertig ist die Stufe erst mit B3 (ausfüllen). Kein ✔, das sah nach „fertig“ aus.
        feedback(fbEl, T("B2 stimmt. <strong>Noch nicht fertig:</strong> Zieh jetzt das kleine Kästchen unten rechts an B2 nach unten bis B3."), "hint");
        if (c.handle) c.handle.classList.add("mc-pulse");
        return;
      }
      if (clean(c.getRaw("B3")) !== clean(MiniCalc.shiftFormula(c.getRaw("B2"), 1, 0))) {
        feedback(fbEl, T("Du hast B2 geändert, B3 zeigt noch die alte Formel. Zieh B2 noch einmal nach unten bis B3!"), "info");
        if (c.handle) c.handle.classList.add("mc-pulse");
        return;
      }
      if (L.limit && !/C\$2/.test(raw)) { feedback(fbEl, T("Ohne <code>$</code> rutscht C2 beim Ziehen nach C3 – dort steht keine Grenze. Halte sie fest: <code>$C$2</code>."), "hint"); return; }
      if (/A\$2/.test(raw) && !same(c.get("B3"), L.want(c.get("A3")))) { feedback(fbEl, T("Das <code>$</code> hält A2 fest. Darum schaut auch B3 in A2 nach und nicht in A3. Schreib A2 ohne <code>$</code>."), "hint"); return; }
      if (L.textOnly === false && typeof c.get("B3") === "string") { feedback(fbEl, TEXT, "hint"); return; }
      if (!same(c.get("B3"), L.want(c.get("A3")))) { feedback(fbEl, zeichenOk ? (L.sonst3 ? T(L.sonst3) : ANTWORTEN) : L.hint3 ? L.hint3(c) : T("Zeile 3 stimmt noch nicht."), "hint"); return; }
      const p = (L.probe || []).find((x) => !same(MiniCalc.probe(c, { A2: x }, "B2"), L.want(x)));
      if (p !== undefined) {
        const wert = String(p).replace(".", ",");
        feedback(fbEl, T(`Für diese zwei Zeilen passt es. Aber wenn in A2 <strong>${wert}</strong> steht, stimmt das Ergebnis nicht. Prüfe deine Frage und die Antworten.`), "hint"); return;
      }
      solved = true;
      const last = i === levels.length - 1;
      feedback(fbEl, (L.done || T("✔ Stufe geschafft!")) + (last ? "" : " " + T("Weiter mit <strong>Nächste Stufe →</strong>.")), "ok");
      if (last && opts.onDone) opts.onDone();
    }

    function load(k) {
      i = k; filled = false; solved = false;
      const L = levels[i];
      chips();
      qEl.innerHTML = T(L.q) + `<br><span class="stufen-zieh">${T("Danach: B2 am Kästchen unten rechts nach unten bis B3 ziehen.")}</span>`;
      tblBox.innerHTML = "";
      const el = document.createElement("div");
      tblBox.appendChild(el);
      const formats = { A: L.fmt || "", B: L.ansFmt || "" };
      calc = new MiniCalc(el, {
        cols: L.limit ? 3 : 2, rows: 3, decimal: "comma",
        cells: Object.assign({ A1: L.head, B1: L.ansHead || "Antwort", A2: L.vals[0], A3: L.vals[1] },
          L.limit ? { C1: L.limit.head, C2: L.limit.value } : {}),
        styles: Object.assign({ A1: "head", B1: "head" }, L.limit ? { C1: "head", C2: "fix" } : {}), formats, editable: ["B2"], fillable: ["B3"], select: "B2", drag: true,
        actions: [
          { label: T("■ B2 nach unten ausfüllen"), touch: true, onClick: async (c) => {
              if (!c.getRaw("B2")) { feedback(fbEl, T("Erst eine Formel in B2 eintippen!"), "hint"); return; }
              await c.fill("B2", ["B3"], 250);
            } },
          ...(i < levels.length - 1 ? [{ label: T("Nächste Stufe →"), onClick: () => {   // auf der letzten Stufe kein Weiter-Knopf
              if (!solved && calc.getRaw("B2")) { check(calc, "weiter"); return; }   // genaue Meldung stehen lassen: Was fehlt noch?
              if (!solved) { feedback(fbEl, T("Erst diese Stufe schaffen – dann geht es weiter."), "hint"); return; }
              load(i + 1);
            } }] : []),
          { label: T("↺ Neu"), secondary: true, onClick: (c) => { filled = false; solved = false; c.reset(); fbEl.className = "fb"; } },
        ],
      });
      calc.on(check);
      // „Nächste Stufe →“ wird erst kräftig, wenn die Stufe gelöst ist
      const kn = el.querySelectorAll(".mc-actions .btn"), weiter = i < levels.length - 1 ? kn[kn.length - 2] : null;
      const zeigeWeiter = () => { if (weiter) weiter.classList.toggle("secondary", !solved); };
      calc.on(zeigeWeiter); zeigeWeiter();
      calc.on((c) => mem.set({ i, b2: c.getRaw("B2"), b3: c.getRaw("B3") }));
      mem.set({ i, b2: "", b3: "" });
      check(calc, "start");
    }

    const alt = mem.get();
    if (alt && Number.isInteger(alt.i) && alt.i >= 0 && alt.i < levels.length) {
      load(alt.i);
      if (alt.b2) {
        calc.raw.B3 = alt.b3 || "";
        filled = !!alt.b3;
        calc.set("B2", alt.b2, "restore");
      }
    } else load(0);
    return { load };
  }

  window.Stufen = Stufen;
})();
