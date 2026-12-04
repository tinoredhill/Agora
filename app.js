/* Agora v1 – Oberflaeche. Lernlogik in lernen.js, Speicher in store.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const G = window.GRAFIK;
  let PAKETE = [], STAND = null, VIEW = 'start', THEMA = null, RUNDE = null, AUFGABE = null, ENDE = null;
  let weiterTimer = 0, zeitTimer = 0, zeitStart = 0, beantwortet = false, IMPORT = null, toastTimer = 0;
  const T = { autoWeiterMs: 700 };

  function esc(s) { return String(s == null ? '' : s).replace(/\u00df/g, 'ss').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function paketVon(id) { return PAKETE.find(p => p.id === id); }
  function speichern() { AgoraSpeicher.speichern(STAND); }
  function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600); }

  /* ---------- Grafik ---------- */
  function grafikEinsetzen(root) {
    (root || document).querySelectorAll('[data-grafik]').forEach(el => { if (!el.dataset.gesetzt) { el.innerHTML = G[el.dataset.grafik]; el.dataset.gesetzt = '1'; if (el.firstElementChild && el.classList.contains('logo-slot')) el.replaceWith(el.firstElementChild); } });
    document.querySelectorAll('.logo-mini [data-grafik="logoMini"]').forEach(el => { const svg = el.firstElementChild; if (svg) el.replaceWith(svg); });
  }
  const FARBE = { gold: '#B8963E', petrol: '#2A5F66' };
  function tempelMini(paket, ts) {
    const n = paket.levels.length, w = (66.8 - 3.2 * (n - 1)) / n;
    const teile = G.tempelMiniTeile;
    let s = '<svg class="temple-mini" width="78" height="40" viewBox="0 0 78 40" aria-hidden="true">' + teile[0] + teile[1];
    const akt = Agora.aktuellesLevel(ts, paket);
    paket.levels.forEach((l, i) => {
      const x = 5.6 + i * (w + 3.2), f = x.toFixed(2), cx = (x - 0.6).toFixed(2), cw = (w + 1.2).toFixed(2), ww = w.toFixed(2);
      let farbe = null;
      if (ts.bestanden.includes(l.nr)) farbe = FARBE[paket.saeule] || FARBE.gold;
      else if (akt && akt.nr === l.nr && Agora.levelBegonnen(ts, paket, akt)) farbe = '#1DA3FB';
      if (farbe) s += `<rect x="${f}" y="14.5" width="${ww}" height="17.5" fill="${farbe}" opacity="1"/><rect x="${cx}" y="13.2" width="${cw}" height="1.8" fill="${farbe}"/><rect x="${cx}" y="32" width="${cw}" height="1.6" fill="${farbe}"/>`;
      else s += `<rect x="${f}" y="14.5" width="${ww}" height="17.5" fill="none" stroke="#C9BDA8" stroke-width="1"/><rect x="${cx}" y="13.2" width="${cw}" height="1.8" fill="#C9BDA8" opacity="0.7"/><rect x="${cx}" y="32" width="${cw}" height="1.6" fill="#C9BDA8" opacity="0.7"/>`;
    });
    return s + teile[2] + teile[3] + '</svg>';
  }

  /* ---------- Ansichten ---------- */
  function zeigeView(v) {
    VIEW = v;
    document.querySelectorAll('.screen[data-view]').forEach(el => el.classList.toggle('aktiv', el.dataset.view === v));
    const seite = { start: 'start', thema: 'thema', lernen: (AUFGABE && AUFGABE.art === 'kaertchen') ? 'karte' : 'auswahl', abschluss: 'abschluss', meister: 'meister' }[v];
    const app = $('app'), tast = app.classList.contains('tastatur'), eng = app.classList.contains('eng');
    app.className = 'phone page-' + seite + (tast ? ' tastatur' : '') + (eng ? ' eng' : '');
    $('halle').innerHTML = v === 'start' ? G.saeulenhalle : '';
    layoutZuruecksetzen();
  }
  function maleStart() {
    const now = Agora.jetzt();
    $('themen').innerHTML = PAKETE.map(p => {
      const ts = Agora.themaStand(STAND, p);
      const sym = p.symbol || { text: '?' };
      const kl = sym.art === 'el' ? 'el' : sym.art || '';
      return `<li class="tile ${esc(p.farbe)}" role="button" tabindex="0" data-thema="${esc(p.id)}" data-testid="kachel-${esc(p.id)}">
        <div class="icon ${kl}">${esc(sym.text)}</div>
        <div class="body"><h2>${esc(p.titel)}</h2><div class="meta">${tempelMini(p, ts)}<span>heute fällig: ${Agora.faelligHeute(ts, now)}</span></div></div></li>`;
    }).join('');
  }
  function oeffneThema(id) { THEMA = paketVon(id); maleThema(); zeigeView('thema'); }
  function maleThema() {
    const p = THEMA, ts = Agora.themaStand(STAND, p), now = Agora.jetzt();
    const akt = Agora.aktuellesLevel(ts, p);
    $('themaTitel').innerHTML = esc(p.titel).replace(' ', '<br>');
    const f = Agora.faelligHeute(ts, now);
    $('themaSub').textContent = `${f} ${f === 1 ? 'Karte' : 'Karten'} heute fällig · ` + (akt ? `Level ${akt.nr} von ${p.levels.length}` : (ts.meister ? 'Tempel vollendet' : `alle ${p.levels.length} Levels geschafft`));
    const breiten = [252, 272, 292, 310, 326, 342].slice(-p.levels.length);
    let h = G.giebel;
    const lv = p.levels.slice().reverse();
    lv.forEach((l, i) => {
      const done = ts.bestanden.includes(l.nr), cur = akt && akt.nr === l.nr;
      const kl = done ? 'done' : cur ? 'current' : 'locked';
      let mark = done ? G.saeuleGold : cur ? G.saeuleBlau : G.schloss;
      if (l.typ === 'spartaner') mark = G.helm + mark;
      const label = l.el ? `<span class="el">${esc(l.label)}</span>` : esc(l.label);
      h += `<div class="step ${kl}${i === 0 ? ' cap' : ''}" style="--w:${breiten[i]}px" data-level="${l.nr}" data-testid="stufe-${l.nr}">
        <span class="nr">${l.nr}</span><span class="label">${label}</span><span class="mark${l.typ === 'spartaner' ? ' mark-spartan' : ''}">${mark}</span></div>`;
    });
    h += G.stylobat;
    $('tempel').innerHTML = h;
    $('btnWeiter').textContent = ts.meister ? 'Wiederholen' : 'Weiterlernen';
  }

  /* ---------- Lernrunde ---------- */
  function starteRunde() {
    RUNDE = Agora.baueRunde(STAND, THEMA, Agora.jetzt());
    zeigeAufgabe();
  }
  /* «Level» in der Leiste = Inhalts-Level wie auf der Themenseite (nicht die Leiter-Stufe 0/1/2).
     Der Helm bedeutet nur die zeitgesteuerte Form, nicht das Level «Spartaner-Modus». */
  function leisteTitel(p, runde) {
    const l = runde.level != null ? p.levels.find(x => x.nr === runde.level) : null;
    if (l) {
      const name = l.el ? `<span class="el">${esc(l.label)}</span>` : esc(l.label);
      return `Level ${l.nr} · ${name}`;
    }
    if (runde.typ === 'wiederholen') return 'Wiederholen';
    if (runde.typ === 'spartaner') return 'Spartaner-Modus';
    return esc(p.titel);
  }
  function stopTimer() { clearTimeout(weiterTimer); weiterTimer = 0; clearTimeout(zeitTimer); zeitTimer = 0; const zb = $('zeitbalken').firstElementChild; zb.style.transition = 'none'; }
  function zeigeAufgabe() {
    stopTimer();
    if (!RUNDE) return;
    if (Agora.rundeFertig(RUNDE)) { rundeAbschliessen(); return; }
    beantwortet = false;
    AUFGABE = Agora.aufgabe(STAND, THEMA, RUNDE.items[RUNDE.idx]);
    const p = THEMA, n = RUNDE.idx + 1, m = RUNDE.items.length;
    const zeit = AUFGABE.zeit;
    $('wo').innerHTML = (zeit ? G.helm : '') + `<span data-testid="leiste-titel">${leisteTitel(p, RUNDE)}</span>`;
    $('zaehler').textContent = `${n} von ${m}`;
    $('balken').style.width = (n / m * 100).toFixed(3) + '%';
    $('zeitbalken').hidden = !zeit;
    document.querySelector('[data-view="lernen"]').classList.toggle('spartaner', !!zeit);
    const f = $('aufgabe');
    f.innerHTML = '';
    f.dataset.form = AUFGABE.art === 'pruefen' ? AUFGABE.form : AUFGABE.art;
    ({ kaertchen: maleKaertchen, pruefen: malePruefen, paare: malePaare, reihenfolge: maleReihenfolge, lueckentext: maleLuecken, gruppieren: maleGruppieren })[AUFGABE.art](f);
    zeigeView('lernen');
    if (zeit) starteZeit();
  }
  function aktion(html) { return `<div class="aktion" id="aktion">${html || ''}</div>`; }
  function weiterKnopf(text) { $('aktion').classList.remove('leer'); $('aktion').innerHTML = `<button class="btn-primary" type="button" id="btnNaechste" data-testid="weiter">${text || 'Weiter'}</button>`; $('btnNaechste').addEventListener('click', naechste); }
  function naechste() { stopTimer(); const a = document.activeElement; if (a && a.blur && a.tagName === 'INPUT') a.blur(); zeigeAufgabe(); }
  function autoWeiter() { if (T.autoWeiterMs >= 0) weiterTimer = setTimeout(naechste, T.autoWeiterMs); }
  function antworte(ergebnis) {
    if (beantwortet) return null;
    beantwortet = true;
    clearTimeout(zeitTimer); zeitTimer = 0;
    const zb = $('zeitbalken').firstElementChild; const r = zb.getBoundingClientRect(), pr = zb.parentElement.getBoundingClientRect();
    zb.style.transition = 'none'; if (pr.width) zb.style.transform = `scaleX(${(r.width / pr.width).toFixed(3)})`;
    const info = Agora.antworte(STAND, THEMA, RUNDE, ergebnis, Agora.jetzt());
    speichern();
    $('zaehler').textContent = `${Math.min(RUNDE.idx, RUNDE.items.length)} von ${RUNDE.items.length}`;
    return info;
  }

  function glyphKlasse(p) { return p.art === 'zeichen' ? 'el' : p.art === 'buchstaben' ? 'text' : 'zahl'; }
  function maleKaertchen(f) {
    const k = AUFGABE.karte, p = THEMA;
    let mitte, name, zeile = '';
    if (p.art === 'zeichen') { mitte = `<p class="glyph-lambda ref">${esc(k.klein)}</p>`; name = k.name; zeile = `<p class="gross-zeile">${esc(k.gross)} ${esc(k.klein)}${k.endform ? ' ' + esc(k.endform) : ''}</p>`; }
    else if (p.art === 'buchstaben') { mitte = `<p class="glyph-lambda ref" style="font-family:Cinzel,serif;font-weight:600">${esc(k.zeichen)}</p>`; name = k.name; zeile = `<p class="gross-zeile"><button class="back-row" type="button" data-testid="anhoeren" id="btnAnhoerenK" style="margin:0 auto">Anhören</button></p>`; }
    else { mitte = `<p class="glyph-lambda ref" style="font-family:Cinzel,serif;font-weight:600">×${k.reihe}</p>`; name = null; zeile = `<p class="reveal-name klein">${Array.from({ length: k.bis - k.von + 1 }, (_, i) => `${k.reihe} × ${k.von + i} = ${k.reihe * (k.von + i)}`).slice(0, 5).join('<br>')}${k.bis - k.von >= 5 ? '<br>…' : ''}</p>`; }
    f.innerHTML = `<div class="card-stage"><div class="stone-card" data-testid="kaertchen"><div class="edge"></div>${mitte}${name ? `<p class="reveal-name">${esc(name)}</p>` : ''}${zeile}</div></div>
      <div class="grade"><button class="no" type="button" data-note="falsch" data-testid="nicht-gewusst">Nicht gewusst</button><button class="mid" type="button" data-note="fast" data-testid="fast">Fast</button><button class="yes" type="button" data-note="richtig" data-testid="gewusst">Gewusst</button></div>`;
    f.querySelectorAll('.grade button').forEach(b => b.addEventListener('click', () => { if (antworte(b.dataset.note)) zeigeAufgabe(); }));
    const ah = $('btnAnhoerenK'); if (ah) ah.addEventListener('click', () => sprich(k.sprich || k.name, p.stimme));
  }
  function promptHtml(a, chip) {
    let frage = esc(a.frage);
    if (a.anzeige && THEMA.art === 'zeichen') frage = frage.replace(esc(a.anzeige), `<span class="el">${esc(a.anzeige)}</span>`);
    return `<div class="prompt"><p class="ask" data-testid="frage">${frage}</p>${chip || ''}</div>`;
  }
  function chipHtml(a) { return a.anzeige == null ? '' : `<div class="lambda-chip ${glyphKlasse(THEMA) === 'el' ? '' : glyphKlasse(THEMA)}" data-testid="chip">${esc(a.anzeige)}</div>`; }
  const LAUTSPRECHER = '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M8 17h7l9-7v24l-9-7H8z" fill="#0E7AC4"/><path d="M29 15c3 2 4.5 4.5 4.5 7s-1.5 5-4.5 7M33 10c5 3.5 7 7.5 7 12s-2 8.5-7 12" fill="none" stroke="#1DA3FB" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function malePruefen(f) {
    const a = AUFGABE;
    if (a.form === 'auswahl' || a.form === 'hoeren' || a.form === 'zeichen') {
      let chip = chipHtml(a);
      if (a.form === 'hoeren') chip = `<button class="lambda-chip hoeren" type="button" id="btnHoeren" data-testid="hoeren">${LAUTSPRECHER}Anhören</button>`;
      if (a.form === 'zeichen') chip = '';
      const el = a.optionenEl || (THEMA.art === 'zeichen' && a.richtung !== 'vor');
      f.innerHTML = promptHtml(a, chip) + `<div class="choices${a.form === 'zeichen' ? ' sechs' : ''}" data-testid="optionen">` +
        a.optionen.map((o, i) => `<button class="choice${el ? ' el' : ''}" type="button" data-i="${i}" data-wert="${esc(o)}">${esc(o)}</button>`).join('') + '</div>' + aktion() ;
      $('aktion').classList.add('leer');
      f.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => waehle(b)));
      if (a.form === 'hoeren') { $('btnHoeren').addEventListener('click', () => sprich(a.sprich, THEMA.stimme)); setTimeout(() => { if (AUFGABE === a) sprich(a.sprich, THEMA.stimme); }, 250); }
      return;
    }
    // eintippen / rechnen
    const zahl = a.form === 'rechnen';
    f.innerHTML = promptHtml(a, chipHtml(a)) + `<div class="antwort-karte" data-testid="antwort-karte">
        <label for="eingabe">${zahl ? 'Ergebnis' : 'Antwort'}</label>
        <input class="feld" id="eingabe" data-testid="eingabe" ${zahl ? 'inputmode="numeric" pattern="[0-9]*" type="text"' : 'type="text" inputmode="text"'} autocomplete="off" autocorrect="off" autocapitalize="${zahl ? 'off' : 'words'}" spellcheck="false" enterkeyhint="done">
        <p class="rueckmeldung" id="rueck" data-testid="rueckmeldung"></p></div><div class="luft"></div>` +
      aktion(`<button class="btn-primary" type="button" id="btnPruefen" data-testid="pruefen">Prüfen</button>`);
    const inp = $('eingabe');
    $('btnPruefen').addEventListener('click', pruefeEingabe);
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (beantwortet) naechste(); else pruefeEingabe(); } });
    if (window.matchMedia && matchMedia('(hover: hover)').matches) setTimeout(() => { if (AUFGABE === a && !beantwortet) inp.focus({ preventScroll: true }); }, 30);
  }
  function waehle(b) {
    if (beantwortet) return;
    const a = AUFGABE, richtig = b.dataset.wert === a.loesungText;
    const info = antworte(richtig ? 'richtig' : 'falsch');
    if (!info) return;
    $('aufgabe').querySelectorAll('.choice').forEach(x => { x.classList.add('gesperrt'); if (x.dataset.wert === a.loesungText) x.classList.add('correct'); });
    if (!richtig) { b.classList.add('falsch'); weiterKnopf(); }
    else autoWeiter();
  }
  function pruefeEingabe() {
    if (beantwortet) return;
    const a = AUFGABE, inp = $('eingabe'), wert = inp.value;
    if (!wert.trim() && !a.zeitAbgelaufen) { inp.focus(); return; }
    const erg = a.form === 'rechnen' ? Agora.vergleicheZahl(wert, a.loesung) : Agora.vergleiche(wert, a.karte, THEMA);
    zeigeEingabeErgebnis(erg, false);
  }
  function zeigeEingabeErgebnis(erg, zeitAus) {
    const a = AUFGABE, inp = $('eingabe');
    if (!antworte(erg)) return;
    inp.readOnly = true; inp.classList.add(erg);
    const r = $('rueck');
    if (erg === 'richtig') { r.className = 'rueckmeldung gut'; r.innerHTML = 'Richtig.'; }
    else if (erg === 'fast') { r.className = 'rueckmeldung fast'; r.innerHTML = `Fast. Richtig geschrieben: <b>${esc(a.loesungText)}</b>`; }
    else { r.className = 'rueckmeldung schlecht'; r.innerHTML = (zeitAus ? 'Zeit abgelaufen. ' : '') + `Richtig ist: <b>${esc(a.loesungText)}</b>`; }
    if (erg === 'richtig') { $('btnPruefen').textContent = 'Weiter'; $('btnPruefen').onclick = naechste; autoWeiter(); }
    else weiterKnopf();
  }
  function starteZeit() {
    const a = AUFGABE, ms = (a.zeitSek || 10) * 1000;
    const zb = $('zeitbalken').firstElementChild;
    zb.style.transition = 'none'; zb.style.transform = 'scaleX(1)';
    void zb.offsetWidth;
    zb.style.transition = `transform ${ms}ms linear`; zb.style.transform = 'scaleX(0)';
    zeitStart = Date.now();
    zeitTimer = setTimeout(zeitAbgelaufen, ms);
  }
  function zeitAbgelaufen() {
    zeitTimer = 0;
    if (beantwortet || !AUFGABE || AUFGABE.art !== 'pruefen') return;
    AUFGABE.zeitAbgelaufen = true;
    if ($('eingabe')) zeigeEingabeErgebnis('falsch', true);
    else {
      antworte('falsch');
      $('aufgabe').querySelectorAll('.choice').forEach(x => { x.classList.add('gesperrt'); if (x.dataset.wert === AUFGABE.loesungText) x.classList.add('correct'); });
      weiterKnopf();
    }
  }

  /* ---------- Extras ---------- */
  function extraFertig(fehler) {
    const info = antworte(fehler); if (!info) return;
    const r = $('rueck');
    r.className = 'rueckmeldung ' + (fehler === 0 ? 'gut' : fehler === 1 ? 'fast' : 'schlecht');
    r.textContent = fehler === 0 ? 'Alles richtig.' : fehler === 1 ? 'Ein Fehler – fast.' : `${fehler} Fehler – das üben wir nochmals.`;
    if (fehler === 0) autoWeiter(); weiterKnopf();
  }
  function ruettel(el) { el.classList.remove('ruettel'); void el.offsetWidth; el.classList.add('ruettel'); }
  function malePaare(f) {
    const a = AUFGABE, by = {}; a.paare.forEach(p => { by[p.id] = p; });
    let links = null, fehler = 0, fertig = 0;
    const zeilen = a.links.map((id, i) => `<button class="choice${a.linksEl ? ' el' : ''}" type="button" data-seite="l" data-id="${esc(id)}" data-testid="paar-l-${i}">${esc(by[id].links)}</button>` +
      `<button class="choice" type="button" data-seite="r" data-id="${esc(a.rechts[i])}" data-testid="paar-r-${i}">${esc(by[a.rechts[i]].rechts)}</button>`).join('');
    f.innerHTML = promptHtml(a) + `<div class="paare" data-testid="paare">${zeilen}</div><p class="rueckmeldung" id="rueck"></p>` + aktion();
    $('aktion').classList.add('leer');
    f.querySelectorAll('.paare .choice').forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('erledigt')) return;
      if (b.dataset.seite === 'l') { f.querySelectorAll('[data-seite="l"]').forEach(x => x.classList.remove('gewaehlt')); b.classList.add('gewaehlt'); links = b; return; }
      if (!links) { ruettel(b); return; }
      if (links.dataset.id === b.dataset.id) { links.classList.remove('gewaehlt'); links.classList.add('erledigt'); b.classList.add('erledigt'); links = null; if (++fertig === a.paare.length) extraFertig(fehler); }
      else { fehler++; ruettel(b); }
    }));
  }
  function maleReihenfolge(f) {
    const a = AUFGABE; let pos = 0, fehler = 0;
    f.innerHTML = promptHtml(a) + `<div class="slots" style="--n:${a.teile.length}" data-testid="slots">${a.teile.map(() => `<div class="slot${a.el ? ' el' : ''}"></div>`).join('')}</div>` +
      `<div class="teile" data-testid="teile">${a.teile.map((t, i) => `<button class="choice${a.el ? ' el' : ''}" type="button" data-id="${esc(t.id)}" data-testid="teil-${i}">${esc(t.text)}</button>`).join('')}</div><p class="rueckmeldung" id="rueck"></p>` + aktion();
    $('aktion').classList.add('leer');
    const slots = f.querySelectorAll('.slot');
    f.querySelectorAll('.teile .choice').forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('erledigt')) return;
      if (b.dataset.id === a.ordnung[pos]) { b.classList.add('erledigt'); slots[pos].textContent = b.textContent; slots[pos].classList.add('voll'); if (++pos === a.ordnung.length) extraFertig(fehler); }
      else { fehler++; ruettel(b); }
    }));
  }
  function maleLuecken(f) {
    const a = AUFGABE; let pos = 0, fehler = 0;
    const satz = a.teile.map(t => t.text != null ? esc(t.text) : `<span class="luecke${t.luecke === 0 ? ' aktiv' : ''}" data-l="${t.luecke}">&nbsp;</span>`).join('');
    f.innerHTML = promptHtml(a) + `<div class="satz-karte" data-testid="satz">${satz}</div><div class="teile" data-testid="woerter">${a.woerter.map((w, i) => `<button class="choice" type="button" data-wort="${esc(w)}" data-testid="wort-${i}">${esc(w)}</button>`).join('')}</div><p class="rueckmeldung" id="rueck"></p>` + aktion();
    $('aktion').classList.add('leer');
    f.querySelectorAll('.teile .choice').forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('erledigt')) return;
      if (b.dataset.wort === a.luecken[pos]) {
        const l = f.querySelector(`.luecke[data-l="${pos}"]`); l.textContent = b.dataset.wort; l.classList.remove('aktiv'); b.classList.add('erledigt');
        pos++; const n = f.querySelector(`.luecke[data-l="${pos}"]`); if (n) n.classList.add('aktiv');
        if (pos === a.luecken.length) extraFertig(fehler);
      } else { fehler++; ruettel(b); }
    }));
  }
  function maleGruppieren(f) {
    const a = AUFGABE; let gewaehlt = null, fehler = 0, fertig = 0;
    f.innerHTML = promptHtml(a) + `<div class="gruppen" data-testid="gruppen">${a.gruppen.map((g, i) => `<button class="gruppe" type="button" data-g="${i}" data-testid="gruppe-${i}"><span class="gname">${esc(g)}</span><span class="ginhalt"></span></button>`).join('')}</div>` +
      `<div class="teile" data-testid="eintraege">${a.eintraege.map((e, i) => `<button class="choice el" type="button" data-i="${i}" data-testid="eintrag-${i}">${esc(e.text)}</button>`).join('')}</div><p class="rueckmeldung" id="rueck"></p>` + aktion();
    $('aktion').classList.add('leer');
    f.querySelectorAll('.teile .choice').forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('erledigt')) return;
      f.querySelectorAll('.teile .choice').forEach(x => x.classList.remove('gewaehlt')); b.classList.add('gewaehlt'); gewaehlt = b;
      f.querySelectorAll('.gruppe').forEach(g => g.classList.add('ziel'));
    }));
    f.querySelectorAll('.gruppe').forEach(g => g.addEventListener('click', () => {
      if (beantwortet || !gewaehlt) return;
      const e = a.eintraege[+gewaehlt.dataset.i];
      if (e.gruppe === +g.dataset.g) {
        gewaehlt.classList.remove('gewaehlt'); gewaehlt.classList.add('erledigt');
        const inh = g.querySelector('.ginhalt'); inh.textContent = (inh.textContent ? inh.textContent + ' ' : '') + e.text;
        gewaehlt = null; f.querySelectorAll('.gruppe').forEach(x => x.classList.remove('ziel'));
        if (++fertig === a.eintraege.length) extraFertig(fehler);
      } else { fehler++; ruettel(g); }
    }));
  }

  /* ---------- Abschluss / Meister ---------- */
  function rundeAbschliessen() {
    stopTimer();
    const e = Agora.rundeEnde(STAND, THEMA, RUNDE, Agora.jetzt());
    speichern();
    ENDE = e; const runde = RUNDE; RUNDE = null; AUFGABE = null;
    if (e.art === 'meister') { maleMeister(); zeigeView('meister'); return; }
    const p = THEMA, ts = Agora.themaStand(STAND, p);
    let h1, lead, unter = '', leer = false;
    if (e.art === 'saeule') { h1 = 'Säule gesetzt'; lead = `Level ${e.level} ist geschafft.`; }
    else if (e.art === 'runde') {
      h1 = 'Runde geschafft';
      if (e.level != null) lead = `Level ${e.level}: ${e.eingefuehrt} von ${e.levelGroesse} Karten.`;
      else if (!ts.meister) { const offen = Agora.einheiten(p).filter(x => !(ts.karten[x.key] && ts.karten[x.key].zeitOk)).length; lead = 'Spartaner-Runde geschafft.'; unter = `Noch ${offen} ${offen === 1 ? 'Karte' : 'Karten'} bis zum Meister.`; }
      else lead = 'Wiederholung geschafft.';
    } else { h1 = 'Noch nicht geschafft'; leer = true; lead = `${Math.round(e.quote * 100)} % richtig, ${Math.round(Agora.BESTANDEN_AB * 100)} % braucht es.`; }
    $('finale').innerHTML = `<div class="wreath-wrap${leer ? ' leer' : ''}">${G.kranzSaeule}</div><h1 data-testid="abschluss-titel">${esc(h1)}</h1><p class="lead${unter ? ' zwei' : ''}">${esc(lead)}</p>${unter ? `<p class="unter">${esc(unter)}</p>` : ''}
      <div class="stats"><div class="stat good"><span class="n" data-testid="stat-gewusst">${e.stats.gewusst}</span><span class="l">Gewusst</span></div><div class="stat mid"><span class="n" data-testid="stat-fast">${e.stats.fast}</span><span class="l">Fast</span></div><div class="stat again"><span class="n" data-testid="stat-nochmals">${e.stats.nochmals}</span><span class="l">Nochmals</span></div></div>`;
    $('abschlussKnoepfe').innerHTML = (e.art === 'nicht' ? '<button class="btn-primary" type="button" id="btnNochmals" data-testid="nochmals" style="margin-bottom:10px">Nochmals</button>' : '') +
      '<button class="btn-ghost" type="button" data-zur-agora data-testid="zur-agora">Zur Agora</button>';
    const n = $('btnNochmals'); if (n) n.addEventListener('click', starteRunde);
    zeigeView('abschluss');
    void runde;
  }
  function maleMeister() {
    const p = THEMA, z = Agora.meisterZahlen(STAND, p, PAKETE);
    $('meisterLead').textContent = `${p.titel} gemeistert.`;
    $('meisterStats').innerHTML = `<div class="stat good"><span class="n">${z.karten}</span><span class="l">${esc(z.zaehlwort)}</span></div><div class="stat mid"><span class="n">${z.levels}</span><span class="l">Levels</span></div><div class="stat mid"><span class="n">${z.tempel}</span><span class="l">Tempel</span></div>`;
  }
  function zurAgora() { stopTimer(); RUNDE = null; AUFGABE = null; maleStart(); zeigeView('start'); }

  /* ---------- Stimme (Web Speech) ---------- */
  function stimmeWaehlen(langs) {
    const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    for (const l of langs) { const v = vs.find(x => x.lang && x.lang.replace('_', '-').toLowerCase() === l.toLowerCase()) || vs.find(x => x.lang && x.lang.toLowerCase().startsWith(l.toLowerCase())); if (v) return v; }
    return null;
  }
  function sprich(text, langs) {
    langs = langs || ['de-CH', 'de-DE', 'de'];
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { toast('Diese Stimme gibt es auf diesem Gerät nicht.'); return false; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = stimmeWaehlen(langs);
      u.lang = v ? v.lang : langs[0]; if (v) u.voice = v;
      u.rate = 0.9;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { toast('Die Stimme konnte nicht abgespielt werden.'); return false; }
  }

  /* ---------- Sicherung ---------- */
  function exportieren() {
    const obj = Agora.sicherung(STAND, Agora.jetzt());
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'agora-sicherung-' + new Date(Agora.jetzt()).toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('Sicherung exportiert.');
  }
  async function importDatei(datei) {
    let obj;
    try { obj = JSON.parse(await datei.text()); } catch (e) { toast('Die Datei ist keine Agora-Sicherung.'); return; }
    const fehler = Agora.pruefeSicherung(obj);
    if (fehler) { toast(fehler); return; }
    IMPORT = obj;
    const d = new Date(obj.exportiertAm);
    const wann = isNaN(d) ? '' : ' vom ' + d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    $('bestaetigenText').textContent = `Die Sicherung${wann} ersetzt den Lernstand auf diesem Gerät. Das lässt sich nicht rückgängig machen.`;
    $('menu').hidden = true; $('bestaetigen').hidden = false;
  }
  function importErsetzen() {
    if (!IMPORT) return;
    STAND = IMPORT.stand; IMPORT = null; speichern();
    $('bestaetigen').hidden = true; zurAgora(); toast('Lernstand ersetzt.');
  }
  function importAbbrechen() { IMPORT = null; $('bestaetigen').hidden = true; toast('Nichts geändert.'); }

  /* ---------- iOS-Layout (Lehren LTB v4/v5) ---------- */
  function eingabeAktiv() { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file'); }
  function setzeAppHoehe() { const h = document.documentElement.clientHeight || window.innerHeight; if (h > 0) document.documentElement.style.setProperty('--app-h', h + 'px'); }
  function bodyZurueck() { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0; if (document.body.scrollTop) document.body.scrollTop = 0; }
  function layoutZuruecksetzen() { bodyZurueck(); if (!eingabeAktiv()) { $('app').classList.remove('tastatur', 'eng'); setzeAppHoehe(); } }
  function layoutNachTastatur() {
    layoutZuruecksetzen();
    clearTimeout(layoutNachTastatur.t1); clearTimeout(layoutNachTastatur.t2);
    layoutNachTastatur.t1 = setTimeout(layoutZuruecksetzen, 120);
    layoutNachTastatur.t2 = setTimeout(layoutZuruecksetzen, 450);
  }
  function tastaturAnpassen() {
    if (!eingabeAktiv()) return;
    const vv = window.visualViewport; if (!vv) return;
    const voll = document.documentElement.clientHeight || window.innerHeight;
    if (vv.height < voll - 80) {
      $('app').classList.add('tastatur');
      $('app').classList.toggle('eng', vv.height < 440);
      document.documentElement.style.setProperty('--app-h', Math.round(vv.height) + 'px');
      bodyZurueck();
    }
  }
  function bindLayout() {
    setzeAppHoehe();
    window.addEventListener('resize', () => { if (!eingabeAktiv()) layoutZuruecksetzen(); else tastaturAnpassen(); });
    window.addEventListener('orientationchange', layoutNachTastatur);
    window.addEventListener('pageshow', layoutNachTastatur);
    window.addEventListener('scroll', () => { if (!eingabeAktiv()) bodyZurueck(); }, { passive: true });
    document.addEventListener('focusout', () => { setTimeout(() => { if (!eingabeAktiv()) layoutNachTastatur(); }, 30); });
    document.addEventListener('focusin', () => { setTimeout(() => { if (eingabeAktiv()) tastaturAnpassen(); }, 320); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (eingabeAktiv()) tastaturAnpassen(); else layoutNachTastatur(); });
  }

  /* ---------- Start ---------- */
  function bind() {
    $('themen').addEventListener('click', ev => { const t = ev.target.closest('[data-thema]'); if (t) oeffneThema(t.dataset.thema); });
    $('themen').addEventListener('keydown', ev => { const t = ev.target.closest('[data-thema]'); if (t && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); oeffneThema(t.dataset.thema); } });
    $('btnZurueck').addEventListener('click', zurAgora);
    $('btnWeiter').addEventListener('click', starteRunde);
    $('btnRundeZu').addEventListener('click', () => { stopTimer(); RUNDE = null; AUFGABE = null; maleThema(); zeigeView('thema'); });
    document.addEventListener('click', ev => { if (ev.target.closest('[data-zur-agora]')) zurAgora(); });
    $('btnMenue').addEventListener('click', () => { $('menu').hidden = false; });
    $('btnMenueZu').addEventListener('click', () => { $('menu').hidden = true; layoutNachTastatur(); });
    $('menu').addEventListener('click', ev => { if (ev.target === $('menu')) $('menu').hidden = true; });
    $('btnExport').addEventListener('click', exportieren);
    $('btnImport').addEventListener('click', () => $('importDatei').click());
    $('importDatei').addEventListener('change', ev => { const d = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (d) importDatei(d); });
    $('btnErsetzen').addEventListener('click', importErsetzen);
    $('btnAbbrechen').addEventListener('click', importAbbrechen);
    $('btnStimme').addEventListener('click', () => { sprich('Willkommen auf der Agora.', ['de-CH', 'de-DE', 'de']); });
  }
  async function ladePakete() {
    const idx = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
    const liste = await Promise.all(idx.pakete.map(async n => (await fetch('data/' + n, { cache: 'no-cache' })).json()));
    return liste.filter(p => p && p.format === 1 && p.id && Array.isArray(p.karten) && Array.isArray(p.levels));
  }
  async function start() {
    grafikEinsetzen();
    bind(); bindLayout();
    STAND = AgoraSpeicher.laden();
    AgoraSpeicher.dauerhaft();
    try { PAKETE = await ladePakete(); } catch (e) { PAKETE = []; toast('Die Themen konnten nicht geladen werden.'); }
    maleStart(); zeigeView('start');
    document.documentElement.dataset.bereit = '1';
    if ('serviceWorker' in navigator && !window.__agoraKeinSW) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (window.speechSynthesis) try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
  }

  /* ---------- Test-Schnittstelle (nur lesend/steuernd, keine Daten von aussen) ---------- */
  window.__agoraTest = {
    T,
    stand: () => JSON.parse(JSON.stringify(STAND)),
    runde: () => RUNDE && JSON.parse(JSON.stringify(RUNDE)),
    aufgabe: () => AUFGABE && JSON.parse(JSON.stringify(AUFGABE)),
    view: () => VIEW,
    beantwortet: () => beantwortet,
    ende: () => ENDE,
    pakete: () => PAKETE.map(p => p.id),
    setzeUhr: ms => Agora.setzeUhrVersatz(ms),
    saat: n => Agora.setzeSaat(n),
    zeitAus: () => { clearTimeout(zeitTimer); zeitAbgelaufen(); },
    zeitStopp: () => { clearTimeout(zeitTimer); zeitTimer = 0; },
    weiter: () => naechste(),
    neuLaden: () => { STAND = AgoraSpeicher.laden(); zurAgora(); },
    oeffne: id => oeffneThema(id),
    rundeStarten: id => { if (id) THEMA = paketVon(id); starteRunde(); },
    sprich,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
