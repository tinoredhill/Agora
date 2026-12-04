/* Agora – Lernlogik ohne DOM (auch in Node testbar). Massstab: vorarbeit/MASSSTAB.md */
(function (wurzel) {
  'use strict';
  const TAG = 86400000;
  const FAECHER = [0, 1, 2, 4, 7, 14, 30];      // Abstand in Tagen je Fach
  const BESTANDEN_AB = 0.85;                       // Quote fuer eine Saeule
  const ALTE_MAX = 6, ALTE_MIN = 2;                // alte Karten je Level-Runde
  const NACHHOLEN_ABSTAND = 3, NACHHOLEN_MAX = 2;   // Bremse: wieder nach 3 Aufgaben, hoechstens 2-mal
  const SPARTANER_RUNDE = 12;
  const STAND_VERSION = 1;

  /* ---------- Zufall (im Test fest) ---------- */
  let saat = (Date.now() >>> 0) || 1;
  function zufall() { saat |= 0; saat = (saat + 0x6D2B79F5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function setzeSaat(s) { saat = (s >>> 0) || 1; }
  function zahl(a, b) { return a + Math.floor(zufall() * (b - a + 1)); }
  function mische(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function eines(arr) { return arr[Math.floor(zufall() * arr.length)]; }

  /* ---------- Uhr (im Test verschiebbar) ---------- */
  let uhrVersatz = 0;
  function jetzt() { return Date.now() + uhrVersatz; }
  function setzeUhrVersatz(ms) { uhrVersatz = ms; }
  function tagEnde(t) { const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function tagStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function inTagen(t, n) { if (n <= 0) return t; const d = new Date(tagStart(t)); d.setDate(d.getDate() + n); d.setHours(4, 0, 0, 0); return d.getTime(); }

  /* ---------- Vergleich beim Eintippen ---------- */
  function normalisiere(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\u00df/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s\-‐‑–—_.,'’`´:;!?]/g, '');
  }
  function abstand(a, b) {
    const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 3;
    let v = Array.from({ length: n + 1 }, (_, j) => j);
    let u = null;
    for (let i = 1; i <= m; i++) {
      const w = [i];
      for (let j = 1; j <= n; j++) {
        w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (u && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) w[j] = Math.min(w[j], u[j - 2] + 1); // vertauschte Buchstaben = 1
      }
      u = v; v = w;
    }
    return v[n];
  }
  /* liefert 'richtig' | 'fast' | 'falsch' */
  function vergleiche(eingabe, karte, paket) {
    const e = normalisiere(eingabe); if (!e) return 'falsch';
    if (paket.art === 'generator') return 'falsch';
    const ziel = [karte.name].concat(karte.auch || []).map(normalisiere);
    if (ziel.includes(e)) return 'richtig';
    // Name einer anderen Karte ist falsch, nie «fast»
    for (const k of paket.karten) if (k !== karte && [k.name].concat(k.auch || [], k.fast || []).map(normalisiere).includes(e)) return 'falsch';
    if ((karte.fast || []).map(normalisiere).includes(e)) return 'fast';
    if (ziel.some(z => z.length >= 4 && abstand(e, z) <= 1)) return 'fast';
    return 'falsch';
  }
  function vergleicheZahl(eingabe, loesung) {
    const e = String(eingabe == null ? '' : eingabe).replace(/[\s'’]/g, '');
    return /^\d+$/.test(e) && Number(e) === loesung ? 'richtig' : 'falsch';
  }

  /* ---------- Einheiten (Karte x Richtung) ---------- */
  function richtungen(paket) { return Object.keys(paket.richtungen); }
  function schluessel(paket, karte, richtung) { return paket.kurz + ':' + karte.id + (richtung === 'vor' ? '' : ':' + richtung); }
  function einheiten(paket) {
    if (paket._einheiten) return paket._einheiten;
    const out = [];
    for (const r of richtungen(paket)) for (const k of paket.karten) out.push({ key: schluessel(paket, k, r), karte: k, richtung: r });
    Object.defineProperty(paket, '_einheiten', { value: out, enumerable: false });
    return out;
  }
  function einheit(paket, key) { return einheiten(paket).find(e => e.key === key); }
  function levelEinheiten(paket, level) {
    if (level.typ === 'neu') return level.karten.map(id => einheiten(paket).find(e => e.karte.id === id && e.richtung === 'vor'));
    if (level.typ === 'richtung') return einheiten(paket).filter(e => e.richtung === level.richtung);
    return [];
  }

  /* ---------- Stand ---------- */
  function neuerStand() { return { version: STAND_VERSION, themen: {} }; }
  function themaStand(stand, paket) {
    if (!stand.themen[paket.id]) stand.themen[paket.id] = { bestanden: [], karten: {}, runden: 0, meister: false, meisterGezeigt: false };
    return stand.themen[paket.id];
  }
  function kartenStand(ts, key) { return ts.karten[key]; }
  function eingefuehrt(ts, key) { return !!ts.karten[key]; }
  function aktuellesLevel(ts, paket) { for (const l of paket.levels) if (!ts.bestanden.includes(l.nr)) return l; return null; }
  function begonnen(ts) { return Object.keys(ts.karten).length > 0; }
  /* aktuelles Level schon angefangen? (fuer die blaue Saeule auf dem Start) */
  function levelBegonnen(ts, paket, level) {
    if (!level) return false;
    if (ts.versucht && ts.versucht.includes(level.nr)) return true;
    return levelEinheiten(paket, level).some(e => ts.karten[e.key]);
  }
  function faelligHeute(ts, now) { const e = tagEnde(now); return Object.values(ts.karten).filter(c => c.faellig <= e).length; }
  function alleZeitOk(ts, paket) { return einheiten(paket).every(e => ts.karten[e.key] && ts.karten[e.key].zeitOk); }

  /* ---------- Runde bauen ---------- */
  function alteWaehlen(ts, paket, ausschluss, now, max, min) {
    const ende = tagEnde(now);
    const alle = einheiten(paket).filter(e => ts.karten[e.key] && !ausschluss.has(e.key));
    const sortiert = alle.slice().sort((a, b) => { const x = ts.karten[a.key], y = ts.karten[b.key]; return (x.faellig - y.faellig) || (x.fach - y.fach) || (zufall() - 0.5); });
    const faellig = sortiert.filter(e => ts.karten[e.key].faellig <= ende).slice(0, max);
    if (faellig.length >= min) return faellig;
    const rest = alle.filter(e => !faellig.includes(e)).sort((a, b) => (ts.karten[a.key].fach - ts.karten[b.key].fach) || (ts.karten[a.key].faellig - ts.karten[b.key].faellig));
    return faellig.concat(rest.slice(0, min - faellig.length));
  }
  function verteile(neue, alte) {
    // Kaertchen und erste Auswahl leicht versetzt: K1 K2 A1 K3 A2 ... An; alte gleichmaessig dazwischen
    const folge = [];
    neue.forEach((e, i) => { folge.push({ art: 'kaertchen', key: e.key, neu: true }); if (i > 0) folge.push({ art: 'pruefen', key: neue[i - 1].key, neu: true }); });
    if (neue.length) folge.push({ art: 'pruefen', key: neue[neue.length - 1].key, neu: true });
    if (!alte.length) return folge;
    const out = []; const schritt = Math.max(1, Math.floor((folge.length + alte.length) / (alte.length + 1)));
    let a = 0;
    // erste alte Karte als Aufwaermen ganz vorne, wenn vorhanden
    out.push({ art: 'pruefen', key: alte[a++].key, neu: false });
    for (let i = 0; i < folge.length; i++) { out.push(folge[i]); if (a < alte.length && (i + 1) % schritt === 0) out.push({ art: 'pruefen', key: alte[a++].key, neu: false }); }
    while (a < alte.length) out.push({ art: 'pruefen', key: alte[a++].key, neu: false });
    return out;
  }
  function extrasAnhaengen(items, paket, ts, keys) {
    const pool = keys.filter(k => einheit(paket, k).richtung === 'vor');
    const ex = paket.extras || [];
    if (ex.includes('paare') && pool.length >= 4) items.push({ art: 'paare', keys: mische(pool).slice(0, 4), extra: true });
    if (ex.includes('reihenfolge') && pool.length >= 4) items.push({ art: 'reihenfolge', keys: mische(pool).slice(0, Math.min(5, pool.length)), extra: true });
    if (ex.includes('lueckentext') && paket.lueckentexte && paket.lueckentexte.length) items.push({ art: 'lueckentext', nr: Math.floor(zufall() * paket.lueckentexte.length), extra: true });
    if (ex.includes('gruppieren') && paket.gruppieren) items.push({ art: 'gruppieren', extra: true });
  }
  function baueRunde(stand, paket, now) {
    now = now || jetzt();
    const ts = themaStand(stand, paket);
    const level = aktuellesLevel(ts, paket);
    let typ = level ? level.typ : (ts.meister ? 'wiederholen' : 'spartaner');
    let neue = [], alte = [];
    if (level && (typ === 'neu' || typ === 'richtung')) {
      const le = levelEinheiten(paket, level);
      neue = le.filter(e => !eingefuehrt(ts, e.key));
      if (typ === 'richtung') neue = neue.slice(0, level.proRunde || 6);
      const aus = new Set(neue.map(e => e.key));
      if (!neue.length) {
        // Level nicht bestanden und alles schon eingefuehrt: Level-Karten nochmals (schwaechste zuerst)
        const nochmals = le.slice().sort((a, b) => ts.karten[a.key].fach - ts.karten[b.key].fach || ts.karten[a.key].stufe - ts.karten[b.key].stufe).slice(0, typ === 'richtung' ? (level.proRunde || 6) : le.length);
        nochmals.forEach(e => aus.add(e.key));
        alte = nochmals.concat(alteWaehlen(ts, paket, aus, now, ALTE_MAX, ALTE_MIN));
      } else alte = alteWaehlen(ts, paket, aus, now, ALTE_MAX, ALTE_MIN);
    } else if (typ === 'gemischt') {
      alte = mische(alteWaehlen(ts, paket, new Set(), now, level.proRunde || 12, level.proRunde || 12));
    } else if (typ === 'spartaner') {
      const alle = einheiten(paket).filter(e => ts.karten[e.key]);
      const offen = alle.filter(e => !ts.karten[e.key].zeitOk).sort((a, b) => (ts.karten[b.key].stufe - ts.karten[a.key].stufe) || (ts.karten[a.key].faellig - ts.karten[b.key].faellig));
      const fertig = alle.filter(e => ts.karten[e.key].zeitOk).sort((a, b) => ts.karten[a.key].faellig - ts.karten[b.key].faellig);
      alte = mische(offen.concat(fertig).slice(0, SPARTANER_RUNDE));
    } else { // wiederholen
      alte = mische(alteWaehlen(ts, paket, new Set(), now, 12, 8));
    }
    const items = verteile(neue, alte);
    const keys = [...new Set(neue.concat(alte).map(e => e.key))];
    extrasAnhaengen(items, paket, ts, keys);
    return { paket: paket.id, level: level ? level.nr : null, typ, items, idx: 0, neue: neue.map(e => e.key),
             antworten: [], nachgeholt: {}, stats: { gewusst: 0, fast: 0, nochmals: 0 }, start: now };
  }

  /* ---------- Aufgabe zu einem Eintrag ---------- */
  function stufeVon(ts, item) { const c = ts.karten[item.key]; return item.neu || !c ? 0 : c.stufe; }
  function formVon(paket, ts, item) {
    const e = einheit(paket, item.key); const c = ts.karten[item.key];
    const stufe = stufeVon(ts, item);
    const varianten = paket.richtungen[e.richtung].leiter[stufe];
    const n = c ? (c.richtig + c.falsch) : 0;
    return { form: varianten[n % varianten.length], stufe, zeit: stufe === 2 };
  }
  function gen(karte) {
    const b = zahl(karte.von, karte.bis); const r = karte.reihe;
    const tausch = zufall() < 0.5;
    return { a: tausch ? b : r, b: tausch ? r : b, loesung: r * b, text: (tausch ? b : r) + ' × ' + (tausch ? r : b) };
  }
  function zahlAblenker(r, b, l) {
    const k = [r * (b + 1), r * (b - 1), (r + 1) * b, (r - 1) * b, l + 1, l - 1, l + 10, l - 10, l + 2].filter(x => x > 0 && x !== l);
    return mische([...new Set(k)]).slice(0, 3);
  }
  function andereKarten(paket, karte, n, bevorzugt) {
    const pool = paket.karten.filter(k => k !== karte);
    const erst = (bevorzugt || []).map(id => pool.find(k => k.id === id)).filter(Boolean);
    const rest = mische(pool.filter(k => !erst.includes(k)));
    return erst.concat(rest).slice(0, n);
  }
  function fallText(gross) { return gross ? 'das grosse' : 'das kleine'; }
  function aufgabe(stand, paket, item) {
    const ts = themaStand(stand, paket);
    if (item.art !== 'kaertchen' && item.art !== 'pruefen') return extraAufgabe(paket, item);
    const e = einheit(paket, item.key); const k = e.karte; const r = paket.richtungen[e.richtung];
    if (item.art === 'kaertchen') return { art: 'kaertchen', karte: k, richtung: e.richtung, neu: !!item.neu };
    const f = formVon(paket, ts, item);
    const a = { art: 'pruefen', form: f.form, stufe: f.stufe, zeit: f.zeit, zeitSek: paket.zeitSek || 10, karte: k, richtung: e.richtung, key: item.key };
    if (paket.art === 'generator') {
      const g = gen(k); a.loesung = g.loesung; a.anzeige = g.text; a.frage = r.frage[f.form].replace('{aufgabe}', g.text);
      if (f.form === 'auswahl') a.optionen = mische([g.loesung].concat(zahlAblenker(k.reihe, g.a === k.reihe ? g.b : g.a, g.loesung))).map(String);
      a.loesungText = String(g.loesung);
      return a;
    }
    if (paket.art === 'zeichen') {
      const gross = zufall() < 0.5; a.gross = gross;
      const z = gross ? k.gross : k.klein;
      if (e.richtung === 'vor') {
        a.anzeige = z; a.frage = r.frage[f.form].replace('{z}', z); a.loesungText = k.name;
        if (f.form === 'auswahl') a.optionen = mische([k.name].concat(andereKarten(paket, k, 3, k.aehnlich.slice(0, 1)).map(x => x.name)));
      } else {
        a.anzeige = null; a.frage = r.frage[f.form].replace('{fall}', fallText(gross)).replace('{name}', k.name);
        a.loesungText = z;
        const n = f.form === 'zeichen' ? 5 : 3;
        a.optionen = mische([z].concat(andereKarten(paket, k, n, k.aehnlich).map(x => gross ? x.gross : x.klein)));
        a.optionenEl = true;
      }
      return a;
    }
    // Buchstaben (Fliegeralphabet)
    a.anzeige = k.zeichen; a.frage = r.frage[f.form].replace('{z}', k.zeichen); a.loesungText = k.name;
    if (f.form === 'auswahl') a.optionen = mische([k.name].concat(andereKarten(paket, k, 3).map(x => x.name)));
    if (f.form === 'hoeren') { a.anzeige = null; a.sprich = k.sprich || k.name; a.loesungText = k.zeichen; a.optionen = mische([k.zeichen].concat(andereKarten(paket, k, 3).map(x => x.zeichen))); }
    return a;
  }
  function paarTexte(paket, k) {
    if (paket.art === 'generator') { const g = gen(k); return [g.text, String(g.loesung), g.loesung]; }
    if (paket.art === 'zeichen') return [k.klein, k.name, k.ord];
    return [k.zeichen, k.name, k.ord];
  }
  function extraAufgabe(paket, item) {
    if (item.art === 'paare') {
      const paare = item.keys.map(key => { const k = einheit(paket, key).karte; const t = paarTexte(paket, k); return { id: k.id, links: t[0], rechts: t[1] }; });
      return { art: 'paare', frage: 'Finde die Paare.', paare, links: mische(paare.map(p => p.id)), rechts: mische(paare.map(p => p.id)), linksEl: paket.art === 'zeichen' };
    }
    if (item.art === 'reihenfolge') {
      const ks = item.keys.map(key => einheit(paket, key).karte);
      let teile;
      if (paket.art === 'generator') {
        const werte = new Set(); teile = [];
        for (const k of ks) { let g, n = 0; do { g = gen(k); n++; } while (werte.has(g.loesung) && n < 20); if (!werte.has(g.loesung)) { werte.add(g.loesung); teile.push({ id: k.id + ':' + g.loesung, text: String(g.loesung), wert: g.loesung }); } }
      } else teile = ks.map(k => ({ id: k.id, text: paket.art === 'zeichen' ? k.klein : k.name, wert: k.ord }));
      const ordnung = teile.slice().sort((a, b) => a.wert - b.wert).map(t => t.id);
      const frage = paket.art === 'generator' ? 'Tippe die Zahlen der Grösse nach an, die kleinste zuerst.' : paket.art === 'zeichen' ? 'Tippe die Buchstaben in der Reihenfolge des Alphabets an.' : 'Tippe die Codewörter in der Reihenfolge des Alphabets an.';
      return { art: 'reihenfolge', frage, teile: mische(teile), ordnung, el: paket.art === 'zeichen' };
    }
    if (item.art === 'lueckentext') {
      const l = paket.lueckentexte[item.nr];
      const teile = []; const luecken = []; const re = /\{([^}]+)\}/g; let m, last = 0;
      while ((m = re.exec(l.satz))) { teile.push({ text: l.satz.slice(last, m.index) }); teile.push({ luecke: luecken.length }); luecken.push(m[1]); last = re.lastIndex; }
      teile.push({ text: l.satz.slice(last) });
      return { art: 'lueckentext', frage: l.frage || 'Fülle die Lücken.', teile, luecken, woerter: mische(luecken.concat(l.ablenker || [])) };
    }
    if (item.art === 'gruppieren') {
      const g = paket.gruppieren; const eintraege = [];
      g.gruppen.forEach((gr, i) => gr.eintraege.forEach(t => eintraege.push({ text: t, gruppe: i })));
      return { art: 'gruppieren', frage: g.frage, gruppen: g.gruppen.map(x => x.name), eintraege: mische(eintraege) };
    }
    throw new Error('Unbekannte Aufgabe ' + item.art);
  }

  /* ---------- Antworten ---------- */
  function karteEinfuehren(ts, key, now) {
    if (!ts.karten[key]) ts.karten[key] = { stufe: 0, fach: 0, faellig: now, richtig: 0, falsch: 0, zeitOk: false, eingefuehrt: now };
    return ts.karten[key];
  }
  function zaehle(runde, ergebnis) { if (ergebnis === 'richtig') runde.stats.gewusst++; else if (ergebnis === 'fast') runde.stats.fast++; else runde.stats.nochmals++; }
  function extraErgebnis(fehler) { return fehler === 0 ? 'richtig' : fehler === 1 ? 'fast' : 'falsch'; }
  /* ergebnis: 'richtig' | 'fast' | 'falsch'. Bei Extras: Anzahl Fehler. Gibt die Aenderung zurueck. */
  function antworte(stand, paket, runde, ergebnis, now) {
    now = now || jetzt();
    const ts = themaStand(stand, paket);
    const item = runde.items[runde.idx];
    if (!item) throw new Error('Runde ist fertig');
    let info = { art: item.art };
    if (item.extra) {
      const erg = typeof ergebnis === 'number' ? extraErgebnis(ergebnis) : ergebnis;
      zaehle(runde, erg); runde.antworten.push({ art: item.art, ergebnis: erg, zaehlt: true });
      info.ergebnis = erg;
    } else if (item.art === 'kaertchen') {
      karteEinfuehren(ts, item.key, now);
      zaehle(runde, ergebnis); runde.antworten.push({ art: 'kaertchen', key: item.key, ergebnis, zaehlt: false });
      info.ergebnis = ergebnis;
    } else {
      const c = karteEinfuehren(ts, item.key, now);
      const stufeVorher = stufeVon(ts, item);
      const bekannt = c.richtig >= 1 && !item.neu;
      if (ergebnis === 'richtig') {
        if (stufeVorher === 2) c.zeitOk = true;
        else if (bekannt) c.stufe = Math.min(2, stufeVorher + 1);
        c.fach = Math.min(FAECHER.length - 1, c.fach + 1);
        c.faellig = inTagen(now, FAECHER[c.fach]);
        c.richtig++;
      } else if (ergebnis === 'fast') {
        c.fach = Math.max(1, c.fach);
        c.faellig = inTagen(now, 1);
        c.richtig++;
      } else {
        c.stufe = Math.max(0, stufeVorher - 1);
        c.fach = 0; c.faellig = now; c.falsch++;
        const n = runde.nachgeholt[item.key] || 0;
        if (n < NACHHOLEN_MAX) {
          runde.nachgeholt[item.key] = n + 1;
          let ziel = runde.idx + 1 + NACHHOLEN_ABSTAND;
          const ersteExtra = runde.items.findIndex((x, i) => i > runde.idx && x.extra);
          if (ersteExtra >= 0) ziel = Math.min(ziel, ersteExtra);
          ziel = Math.min(ziel, runde.items.length);
          runde.items.splice(ziel, 0, { art: 'pruefen', key: item.key, neu: false, nachholen: true });
        }
      }
      c.zuletzt = now;
      zaehle(runde, ergebnis); runde.antworten.push({ art: 'pruefen', key: item.key, ergebnis, stufe: stufeVorher, zaehlt: true, neu: !!item.neu });
      info = Object.assign(info, { ergebnis, stufeVorher, stufeNachher: c.stufe, zeitOk: c.zeitOk });
    }
    runde.idx++;
    return info;
  }
  function quote(runde) { const z = runde.antworten.filter(a => a.zaehlt); if (!z.length) return 1; return z.filter(a => a.ergebnis !== 'falsch').length / z.length; }
  function rundeFertig(runde) { return runde.idx >= runde.items.length; }
  function rundeEnde(stand, paket, runde, now) {
    now = now || jetzt();
    const ts = themaStand(stand, paket);
    const q = quote(runde);
    const neueOk = runde.neue.every(k => runde.antworten.some(a => a.key === k && a.art === 'pruefen' && a.ergebnis !== 'falsch'));
    const level = runde.level != null ? paket.levels.find(l => l.nr === runde.level) : null;
    let art;
    ts.runden++;
    if (level) { if (!ts.versucht) ts.versucht = []; if (!ts.versucht.includes(level.nr)) ts.versucht.push(level.nr); }
    const geschafft = q >= BESTANDEN_AB && neueOk;
    if (level && !ts.bestanden.includes(level.nr)) {
      if (!geschafft) art = 'nicht';
      else if (level.typ === 'richtung' && levelEinheiten(paket, level).some(e => !eingefuehrt(ts, e.key))) art = 'runde';
      else { ts.bestanden.push(level.nr); art = 'saeule'; }
    } else art = geschafft ? 'runde' : 'nicht';
    let meisterNeu = false;
    if (!ts.meister && !aktuellesLevel(ts, paket) && alleZeitOk(ts, paket)) { ts.meister = true; ts.meisterAm = now; meisterNeu = true; }
    if (meisterNeu && !ts.meisterGezeigt) { ts.meisterGezeigt = true; art = 'meister'; }
    const le = level ? levelEinheiten(paket, level) : [];
    return { art, quote: q, level: runde.level, typ: runde.typ, stats: Object.assign({}, runde.stats),
             eingefuehrt: le.filter(e => eingefuehrt(ts, e.key)).length, levelGroesse: le.length };
  }
  function meisterZahlen(stand, paket, pakete) {
    const tempel = (pakete || [paket]).filter(p => stand.themen[p.id] && stand.themen[p.id].meister).length;
    return { karten: paket.zaehlwert || paket.karten.length, zaehlwort: paket.zaehlwort, levels: paket.levels.length, tempel: Math.max(1, tempel) };
  }

  /* ---------- Sicherung ---------- */
  function sicherung(stand, now) { return { typ: 'agora-sicherung', format: 1, app: 'v1', exportiertAm: new Date(now || jetzt()).toISOString(), stand }; }
  function pruefeSicherung(obj) {
    if (!obj || typeof obj !== 'object') return 'Die Datei ist keine Agora-Sicherung.';
    if (obj.typ !== 'agora-sicherung') return 'Die Datei ist keine Agora-Sicherung.';
    if (typeof obj.format !== 'number' || obj.format > 1) return 'Diese Sicherung stammt aus einer neueren App-Version.';
    const s = obj.stand;
    if (!s || typeof s !== 'object' || typeof s.themen !== 'object' || s.themen === null) return 'Die Sicherung ist beschädigt.';
    if (s.version > STAND_VERSION) return 'Diese Sicherung stammt aus einer neueren App-Version.';
    for (const t of Object.values(s.themen)) {
      if (!t || !Array.isArray(t.bestanden) || typeof t.karten !== 'object') return 'Die Sicherung ist beschädigt.';
      for (const c of Object.values(t.karten)) if (!c || typeof c.stufe !== 'number' || typeof c.faellig !== 'number') return 'Die Sicherung ist beschädigt.';
    }
    return null;
  }

  const Agora = {
    FAECHER, BESTANDEN_AB, STAND_VERSION, TAG, SPARTANER_RUNDE,
    zufall, setzeSaat, mische, jetzt, setzeUhrVersatz, tagEnde, inTagen,
    normalisiere, abstand, vergleiche, vergleicheZahl,
    einheiten, einheit, levelEinheiten, schluessel,
    neuerStand, themaStand, kartenStand, aktuellesLevel, begonnen, levelBegonnen, faelligHeute, alleZeitOk,
    baueRunde, aufgabe, formVon, antworte, quote, rundeFertig, rundeEnde, extraErgebnis, meisterZahlen, gen,
    sicherung, pruefeSicherung,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Agora; else wurzel.Agora = Agora;
})(typeof window !== 'undefined' ? window : globalThis);
