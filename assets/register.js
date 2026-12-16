/* Calc-Kurs · Register: Die Lernschritte einer Seite als Reiter.
   Immer nur ein Schritt ist offen. Spätere Reiter sind grau, bis man mit „Weiter“ hinkommt.
   „Weiter“ erscheint sofort – außer bei Schritten mit data-wait: dort erst, wenn die Seite
   Register.done("id") meldet (Vorhersage gewählt, alle Stufen geschafft, Kurz-Check richtig …).
   Erreichte Reiter kann man jederzeit wieder anklicken. Der Stand bleibt im Browser gespeichert.
   Lizenz: CC BY-SA 4.0 · herrseibert.de · Erstellt von der KI Claude von Anthropic. */
(function () {
  "use strict";
  const T = (x) => (window.T ? window.T(x) : x);

  /**
   * box: Element mit den Schritt-Abschnitten (section.card) als Kindern
   * opts: { key: Speicher-Schlüssel, after: id des Abschnitts nach dem letzten Schritt, nr: Lektionsnummer, z. B. "9.3" }
   */
  function Register(box, opts = {}) {
    const store = window.Kurs.store;
    const key = "register:" + (opts.key || location.pathname);
    const panels = Array.from(box.children).filter((e) => e.matches("section"));
    const wait = new Set(panels.filter((p) => p.hasAttribute("data-wait")).map((p) => p.id));
    let saved = {};
    try { saved = JSON.parse(store.get(key) || "{}"); } catch (e) { saved = {}; }
    const done = new Set((saved.done || []).filter((id) => wait.has(id)));
    panels.forEach((p) => { if (!wait.has(p.id)) done.add(p.id); });
    let reached = Math.min(Math.max(saved.reached || 0, 0), panels.length - 1);   // weitester Reiter
    const memTab = window.Kurs.sitzung("reiter");
    const memPred = window.Kurs.sitzung("vorhersage");
    const alt = memTab.get();
    let cur = Number.isInteger(alt) && alt >= 0 && alt <= reached ? alt : reached;   // nach Sprachwechsel/F5: derselbe Reiter

    // n und fertig liest die Startseite (Fortschritt auf den Karten, „Weiter, wo du warst“).
    // Gespeichert wird erst, wenn man wirklich weiterkommt – ein Browser ohne Gedächtnis zeigt dort nichts.
    const save = () => {
      const last = panels[panels.length - 1].id;
      const fertig = reached === panels.length - 1 && done.has(last);
      store.set(key, JSON.stringify({ reached, done: [...done].filter((id) => wait.has(id)), n: panels.length, fertig }));
      if (opts.key) store.set("calc-zuletzt", opts.key);
    };
    const hadState = store.get(key) !== null;

    const bar = document.createElement("div");
    bar.className = "reg-tabs";
    bar.setAttribute("role", "tablist");

    const tabs = panels.map((p, i) => {
      const h = p.querySelector("h2");
      const no = (h && h.querySelector(".step-no") || {}).textContent || String(i + 1);
      const label = h ? h.cloneNode(true) : document.createElement("span");
      label.querySelectorAll(".step-no, .chip").forEach((x) => x.remove());
      const b = document.createElement("button");
      b.type = "button";
      b.className = "reg-tab";
      b.id = "reg-tab-" + p.id;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", p.id);
      const text = p.dataset.tab ? T(p.dataset.tab) : label.innerHTML.trim();   // data-tab: kurzer Reitername
      b.innerHTML = `<span class="reg-no">${no}</span><span class="reg-label">${text}</span>`;
      b.title = b.querySelector(".reg-label").textContent.trim();   // voller Name, falls er gekürzt ist
      b.addEventListener("click", () => { if (i <= reached) show(i, false); });

      p.classList.add("reg-panel");
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", b.id);
      const last = i === panels.length - 1;
      const nav = document.createElement("div");
      nav.className = "reg-next";
      const nb = document.createElement("button");
      nb.type = "button";
      nb.className = "btn";
      nb.textContent = last ? T("Weiter zu den Übungen in Calc ↓") : T("Weiter →");
      nb.addEventListener("click", () => {
        if (last) {
          zuklappen(true);
          const after = opts.after && document.getElementById(opts.after);
          if (after) after.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        reached = Math.max(reached, i + 1);
        save();
        show(i + 1, true);
      });
      nav.appendChild(nb);
      p.appendChild(nav);
      return { b, nav, p };
    });
    bar.append(...tabs.map((t) => t.b));
    if (opts.nr) {   // Lektionsnummer rechts im Balken: Die Lehrkraft sieht im Vorbeigehen, ob die richtige Lektion offen ist
      const nr = document.createElement("span");
      nr.className = "reg-nr";
      nr.textContent = opts.nr;
      nr.setAttribute("aria-hidden", "true");
      bar.appendChild(nr);
    }
    box.prepend(bar);
    box.classList.add("register");

    // Calc-Block (opts.after) erst nach dem Kurz-Check offen – sonst weichen Schüler nach unten aus (16.12.2026).
    // „Trotzdem öffnen“ geht immer, färbt den Block aber in Warnfarbe: Die Lehrkraft sieht es vom Pult aus.
    // Die Freischaltung hat einen eigenen Speicher, „Lernblock neu starten“ löscht sie nicht.
    // Lektionen ohne Kurz-Check (8.7 Projekt) bleiben wie bisher offen.
    const ueben = wait.has("check") && opts.after ? document.getElementById(opts.after) : null;
    const freiKey = "ueben-frei:" + (opts.key || location.pathname);
    const trotzKey = "ueben-trotzdem:" + (opts.key || location.pathname);
    const istFrei = () => store.get(freiKey) === "1";
    function uebenZeigen() {
      if (!ueben) return;
      if (done.has("check") && !istFrei()) { store.set(freiKey, "1"); store.set(trotzKey, ""); }
      const frei = istFrei();
      const trotz = !frei && store.get(trotzKey) === "1";
      ueben.classList.toggle("ue-zu", !frei && !trotz);
      ueben.classList.toggle("ue-warn", trotz);
    }
    if (ueben) {
      const sperre = document.createElement("div");
      sperre.className = "ue-sperre";
      sperre.innerHTML = `<p class="ue-sperre-titel">🔒 ${T("Mach zuerst den Lernblock oben fertig.")}</p>` +
        `<p>${T("Die Übungen in Calc gehen auf, sobald du den Kurz-Check geschafft hast.")}</p>` +
        `<button type="button" class="btn secondary ue-trotzdem">${T("Trotzdem öffnen")}</button>`;
      const warn = document.createElement("div");   // mit Knopf zurück: wer nur schauen wollte, klappt wieder zu
      warn.className = "ue-warnung";
      warn.innerHTML = `<span>⚠ ${T("Der Lernblock oben ist noch nicht fertig.")}</span>` +
        `<button type="button" class="btn secondary ue-wieder-zu">${T("Wieder zuklappen")}</button>`;
      warn.querySelector(".ue-wieder-zu").addEventListener("click", () => {
        store.set(trotzKey, "");
        uebenZeigen();
        if (ueben.getBoundingClientRect().top < 0) ueben.scrollIntoView({ block: "start" });
      });
      const h2 = ueben.querySelector("h2");
      if (h2) h2.after(sperre, warn); else ueben.prepend(sperre, warn);
      sperre.querySelector(".ue-trotzdem").addEventListener("click", () => { store.set(trotzKey, "1"); uebenZeigen(); });
    }

    // Nach „Weiter zu den Übungen in Calc“ klappt der Lernblock zu und räumt den Bildschirm auf.
    // Eine Leiste bleibt stehen, damit man beim Üben noch einmal nachschauen kann.
    const memZu = window.Kurs.sitzung("lernblock-zu");
    const zuLeiste = document.createElement("div");
    zuLeiste.className = "reg-zu-leiste";
    zuLeiste.innerHTML = `<span class="reg-zu-text">✔ ${T("Lernblock geschafft")}${opts.nr ? " · " + opts.nr : ""}</span>` +
      `<button type="button" class="btn secondary">${T("Lernblock wieder aufklappen")}</button>`;
    box.prepend(zuLeiste);
    function zuklappen(zu) {
      zu = !!(zu && ueben && istFrei());
      box.classList.toggle("reg-zu", zu);
      memZu.set(zu);
    }
    zuLeiste.querySelector("button").addEventListener("click", () => {
      zuklappen(false);
      show(cur, false);
      bar.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.addEventListener("lernblock-zu", () => zuklappen(true));

    function refresh() {
      tabs.forEach((t, i) => {
        const locked = i > reached;
        t.b.disabled = locked;
        t.b.classList.toggle("locked", locked);
        t.b.classList.toggle("passed", i < reached);
        t.b.classList.toggle("active", i === cur);
        t.b.setAttribute("aria-selected", i === cur ? "true" : "false");
        t.b.tabIndex = i === cur ? 0 : -1;
        t.p.hidden = i !== cur;
        t.nav.hidden = !done.has(t.p.id);
      });
    }

    function show(i, scroll) {
      cur = i;
      memTab.set(i);
      refresh();
      tabs[i].b.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (scroll && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // Pfeiltasten im Reiterbalken
    bar.addEventListener("keydown", (ev) => {
      const d = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      const n = cur + (document.dir === "rtl" ? -d : d);
      if (n >= 0 && n <= reached) { show(n, false); tabs[n].b.focus(); ev.preventDefault(); }
    });

    document.addEventListener("register-done", (ev) => {
      const id = ev.detail;
      if (!wait.has(id) || done.has(id)) return;
      done.add(id);
      save();
      refresh();
      uebenZeigen();
    });

    // Vorhersage (#predict): die gewählte Antwort merken und nach dem Neuladen noch einmal „anklicken“ –
    // dann läuft der Code der Seite genau wie beim ersten Mal.
    const pred = document.getElementById("predict");
    if (pred) {
      const v = memPred.get();
      if (v !== null) {
        const b = Array.from(pred.querySelectorAll(".choice")).find((x) => x.dataset.v === v);
        if (b && !b.disabled) b.click();
      }
      pred.addEventListener("click", (ev) => {
        const b = ev.target.closest(".choice");
        if (b && b.dataset.v !== undefined) memPred.set(b.dataset.v);
      });
    }

    show(cur, false);
    uebenZeigen();
    if (memZu.get()) zuklappen(true);   // nach F5/Sprachwechsel bleibt er zu
    if (hadState) save();   // ältere Stände um n/fertig ergänzen, diese Lektion als zuletzt besucht merken
  }

  /** Meldet: Schritt mit dieser id ist bearbeitet – „Weiter“ erscheint. */
  Register.done = (id) => document.dispatchEvent(new CustomEvent("register-done", { detail: id }));

  /** Klappt den Lernblock zu (Spiel: „Weiter zu den Übungen in Calc“). */
  Register.zu = () => document.dispatchEvent(new CustomEvent("lernblock-zu"));

  window.Register = Register;
})();
