/* Calc-Kurs · Register: Die Lernschritte einer Seite als Reiter.
   Immer nur ein Schritt ist offen. Spätere Reiter sind grau, bis man mit „Weiter“ hinkommt.
   „Weiter“ erscheint sofort – außer bei Schritten mit data-wait: dort erst, wenn die Seite
   Register.done("id") meldet (Vorhersage gewählt, alle Stufen geschafft, Kurz-Check richtig …).
   Erreichte Reiter kann man jederzeit wieder anklicken. Der Stand bleibt im Browser gespeichert.
   Hat die Seite unter dem Calc-Block einen Spielblock (section#spiel), kümmert sich das Register auch um die Haken
   an den Pflichtaufgaben: Das Minispiel geht erst auf, wenn Kurz-Check und alle Pflichtaufgaben erledigt sind.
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

    // Minispiel unter dem Calc-Block (26.12.2026): Schüler hielten das Spiel am Ende des Lernblocks für das Ende der Stunde.
    // Darum kommt es erst nach den Pflichtaufgaben. Ein Haken lässt sich erst setzen, wenn die Datei angeklickt wurde.
    // Der Stand liegt zusätzlich im Speicher der Seite: Schulbrowser merken sich nichts.
    const spielBlock = opts.after ? document.getElementById("spiel") : null;
    const pflichtKey = "pflicht:" + (opts.key || location.pathname);
    let pflicht = {};   // Dateiname → "offen" (angeklickt) oder "fertig" (Haken)
    try { pflicht = JSON.parse(store.get(pflichtKey) || "{}") || {}; } catch (e) { pflicht = {}; }
    const aufgaben = [];   // { name, box, label }
    const erledigt = () => aufgaben.filter((a) => pflicht[a.name] === "fertig").length;
    const pflichtFertig = () => !spielBlock || erledigt() === aufgaben.length;

    // n und fertig liest die Startseite (Fortschritt auf den Karten, „Weiter, wo du warst“).
    // Gespeichert wird erst, wenn man wirklich weiterkommt – ein Browser ohne Gedächtnis zeigt dort nichts.
    const save = () => {
      const last = panels[panels.length - 1].id;
      const fertig = reached === panels.length - 1 && done.has(last) && pflichtFertig();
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
      if (last && spielBlock) {   // deutlicher Übergang: Der Lernblock ist fertig, die Stunde noch nicht
        nav.classList.add("reg-geschafft");
        nav.innerHTML = `<p><strong>🎉 ${T("Lernblock geschafft!")}</strong> ${T("Jetzt kommen deine Aufgaben in Calc.")}</p>`;
      }
      nav.appendChild(nb);
      p.appendChild(nav);
      const warte = document.createElement("p");   // wer an der Animation vorbeirollt, sucht unten „Weiter“ (Prüfung 25.12.2026)
      warte.className = "note reg-warte";
      warte.textContent = T("„Weiter“ erscheint hier, sobald du oben alles gemacht hast.");
      p.appendChild(warte);
      return { b, nav, p, warte };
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

    // Haken an den Pflichtaufgaben und Sperre am Spielblock
    let spielZeigen = () => {};
    const uebenEl = opts.after && document.getElementById(opts.after);
    if (spielBlock && uebenEl) {
      const merken = () => store.set(pflichtKey, JSON.stringify(pflicht));
      const kopf = uebenEl.querySelector(".badge.basis").closest("h3");
      let letzte = kopf;
      for (let e = kopf.nextElementSibling; e && !e.matches("h3, .frei-box"); e = e.nextElementSibling) {
        const link = e.matches(".dl") && e.querySelector('a[href$=".ods"]:not(.sol)');
        if (!link) continue;
        letzte = e;
        const name = link.getAttribute("href").split("/").pop();
        const label = document.createElement("label");
        label.className = "erledigt";
        // Übungsproben zählen Punkte und zeigen kein „FERTIG!“: <div class="dl" data-haken="probe">
        const hakenText = e.dataset.haken === "probe" ? T("Ich habe die Übungsprobe gemacht und gespeichert.")
          : T("In meiner Datei steht <strong>✔ FERTIG!</strong>");
        label.innerHTML = `<input type="checkbox"><span class="er-text">${hakenText}</span>` +
          `<span class="er-zu">${T("Öffne zuerst die Aufgabe.")}</span>`;
        const box = label.querySelector("input");
        const a = { name, box, label };
        aufgaben.push(a);
        e.appendChild(label);
        e.classList.add("mit-haken");
        const auf = () => { if (!pflicht[name]) { pflicht[name] = "offen"; merken(); spielZeigen(); } };
        ["click", "auxclick", "contextmenu"].forEach((t) => link.addEventListener(t, auf));   // auch „Ziel speichern unter …“
        box.addEventListener("change", () => { pflicht[name] = box.checked ? "fertig" : "offen"; merken(); save(); spielZeigen(); });
      }
      const info = document.createElement("p");
      info.className = "note";
      info.textContent = aufgaben.length === 1
        ? T("Setz den Haken, wenn du fertig bist. Hast du auch den Kurz-Check geschafft? Dann geht unten das Minispiel auf.")
        : T("Setz bei jeder Aufgabe den Haken, wenn du fertig bist. Hast du auch den Kurz-Check geschafft? Dann geht unten das Minispiel auf.");
      kopf.after(info);
      const stand = document.createElement("div");
      stand.className = "pflicht-stand";
      stand.setAttribute("aria-live", "polite");
      letzte.after(stand);
      const zu = document.createElement("div");
      zu.className = "sp-sperre";
      const h2 = spielBlock.querySelector("h2");
      h2.after(zu);
      const hin = (el) => el.scrollIntoView({ behavior: "smooth", block: "start" });
      stand.addEventListener("click", (ev) => { if (ev.target.closest("button")) hin(spielBlock); });
      zu.addEventListener("click", (ev) => { if (ev.target.closest("button")) hin(done.has("check") ? uebenEl : box); });
      spielZeigen = () => {
        const n = erledigt(), alle = aufgaben.length, lern = done.has("check"), offen = lern && n === alle;
        aufgaben.forEach((a) => {
          a.box.disabled = !pflicht[a.name];
          a.box.checked = pflicht[a.name] === "fertig";
          a.label.classList.toggle("zu", !pflicht[a.name]);
          a.label.classList.toggle("ok", a.box.checked);
        });
        const zahl = `${T("Pflichtaufgaben erledigt:")} <strong>${n} / ${alle}</strong>`;
        stand.classList.toggle("ok", offen);
        stand.innerHTML = offen
          ? `<span>🎉 ${T("Alle Pflichtaufgaben erledigt! Das Minispiel ist offen.")}</span><button type="button" class="btn">${T("Zum Minispiel ↓")}</button>`
          : `<span>${zahl}</span>`;
        zu.innerHTML = `<p class="ue-sperre-titel">🔒 ${T("Das Minispiel ist noch zu. Das brauchst du dafür:")}</p>` +
          `<ul><li class="${lern ? "ok" : ""}">${lern ? "✔" : "○"} ${T("Lernblock bis zum Kurz-Check")}</li>` +
          `<li class="${n === alle ? "ok" : ""}">${n === alle ? "✔" : "○"} ${zahl}</li></ul>` +
          `<button type="button" class="btn secondary">${lern ? T("Zu den Pflichtaufgaben ↑") : T("Zum Lernblock ↑")}</button>`;
        spielBlock.classList.toggle("sp-zu", !offen);
      };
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
        t.warte.hidden = done.has(t.p.id);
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
      spielZeigen();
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
    spielZeigen();
    if (memZu.get()) zuklappen(true);   // nach F5/Sprachwechsel bleibt er zu
    if (hadState) save();   // ältere Stände um n/fertig ergänzen, diese Lektion als zuletzt besucht merken
  }

  /** Meldet: Schritt mit dieser id ist bearbeitet – „Weiter“ erscheint. */
  Register.done = (id) => document.dispatchEvent(new CustomEvent("register-done", { detail: id }));

  window.Register = Register;
})();
