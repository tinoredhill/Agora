/* Agora v1e – Oberflaeche. Lernlogik in lernen.js, Speicher in store.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const G = window.GRAFIK;
  let PAKETE = [], STAND = null, VIEW = 'start', THEMA = null, RUNDE = null, AUFGABE = null, ENDE = null;
  let weiterTimer = 0, zeitTimer = 0, zeitStart = 0, beantwortet = false, IMPORT = null, toastTimer = 0;
  let tastenWert = '', gedreht = false, tonHinweisGezeigt = false, tonProblem = false, audioCtx = null, rauschen = null;
  const T = { autoWeiterMs: 700, flipMs: 220, festeMs: null, tonStartMs: 2000, memoryMs: 900 };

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
    if (v !== 'lernen') klangStopp();
    const app = $('app'), tast = app.classList.contains('tastatur'), eng = app.classList.contains('eng');
    app.className = 'phone page-' + seite + (tast ? ' tastatur' : '') + (eng ? ' eng' : '');
    $('halle').innerHTML = v === 'start' ? G.saeulenhalle : '';
    layoutZuruecksetzen();
  }
  function themaMitFaelligen() {
    const now = Agora.jetzt();
    let best = null, n = -1;
    for (const p of PAKETE) { const f = Agora.faelligHeute(Agora.themaStand(STAND, p), now); if (f > n) { n = f; best = p; } }
    if (n > 0) return best;
    return PAKETE.find(p => { const ts = Agora.themaStand(STAND, p); return Agora.begonnen(ts) && Agora.aktuellesLevel(ts, p); }) || PAKETE[0];
  }
  function maleHeute() {
    const now = Agora.jetzt();
    const summe = PAKETE.reduce((a, p) => a + Agora.faelligHeute(Agora.themaStand(STAND, p), now), 0);
    const t = Agora.tagesInfo(STAND, now);
    const anteil = Math.min(1, t.heute / t.ziel);
    const serie = t.serie === 1 ? '1 Tag in Folge' : `${t.serie} Tage in Folge`;
    $('heute').innerHTML = `<div class="tile heute" role="button" tabindex="0" data-testid="kachel-heute">
      <div class="icon heute-zahl" data-testid="heute-faellig">${summe}</div>
      <div class="body"><h2>Heute fällig</h2>
        <div class="ziel"><div class="ziel-balken"><i style="width:${(anteil * 100).toFixed(1)}%"></i></div><span data-testid="tagesziel">${Math.min(t.heute, t.ziel)} / ${t.ziel}</span></div>
        <div class="meta"><span data-testid="serie">${t.erreicht ? 'Tagesziel erreicht · ' : 'Tagesziel · '}Serie: ${serie}</span></div></div></div>`;
  }
  function maleStart() {
    maleHeute();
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
    const n = p.levels.length;   // bis 6 Stufen wie bisher; mehr Stufen (Kyrillisch 9) gleichmässig von 236 bis 342 px
    const breiten = n <= 6 ? [252, 272, 292, 310, 326, 342].slice(-n) : Array.from({ length: n }, (_, i) => Math.round(236 + (342 - 236) * i / (n - 1)));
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
    $('themaUeb').textContent = p.uebungen || '';
    $('btnWeiter').textContent = ts.meister ? 'Wiederholen' : 'Weiterlernen';
  }

  /* ---------- Lernrunde ---------- */
  function starteRunde() {
    RUNDE = Agora.baueRunde(STAND, THEMA, Agora.jetzt());
    zeigeAufgabe();
    feldFokus();                                                // synchron im Tap auf Weiterlernen / Nächstes Level / Nochmals
  }
  /* «Level» in der Leiste = Inhalts-Level wie auf der Themenseite (nicht die Leiter-Stufe 0/1/2).
     Der Helm bedeutet nur die zeitgesteuerte Form, nicht das Level «Spartaner-Modus». */
  function leisteTitel(p, runde) {
    let l = runde.level != null ? p.levels.find(x => x.nr === runde.level) : null;
    // Spartaner-Runde ohne aktuelles Level (alle Inhaltsstufen bestanden): Nummer der Spartaner-Stufe des Themas
    if (!l && runde.typ === 'spartaner') l = p.levels.find(x => x.typ === 'spartaner') || { nr: p.levels.length + 1, label: 'Spartaner-Modus' };
    if (l) {
      const name = l.el ? `<span class="el">${esc(l.label)}</span>` : esc(l.label);
      return `Level ${l.nr} · ${name}`;
    }
    if (runde.typ === 'wiederholen') return 'Wiederholen';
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
    $('zaehler').textContent = `${n} von ${m}` + punkteStand();
    $('balken').style.width = (n / m * 100).toFixed(3) + '%';
    $('zeitbalken').hidden = !zeit;
    document.querySelector('[data-view="lernen"]').classList.toggle('spartaner', !!zeit);
    const f = $('aufgabe');
    f.innerHTML = '';
    f.dataset.form = AUFGABE.art === 'pruefen' ? AUFGABE.form : AUFGABE.art;
    ({ kaertchen: maleKaertchen, pruefen: malePruefen, memory: maleMemory, wort: maleWort, lueckentext: maleLuecken, gruppieren: maleGruppieren })[AUFGABE.art](f);
    zeigeView('lernen');
    if (zeit) starteZeit();
  }
  function punkteStand() { return THEMA && THEMA.punkte && RUNDE ? ` · ${RUNDE.punkte || 0} P` : ''; }
  function punkteText(info) {
    if (!info || info.punkte == null) return '';
    return ` <span class="punkte" data-testid="punkte-plus">+${info.punkte}${info.bonus ? ' · Serie +' + info.bonus : ''}</span>`;
  }
  function aktion(html) { return `<div class="aktion" id="aktion">${html || ''}</div>`; }
  function weiterKnopf(text) { $('aktion').classList.remove('leer'); $('aktion').innerHTML = `<button class="btn-primary" type="button" id="btnNaechste" data-testid="weiter">${text || 'Weiter'}</button>`; $('btnNaechste').addEventListener('click', () => { if (Date.now() - letzteAktion < 250) return; naechste(); }); }
  function naechste() {
    stopTimer();
    zeigeAufgabe();                                             // rendert synchron; das Feld (falls da) ist dasselbe Element
    if (!feldFokus()) { const a = document.activeElement; if (a && a.blur && a.tagName === 'INPUT') a.blur(); }   // Auswahl-Karte: Tastatur darf zu
  }
  function autoWeiter() { if (T.autoWeiterMs >= 0) weiterTimer = setTimeout(naechste, T.autoWeiterMs); }
  function antworte(ergebnis) {
    if (beantwortet) return null;
    beantwortet = true; letzteAktion = Date.now();
    clearTimeout(zeitTimer); zeitTimer = 0;
    const zb = $('zeitbalken').firstElementChild; const r = zb.getBoundingClientRect(), pr = zb.parentElement.getBoundingClientRect();
    zb.style.transition = 'none'; if (pr.width) zb.style.transform = `scaleX(${(r.width / pr.width).toFixed(3)})`;
    const vorher = Agora.tagesInfo(STAND, Agora.jetzt());
    const a = AUFGABE, ms = typeof T.festeMs === 'number' ? T.festeMs : (a && a.t0 ? Date.now() - a.t0 : null);
    const info = Agora.antworte(STAND, THEMA, RUNDE, ergebnis, Agora.jetzt(), { ms, fest: a && a.fest });
    speichern();
    const nachher = Agora.tagesInfo(STAND, Agora.jetzt());
    if (!vorher.erreicht && nachher.erreicht) toast(`Tagesziel erreicht · Serie: ${nachher.serie} ${nachher.serie === 1 ? 'Tag' : 'Tage'}`);
    $('zaehler').textContent = `${Math.min(RUNDE.idx, RUNDE.items.length)} von ${RUNDE.items.length}` + punkteStand();
    return info;
  }

  function glyphKlasse(p) { return p.art === 'zeichen' ? 'el' : p.art === 'buchstaben' ? 'text' : p.art === 'funk' ? 'zahl funk' : 'zahl'; }
  /* Kaertchen: zuerst nur Vorderseite, Tippen dreht um, erst dann Bewertung (Massstab 12.2) */
  function maleKaertchen(f) {
    const k = AUFGABE.karte, p = THEMA;
    let vorne, hinten;
    if (p.art === 'zeichen' && k.gruppe === 'wort') {
      // v1e Kyrillisch: Wortkarte (ganze Wörter lesen)
      vorne = `<p class="glyph-lambda vorne-glyph wort">${esc(k.klein)}</p>`;
      hinten = `<p class="glyph-lambda ref wort">${esc(k.klein)}</p><p class="reveal-name klein ky" data-testid="rueckseite-name">${esc(k.name)}</p>
        <p class="ky-zeile" data-testid="rueckseite-de">Deutsch: <b>${esc(k.wortDe)}</b></p>
        <p class="ky-knoepfe"><button class="back-row" type="button" data-testid="wort-anhoeren" id="btnWortK">Wort anhören</button></p>`;
    } else if (p.art === 'zeichen' && k.laut) {
      // v1e Kyrillisch: Buchstabe mit Laut, Beispielwort und Aufnahme
      hinten = `<p class="glyph-lambda ref">${esc(k.klein)}</p><p class="reveal-name ky${k.name.length > 7 ? ' klein' : ''}" data-testid="rueckseite-name">${esc(k.name)}</p><p class="gross-zeile">${esc(k.gross)} ${esc(k.klein)}</p>
        <p class="ky-zeile" data-testid="rueckseite-laut">${esc(k.laut)}</p>
        <p class="ky-zeile beispiel" data-testid="rueckseite-wort"><span class="el">${esc(k.wort)}</span> · ${esc(k.wortUmschrift)} · ${esc(k.wortDe)}</p>
        <p class="ky-knoepfe"><button class="back-row" type="button" data-testid="anhoeren" id="btnAnhoerenK">Anhören</button><button class="back-row" type="button" data-testid="wort-anhoeren" id="btnWortK">Wort anhören</button></p>`;
      vorne = `<p class="glyph-lambda vorne-glyph">${esc(k.klein)}</p>`;
    } else if (p.art === 'zeichen') {
      vorne = `<p class="glyph-lambda vorne-glyph">${esc(k.klein)}</p>`;
      hinten = `<p class="glyph-lambda ref">${esc(k.klein)}</p><p class="reveal-name" data-testid="rueckseite-name">${esc(k.name)}</p><p class="gross-zeile">${esc(k.gross)} ${esc(k.klein)}${k.endform ? ' ' + esc(k.endform) : ''}</p>`;
    } else {
      vorne = `<p class="glyph-lambda vorne-glyph cinzel">${esc(k.zeichen)}</p>`;
      hinten = `<p class="glyph-lambda ref cinzel">${esc(k.zeichen)}</p><p class="reveal-name" data-testid="rueckseite-name">${esc(k.name)}</p><p class="gross-zeile"><button class="back-row" type="button" data-testid="anhoeren" id="btnAnhoerenK" style="margin:0 auto">Anhören</button></p>`;
    }
    gedreht = false;
    f.innerHTML = `<div class="card-stage"><div class="stone-card flip" role="button" tabindex="0" aria-label="Karte umdrehen" data-testid="kaertchen" data-seite="vorne"><div class="edge"></div><div class="flip-inhalt" id="flipInhalt">${vorne}<p class="tipp-hinweis" data-testid="tipp-hinweis">Tippen zum Umdrehen</p></div></div></div>
      <div class="grade verdeckt" id="grade" data-testid="grade"><button class="no" type="button" data-note="falsch" data-testid="nicht-gewusst">Nicht gewusst</button><button class="mid" type="button" data-note="fast" data-testid="fast">Fast</button><button class="yes" type="button" data-note="richtig" data-testid="gewusst">Gewusst</button></div>`;
    const karte = f.querySelector('.stone-card.flip');
    const zeigeHinten = () => {
      const inh = karte.querySelector('.flip-inhalt'); if (!inh || !karte.isConnected) return;
      inh.innerHTML = hinten; karte.dataset.seite = 'hinten'; karte.setAttribute('aria-label', 'Rückseite: ' + k.name);
      const ah = $('btnAnhoerenK'); if (ah) ah.addEventListener('click', ev => { ev.stopPropagation(); if (k.audio) spieleTon(k.audio, k.klein, p.stimme); else sprich(k.sprich || k.name, p.stimme); });
      const wk = $('btnWortK'); if (wk) wk.addEventListener('click', ev => { ev.stopPropagation(); sprichFremd(k.wort || k.klein, p.stimme); });
    };
    const drehe = () => {
      if (gedreht) return; gedreht = true;
      const ruhig = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const ms = ruhig ? 0 : T.flipMs;
      $('grade').classList.remove('verdeckt');
      if (ms <= 0) { zeigeHinten(); return; }
      karte.style.transition = `transform ${ms}ms ease-in`; karte.style.transform = 'perspective(900px) rotateY(90deg)';
      setTimeout(() => {
        zeigeHinten();
        karte.style.transition = 'none'; karte.style.transform = 'perspective(900px) rotateY(-90deg)'; void karte.offsetWidth;
        karte.style.transition = `transform ${ms}ms ease-out`; karte.style.transform = 'perspective(900px) rotateY(0deg)';
        setTimeout(() => { karte.style.transition = ''; karte.style.transform = ''; }, ms + 30);
      }, ms);
    };
    karte.addEventListener('click', drehe);
    karte.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); drehe(); } });
    f.querySelectorAll('.grade button').forEach(b => b.addEventListener('click', () => { if (!gedreht) return; if (antworte(b.dataset.note)) naechste(); }));
  }
  function promptHtml(a, chip) {
    let frage = esc(a.frage);
    if (a.anzeige && THEMA.art === 'zeichen') frage = frage.replace(esc(a.anzeige), `<span class="el">${esc(a.anzeige)}</span>`);
    return `<div class="prompt"><p class="ask" data-testid="frage">${frage}</p>${chip || ''}</div>`;
  }
  function chipHtml(a) { const wort = THEMA.art === 'zeichen' && a.karte && a.karte.gruppe === 'wort' ? ' wort' : ''; return a.anzeige == null ? '' : `<div class="lambda-chip ${glyphKlasse(THEMA) === 'el' ? '' : glyphKlasse(THEMA)}${wort}" data-testid="chip">${esc(a.anzeige)}</div>`; }
  const LAUTSPRECHER = '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M8 17h7l9-7v24l-9-7H8z" fill="#0E7AC4"/><path d="M29 15c3 2 4.5 4.5 4.5 7s-1.5 5-4.5 7M33 10c5 3.5 7 7.5 7 12s-2 8.5-7 12" fill="none" stroke="#1DA3FB" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const LOESCHEN = '<svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true"><path d="M8 1h15a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8L1 9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 5.5l7 7M19 5.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const HOER_FORMEN = ['hoeren', 'hoerenWahl', 'zahlHoeren', 'textHoeren', 'spruch'];
  function tonHinweisHtml() {
    const zeigen = !tonHinweisGezeigt || tonProblem;
    if (!zeigen) return '';
    tonHinweisGezeigt = true; window.__tonHinweise = (window.__tonHinweise || 0) + 1;
    return `<p class="ton-hinweis${tonProblem ? ' stark' : ''}" id="tonHinweis" data-testid="ton-hinweis">Kein Ton? Lautlos-Schalter prüfen</p>`;
  }
  function hoerKnopf(a) { return `<button class="lambda-chip hoeren" type="button" id="btnHoeren" data-testid="hoeren">${LAUTSPRECHER}Anhören</button>`; }
  function abspielen(a) {
    const gespielt = () => {
      if (AUFGABE !== a) return;
      if (!a.gehoert) { a.gehoert = true; a.t0 = Date.now(); }
      const k = $('btnHoeren'); if (k && k.lastChild && k.lastChild.nodeType === 3) k.lastChild.textContent = 'Nochmals hören';   // Wiederholen-Knopf
    };
    if (a.audio) { spieleTon(a.audio, a.sprichErsatz, THEMA.stimme).then(ok => { if (ok) gespielt(); else ohneTon(a); }); return; }
    const ok = sprich(a.sprich, a.hoerLangs || THEMA.stimme, { rate: a.rate, klang: a.klang, ende: gespielt, fehler: () => ohneTon(a) });
    if (!ok) ohneTon(a);
  }
  /* v1f: Hör-Aufgabe ohne Ton (keine Stimme, Fehler beim Abspielen): dieselbe Karte als Auswahl, keine Wertung als Fehler */
  function ohneTon(a) {
    if (AUFGABE !== a || beantwortet || a.art !== 'pruefen' || a.form !== 'hoeren' || THEMA.art === 'funk' || !RUNDE) return;
    AUFGABE = Agora.aufgabe(STAND, THEMA, Object.assign({}, RUNDE.items[RUNDE.idx], { ohneTon: true }));
    const f = $('aufgabe'); f.innerHTML = ''; f.dataset.form = AUFGABE.form; malePruefen(f);
    window.__ohneTon = (window.__ohneTon || 0) + 1;
  }
  /* Welche Themen eine passende Stimme haben (Flieger Englisch, Griechisch Deutsch). Leere Liste = noch unbekannt → erlaubt. */
  function stimmenPruefen() {
    const da = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    const vs = da ? (speechSynthesis.getVoices() || []) : [];
    for (const p of PAKETE) {
      const langs = p.art === 'buchstaben' ? p.stimme : p.hoerStimme;
      if (!langs) continue;
      Agora.setzeStimme(p.id, da && (!vs.length || !!stimmeWaehlen(langs)));
    }
  }
  /* v1e: EIN Eingabefeld für die ganze Sitzung. iOS öffnet die Tastatur nur bei focus() synchron in einer Nutzergeste;
     darum wird dasselbe Element in jede Eintipp-Karte eingesetzt und im Tap-/Enter-Handler sofort fokussiert. */
  let EIN = null, letzteAktion = 0;
  function eingabeFeld() {
    if (EIN) return EIN;
    EIN = document.createElement('input');
    EIN.className = 'feld'; EIN.id = 'eingabe'; EIN.type = 'text';
    EIN.setAttribute('data-testid', 'eingabe'); EIN.setAttribute('inputmode', 'text'); EIN.setAttribute('autocomplete', 'off');
    EIN.setAttribute('autocorrect', 'off'); EIN.setAttribute('spellcheck', 'false'); EIN.setAttribute('enterkeyhint', 'done');
    EIN.addEventListener('beforeinput', ev => { if (beantwortet) ev.preventDefault(); });
    EIN.addEventListener('input', () => { if (beantwortet && EIN.dataset.wert != null && EIN.value !== EIN.dataset.wert) EIN.value = EIN.dataset.wert; });
    EIN.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault(); ev.stopPropagation();          // nicht zusätzlich in den Ziffernfeld-Handler
      if (ev.repeat || ev.isComposing) return;              // gedrückt gehaltenes Enter: nichts doppelt
      if (beantwortet) { if (Date.now() - letzteAktion >= 250) naechste(); }   // Weiter erst 250 ms nach dem Prüfen (kein Überspringen der Rückmeldung)
      else pruefeEingabe();
    });
    return EIN;
  }
  function feldFokus() {
    // synchron aufrufen (im Tap-/Enter-Handler); nur wenn die aktuelle Karte ein Textfeld hat
    if (EIN && EIN.isConnected && !beantwortet && VIEW === 'lernen') { try { EIN.focus({ preventScroll: true }); } catch (e) { EIN.focus(); } return true; }
    return false;
  }
  function malePruefen(f) {
    const a = AUFGABE; a.t0 = Date.now();
    const hoeren = HOER_FORMEN.includes(a.form);
    if (a.form === 'auswahl' || a.form === 'hoeren' || a.form === 'zeichen' || a.form === 'lesen' || a.form === 'hoerenWahl') {
      let chip = chipHtml(a);
      if (hoeren) chip = hoerKnopf(a) + tonHinweisHtml();
      if (a.form === 'zeichen') chip = '';
      const el = a.optionenEl || (THEMA.art === 'zeichen' && a.richtung !== 'vor');
      const lang = a.lang ? ' lang' : '';
      f.innerHTML = promptHtml(a, chip) + `<div class="choices${a.form === 'zeichen' ? ' sechs' : ''}${lang}" data-testid="optionen">` +
        a.optionen.map((o, i) => `<button class="choice${el ? ' el' : ''}" type="button" data-i="${i}" data-wert="${esc(o)}">${esc(o)}</button>`).join('') + '</div>' + aktion();
      $('aktion').classList.add('leer');
      f.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => waehle(b)));
      if (hoeren) { $('btnHoeren').addEventListener('click', () => abspielen(a)); setTimeout(() => { if (AUFGABE === a) abspielen(a); }, 250); }
      return;
    }
    // eintippen / rechnen / Funk (Ziffernfeld oder Kennzeichen tippen)
    const feld = a.form === 'rechnen' || !!a.tastenfeld;
    let chip = chipHtml(a);
    if (hoeren) {
      chip = hoerKnopf(a);
      if (a.form === 'spruch' && (a.mitlesen || !window.speechSynthesis)) chip += `<p class="spruch-text" data-testid="spruch-text">${esc(a.spruchMaske)}</p>`;
      chip += tonHinweisHtml();
    }
    if (feld) {
      tastenWert = '';
      const tasten = ['1', '2', '3', '4', '5', '6', '7', '8', '9', a.tastenfeld && a.tastenfeld.dezimal ? '.' : '', '0', 'loeschen'];
      f.innerHTML = promptHtml(a, chip) + `<div class="antwort-karte zahlfeld" data-testid="antwort-karte">
          <div class="feld anzeige" id="eingabe" data-testid="eingabe" role="status" aria-label="Eingabe"></div>
          <p class="rueckmeldung" id="rueck" data-testid="rueckmeldung"></p></div>
        <div class="ziffernfeld" data-testid="ziffernfeld">${tasten.map(t => t === '' ? '<span></span>' : `<button class="taste${t === 'loeschen' ? ' loeschen' : ''}" type="button" data-taste="${t}" data-testid="taste-${t === '.' ? 'punkt' : t}" aria-label="${t === 'loeschen' ? 'Löschen' : t === '.' ? 'Dezimalpunkt' : t}">${t === 'loeschen' ? LOESCHEN : t}</button>`).join('')}</div>` +
        aktion(`<button class="btn-primary" type="button" id="btnPruefen" data-testid="pruefen">Prüfen</button>`);
      f.querySelectorAll('.taste').forEach(b => b.addEventListener('click', () => taste(b.dataset.taste)));
    } else {
      f.innerHTML = promptHtml(a, chip) + `<div class="antwort-karte" data-testid="antwort-karte">
          <label for="eingabe">${a.textfeld ? 'Kennzeichen' : 'Antwort'}</label>
          <span id="eingabeSlot"></span>
          <p class="rueckmeldung" id="rueck" data-testid="rueckmeldung"></p></div><div class="luft"></div>` +
        aktion(`<button class="btn-primary" type="button" id="btnPruefen" data-testid="pruefen">Prüfen</button>`);
      const inp = eingabeFeld();
      inp.value = ''; inp.readOnly = false; inp.className = 'feld'; delete inp.dataset.wert;
      inp.setAttribute('autocapitalize', a.textfeld ? 'characters' : 'words');
      inp.placeholder = a.textfeld ? 'HB-…' : 'Hier tippen';
      $('eingabeSlot').replaceWith(inp);
      const karte = f.querySelector('.antwort-karte');
      karte.addEventListener('click', ev => { if (ev.target !== inp && !beantwortet) feldFokus(); });
    }
    $('btnPruefen').addEventListener('click', () => { if (!beantwortet) pruefeEingabe(); });
    if (hoeren) { $('btnHoeren').addEventListener('click', () => abspielen(a)); setTimeout(() => { if (AUFGABE === a) abspielen(a); }, 250); }
  }
  function taste(t) {
    if (beantwortet || !AUFGABE || !$('eingabe') || $('eingabe').tagName === 'INPUT') return;
    if (t === 'loeschen') tastenWert = tastenWert.slice(0, -1);
    else if (t === '.') { if (!tastenWert.includes('.') && tastenWert.length) tastenWert += '.'; }
    else if (tastenWert.length < 8) tastenWert += t;
    $('eingabe').textContent = tastenWert;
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
    const a = AUFGABE, inp = $('eingabe'), istFeld = inp.tagName !== 'INPUT', wert = istFeld ? tastenWert : inp.value;
    if (!wert.trim() && !a.zeitAbgelaufen) { if (istFeld) ruettel(inp); else inp.focus(); return; }
    const erg = a.vergleich ? Agora.vergleicheFunk(wert, a) : a.form === 'rechnen' ? Agora.vergleicheZahl(wert, a.loesung) : Agora.vergleiche(wert, a.karte, THEMA);
    zeigeEingabeErgebnis(erg, false);
  }
  function zeigeEingabeErgebnis(erg, zeitAus) {
    const a = AUFGABE, inp = $('eingabe');
    const info = antworte(erg); if (!info) return;
    if (inp.tagName === 'INPUT') inp.dataset.wert = inp.value;
    inp.classList.add(erg);   // v1e: nicht readOnly (iOS könnte sonst die Tastatur schliessen); Eingabe nach dem Prüfen sperrt beforeinput
    const r = $('rueck');
    if (erg === 'richtig') { r.className = 'rueckmeldung gut'; r.innerHTML = 'Richtig.' + punkteText(info); }
    else if (erg === 'fast') { r.className = 'rueckmeldung fast'; r.innerHTML = `Fast. Richtig geschrieben: <b>${esc(a.loesungText)}</b>`; }
    else { r.className = 'rueckmeldung schlecht'; r.innerHTML = (zeitAus ? 'Zeit abgelaufen. ' : '') + `Richtig ist: <b>${esc(a.loesungText)}</b>`; }
    if (a.spruch) r.innerHTML += `<span class="gesendet" data-testid="gesendet">${esc(a.spruch)}</span>`;
    const textfeld = inp.tagName === 'INPUT';
    if (erg === 'richtig') { $('btnPruefen').textContent = 'Weiter'; $('btnPruefen').onclick = naechste; if (!textfeld) autoWeiter(); }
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
  /* v1f Memory (Massstab 17.3): verdeckte Kacheln, zwei aufdecken; Fehler = vermeidbarer Fehlgriff (Partner war schon offen) */
  function maleMemory(f) {
    const a = AUFGABE; let offen = [], fehler = 0, fertig = 0, sperre = false; const gesehen = new Set();
    f.innerHTML = promptHtml(a) + `<div class="memory sp${a.spalten}${a.lang ? ' lang' : ''}" style="--zeilen:${Math.ceil(a.kacheln.length / a.spalten)}" data-testid="memory">` +
      a.kacheln.map((t, i) => `<button class="mkachel" type="button" data-i="${i}" data-id="${esc(t.id)}" data-seite="${t.seite}" data-testid="mk-${i}" aria-label="Verdeckte Karte"><span class="mrueck" aria-hidden="true"></span><span class="mtext${a.aEl && t.seite === 'a' ? ' el' : ''}">${esc(t.text)}</span></button>`).join('') +
      `</div><p class="rueckmeldung" id="rueck" data-testid="rueckmeldung"></p>` + aktion();
    $('aktion').classList.add('leer');
    const kacheln = [...f.querySelectorAll('.mkachel')];
    const zu = (x, y) => { x.classList.remove('offen'); y.classList.remove('offen'); x.setAttribute('aria-label', 'Verdeckte Karte'); y.setAttribute('aria-label', 'Verdeckte Karte'); sperre = false; };
    kacheln.forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('offen') || b.classList.contains('gefunden')) return;
      if (sperre) { const [x, y] = offen.splice(0); clearTimeout(memoryTimer); zu(x, y); }   // schneller Tipp: altes Paar sofort zu
      b.classList.add('offen'); b.setAttribute('aria-label', b.textContent); offen.push(b);
      if (offen.length < 2) return;
      const [x, y] = offen;
      if (x.dataset.id === y.dataset.id) {
        offen = []; x.classList.add('gefunden'); y.classList.add('gefunden'); gesehen.add(x.dataset.i); gesehen.add(y.dataset.i);
        if (++fertig === a.paare.length) memoryFertig(fehler);
        return;
      }
      const partner = kacheln.find(k => k !== x && k.dataset.id === x.dataset.id);
      if (partner && gesehen.has(partner.dataset.i)) fehler++;
      gesehen.add(x.dataset.i); gesehen.add(y.dataset.i);
      a.fehler = fehler; sperre = true;
      memoryTimer = setTimeout(() => { if (offen[0] === x) { offen = []; zu(x, y); } }, T.memoryMs);
    }));
  }
  let memoryTimer = 0;
  function memoryFertig(fehler) {
    const erg = Agora.memoryErgebnis(fehler), info = antworte(erg); if (!info) return;
    const r = $('rueck');
    r.className = 'rueckmeldung ' + (erg === 'richtig' ? 'gut' : erg === 'fast' ? 'fast' : 'schlecht');
    r.textContent = 'Alle Paare gefunden' + (fehler === 0 ? '.' : fehler === 1 ? ' – ein vermeidbarer Fehlgriff.' : ` – ${fehler} vermeidbare Fehlgriffe${erg === 'falsch' ? ', das üben wir nochmals' : ''}.`);
    if (erg === 'richtig') autoWeiter(); weiterKnopf();
  }
  /* v1f Wort zusammensetzen (Massstab 17.4): Kacheln antippen, «Zurück» nimmt die letzte zurück, «Prüfen» wertet */
  function maleWort(f) {
    const a = AUFGABE, gebaut = [];
    const ziel = a.codewoerter ? `<p class="wort-vorgabe" data-testid="wort-vorgabe">${esc(a.wort)}</p>`
      : `<p class="wort-vorgabe" data-testid="wort-vorgabe">${esc(a.umschrift)}</p>${a.de ? `<p class="wort-de">${esc(a.de)}</p>` : ''}`;
    f.innerHTML = promptHtml(a) + `<div class="wort-ziel">${ziel}</div>` +
      `<div class="wort-slots${a.codewoerter ? ' code' : ''}" style="--n:${a.ziel.length}" data-testid="wort-slots">${a.ziel.map(() => `<span class="wslot${a.el ? ' el' : ''}"></span>`).join('')}</div>` +
      `<div class="wort-kacheln${a.codewoerter ? ' code' : ''}" data-testid="wort-kacheln">${a.kacheln.map((t, i) => `<button class="choice wk${a.el ? ' el' : ''}" type="button" data-id="${t.id}" data-z="${esc(t.z)}" data-testid="wk-${i}">${esc(t.text)}</button>`).join('')}</div>` +
      `<p class="rueckmeldung" id="rueck" data-testid="rueckmeldung"></p>` +
      aktion(`<button class="btn-ghost" type="button" id="btnWortZurueck" data-testid="wort-zurueck" disabled>Zurück</button><button class="btn-primary" type="button" id="btnPruefen" data-testid="pruefen" disabled>Prüfen</button>`);
    const slots = [...f.querySelectorAll('.wslot')];
    const male = () => {
      slots.forEach((s_, i) => { s_.textContent = gebaut[i] ? gebaut[i].textContent : ''; s_.classList.toggle('voll', !!gebaut[i]); });
      $('btnWortZurueck').disabled = !gebaut.length || beantwortet; $('btnPruefen').disabled = gebaut.length !== a.ziel.length || beantwortet;
      a.gebaut = gebaut.map(b => b.dataset.z);
    };
    f.querySelectorAll('.wk').forEach(b => b.addEventListener('click', () => {
      if (beantwortet || b.classList.contains('erledigt') || gebaut.length >= a.ziel.length) return;
      b.classList.add('erledigt'); gebaut.push(b); male();
    }));
    $('btnWortZurueck').addEventListener('click', () => { if (beantwortet || !gebaut.length) return; gebaut.pop().classList.remove('erledigt'); male(); });
    $('btnPruefen').addEventListener('click', () => {
      if (beantwortet || gebaut.length !== a.ziel.length) return;
      const erg = Agora.wortErgebnis(THEMA, a, gebaut.map(b => b.dataset.z)), info = antworte(erg); if (!info) return;
      slots.forEach((s_, i) => s_.classList.add(gebaut[i].dataset.z === a.ziel[i] ? 'gut' : 'schlecht'));
      f.querySelectorAll('.wk').forEach(b => b.classList.add('gesperrt'));
      const r = $('rueck'), loes = a.codewoerter ? a.ziel.map(z => (a.kacheln.find(t => t.z === z) || {}).text).join(' · ') : a.wort;
      r.className = 'rueckmeldung ' + (erg === 'richtig' ? 'gut' : erg === 'fast' ? 'fast' : 'schlecht');
      r.innerHTML = erg === 'richtig' ? 'Richtig.' : erg === 'fast' ? `Gleiche Umschrift – geschrieben wird es <span class="${a.el ? 'el' : ''}">${esc(loes)}</span>.` : `Richtig wäre: <span class="${a.el ? 'el' : ''}">${esc(loes)}</span>`;
      if (erg === 'richtig') autoWeiter(); weiterKnopf();
    });
    male();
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
    let punkte = '';
    if (e.punkte != null) punkte = `<p class="punkte-zeile${e.rekordNeu ? ' neu' : ''}" data-testid="punkte">${e.rekordNeu ? `Neuer Rekord: ${e.punkte} Punkte` : `${e.punkte} Punkte · Rekord ${e.rekord}`}</p>`;
    $('finale').innerHTML = `<div class="wreath-wrap${leer ? ' leer' : ''}">${G.kranzSaeule}</div><h1 data-testid="abschluss-titel">${esc(h1)}</h1><p class="lead${unter ? ' zwei' : ''}">${esc(lead)}</p>${unter ? `<p class="unter">${esc(unter)}</p>` : ''}
      <div class="stats"><div class="stat good"><span class="n" data-testid="stat-gewusst">${e.stats.gewusst}</span><span class="l">Gewusst</span></div><div class="stat mid"><span class="n" data-testid="stat-fast">${e.stats.fast}</span><span class="l">Fast</span></div><div class="stat again"><span class="n" data-testid="stat-nochmals">${e.stats.nochmals}</span><span class="l">Nochmals</span></div></div>${e.stats.kennengelernt ? `<p class="kennengelernt" data-testid="kennengelernt">dazu ${e.stats.kennengelernt} ${e.stats.kennengelernt === 1 ? 'neue Karte' : 'neue Karten'} kennengelernt</p>` : ''}${punkte}`;
    const weiterText = e.art === 'nicht' ? 'Nochmals' : e.naechstesLevel ? 'Nächstes Level' : 'Nächste Runde';
    const weiterId = e.art === 'nicht' ? 'nochmals' : 'naechstes-level';
    $('abschlussKnoepfe').innerHTML = `<div class="abschluss-knoepfe"><button class="btn-primary" type="button" id="btnAbschlussWeiter" data-testid="${weiterId}">${weiterText}</button>` +
      '<button class="btn-ghost" type="button" data-zur-agora data-testid="zur-agora">Zur Agora</button></div>';
    $('btnAbschlussWeiter').addEventListener('click', starteRunde);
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
  /* Funk-Klang: speechSynthesis laesst sich nicht durch WebAudio leiten. Darum laeuft parallel
     ein bandbegrenztes Rauschen (300–3400 Hz); die Stimme selbst bleibt ungefiltert (Massstab 12.5). */
  function klangStart(dauerMs) {
    klangStopp();
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume().catch(() => {});
      const n = audioCtx.sampleRate * 2, buf = audioCtx.createBuffer(1, n, audioCtx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
      const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
      const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
      const g = audioCtx.createGain(); g.gain.value = 0.05;
      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(audioCtx.destination);
      src.start();
      rauschen = { src, timer: setTimeout(klangStopp, Math.min(15000, dauerMs + 900)) };
      window.__rauschen = (window.__rauschen || 0) + 1;
      return true;
    } catch (e) { return false; }
  }
  function klangStopp() { if (!rauschen) return; clearTimeout(rauschen.timer); try { rauschen.src.stop(); } catch (e) {} rauschen = null; }
  function tonHinweisStark() { tonProblem = true; const h = $('tonHinweis'); if (h) h.classList.add('stark'); else { const k = $('btnHoeren'); if (k) k.insertAdjacentHTML('afterend', '<p class="ton-hinweis stark" id="tonHinweis" data-testid="ton-hinweis">Kein Ton? Lautlos-Schalter prüfen</p>'); } }
  /* v1e Kyrillisch: Tonaufnahme (Wikimedia Commons, CC BY-SA 3.0) über fetch + WebAudio – kein Range-Request, darum auch offline aus dem Cache.
     Schlägt das fehl, Rückfall auf die Sprachausgabe (ru-RU). */
  const TON_PUFFER = {};
  async function spieleTon(url, ersatz, langs) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('kein WebAudio');
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume().catch(() => {});
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      if (!TON_PUFFER[url]) {
        const daten = await (await fetch(url)).arrayBuffer();
        TON_PUFFER[url] = await new Promise((ok, fehler) => { const r = audioCtx.decodeAudioData(daten, ok, fehler); if (r && r.then) r.then(ok, fehler); });
      }
      const src = audioCtx.createBufferSource(); src.buffer = TON_PUFFER[url]; src.connect(audioCtx.destination); src.start(0);
      window.__agoraTon = { url, ok: true };
      return true;
    } catch (e) { window.__agoraTon = { url, ok: false }; return sprichFremd(ersatz, langs); }
  }
  /* Sprachausgabe in einer Fremdsprache (Kyrillisch: ru-RU). Ohne passende Stimme lieber nichts als falsch vorlesen. */
  function sprichFremd(text, langs) {
    const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    if (vs.length && !stimmeWaehlen(langs)) { toast('Keine russische Stimme auf diesem Gerät.'); return false; }
    return sprich(text, langs);
  }
  function sprich(text, langs, opt) {
    langs = langs || ['de-CH', 'de-DE', 'de']; opt = opt || {};
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { tonHinweisStark(); toast('Diese Stimme gibt es auf diesem Gerät nicht.'); return false; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = stimmeWaehlen(langs);
      u.lang = v ? v.lang : langs[0]; if (v) u.voice = v;
      u.rate = opt.rate || 0.9;
      let gestartet = false;
      const pruef = setTimeout(() => { if (!gestartet) tonHinweisStark(); }, T.tonStartMs);
      u.onstart = () => { gestartet = true; clearTimeout(pruef); };
      u.onend = () => { gestartet = true; clearTimeout(pruef); klangStopp(); if (opt.ende) opt.ende(); };
      u.onerror = () => { clearTimeout(pruef); klangStopp(); tonHinweisStark(); if (opt.fehler) opt.fehler(); else if (opt.ende) opt.ende(); };
      if (opt.klang) klangStart(String(text).length * 75 / (opt.rate || 1));
      speechSynthesis.speak(u);
      return true;
    } catch (e) { tonHinweisStark(); toast('Die Stimme konnte nicht abgespielt werden.'); return false; }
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
    STAND = Agora.migriere(IMPORT.stand); IMPORT = null; speichern();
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
    const heuteOeffnen = () => { const p = themaMitFaelligen(); if (p) oeffneThema(p.id); };
    $('heute').addEventListener('click', ev => { if (ev.target.closest('[data-testid=kachel-heute]')) heuteOeffnen(); });
    $('heute').addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); heuteOeffnen(); } });
    $('btnQuellen').addEventListener('click', () => { $('menu').hidden = true; $('quellen').hidden = false; });
    $('btnQuellenZu').addEventListener('click', () => { $('quellen').hidden = true; });
    $('quellen').addEventListener('click', ev => { if (ev.target === $('quellen')) $('quellen').hidden = true; });
    document.addEventListener('keydown', ev => {
      if (VIEW !== 'lernen' || !AUFGABE || !document.querySelector('.ziffernfeld')) return;
      if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); taste(ev.key); }
      else if ((ev.key === '.' || ev.key === ',') && document.querySelector('[data-taste="."]')) { ev.preventDefault(); taste('.'); }
      else if (ev.key === 'Backspace') { ev.preventDefault(); taste('loeschen'); }
      else if (ev.key === 'Enter') { ev.preventDefault(); if (beantwortet) naechste(); else pruefeEingabe(); }
    });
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
    // v1e: Home-Bildschirm-App erkennen (Massstab 16.2/16.3: volle Höhe, Startinhalt unter iOS-Weichzeichner)
    try { if (navigator.standalone || (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches))) document.documentElement.classList.add('standalone'); } catch (e) {}
    grafikEinsetzen();
    bind(); bindLayout();
    STAND = AgoraSpeicher.laden();
    AgoraSpeicher.dauerhaft();
    try { PAKETE = await ladePakete(); } catch (e) { PAKETE = []; toast('Die Themen konnten nicht geladen werden.'); }
    maleStart(); zeigeView('start');
    document.documentElement.dataset.bereit = '1';
    if ('serviceWorker' in navigator && !window.__agoraKeinSW) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (window.speechSynthesis) try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => stimmenPruefen(); } catch (e) {}
    stimmenPruefen();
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
    eingabeElement: () => EIN,
    feldFokussiert: () => !!EIN && document.activeElement === EIN,
    paket: (id) => JSON.parse(JSON.stringify(PAKETE.find(p => p.id === id))),
    setzeUhr: ms => Agora.setzeUhrVersatz(ms),
    saat: n => Agora.setzeSaat(n),
    zeitAus: () => { clearTimeout(zeitTimer); zeitAbgelaufen(); },
    zeitStopp: () => { clearTimeout(zeitTimer); zeitTimer = 0; },
    weiter: () => naechste(),
    neuLaden: () => { STAND = AgoraSpeicher.laden(); zurAgora(); },
    gedreht: () => gedreht,
    taste: t => taste(t),
    tastenWert: () => tastenWert,
    tonHinweis: () => ({ gezeigt: tonHinweisGezeigt, problem: tonProblem }),
    heute: () => Agora.tagesInfo(STAND, Agora.jetzt()),
    oeffne: id => oeffneThema(id),
    rundeStarten: id => { if (id) THEMA = paketVon(id); starteRunde(); },
    sprich,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
