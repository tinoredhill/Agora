/* Agora – Lernlogik ohne DOM (auch in Node testbar). Massstab: vorarbeit/MASSSTAB.md */
(function (wurzel) {
  'use strict';
  const TAG = 86400000;
  const FAECHER = [0, 1, 2, 4, 7, 14, 30];      // Abstand in Tagen je Fach
  const BESTANDEN_AB = 0.85;                       // Quote fuer eine Saeule
  const ALTE_MAX = 6, ALTE_MIN = 2;                // alte Karten je Level-Runde
  const NACHHOLEN_ABSTAND = 3, NACHHOLEN_MAX = 2;   // Bremse: wieder nach 3 Aufgaben, hoechstens 2-mal
  const SPARTANER_RUNDE = 12;
  const STAND_VERSION = 2;
  const TAGESZIEL = 20;                            // beantwortete Aufgaben je Tag (alle Themen)
  const PUNKTE_SCHWELLEN = [2000, 4000];           // ms: unter 2 s = 3, unter 4 s = 2, sonst 1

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
    if (paket.art === 'generator' || paket.art === 'funk') return 'falsch';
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
  function neuerStand() { return { version: STAND_VERSION, themen: {}, tag: { verlauf: {} } }; }
  /* v1/v1a -> v1b (v1c, v1d ohne Formatwechsel): nur ergaenzen, nie bestehende Schluessel umdeuten oder umbenennen */
  function migriere(s) {
    if (!s || typeof s !== 'object' || !s.themen || typeof s.themen !== 'object') return neuerStand();
    if (!s.version || s.version < 2) s.version = STAND_VERSION;
    if (!s.tag || typeof s.tag !== 'object') s.tag = { verlauf: {} };
    if (!s.tag.verlauf || typeof s.tag.verlauf !== 'object') s.tag.verlauf = {};
    return s;
  }
  /* ---------- Tagesziel und Serie ---------- */
  function datumKey(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function zaehleTag(stand, now) {
    migriere(stand); const v = stand.tag.verlauf, k = datumKey(now);
    v[k] = (v[k] || 0) + 1;
    const ks = Object.keys(v).sort(); while (ks.length > 400) delete v[ks.shift()];
  }
  function tagesInfo(stand, now) {
    now = now || jetzt();
    const v = (stand.tag && stand.tag.verlauf) || {}, ziel = TAGESZIEL;
    const heute = v[datumKey(now)] || 0;
    let serie = 0, d = new Date(tagStart(now)); d.setHours(12);
    if (heute < ziel) d.setDate(d.getDate() - 1);
    while ((v[datumKey(d.getTime())] || 0) >= ziel) { serie++; d.setDate(d.getDate() - 1); }
    return { heute, ziel, erreicht: heute >= ziel, serie };
  }
  function themaStand(stand, paket) {
    if (!stand.themen[paket.id]) stand.themen[paket.id] = { bestanden: [], karten: {}, runden: 0, meister: false, meisterGezeigt: false };
    const ts = stand.themen[paket.id];
    // v1d: Ein Paket bekommt eine neue Spartaner-Stufe (Fliegeralphabet). Wer schon Meister war, hat sie damit bestanden.
    // Nur ergänzen (bestanden += Stufe), nichts umdeuten; ohne Meister bleibt die Stufe offen (Spartaner-Fortschritt steckt in karten[].zeitOk).
    if (ts.meister && Array.isArray(ts.bestanden)) for (const l of paket.levels) if (l.typ === 'spartaner' && !ts.bestanden.includes(l.nr) && paket.levels.every(x => x.typ === 'spartaner' || ts.bestanden.includes(x.nr))) ts.bestanden.push(l.nr);
    return ts;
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
  function verteile(neue, alte, paket) {
    const folge = [];
    if (paket && paket.ohneKaertchen) {
      // ohne Kaertchen (Einmaleins, Funk): jede neue Karte proNeu-mal, reihum
      const n = paket.proNeu || 2;
      for (let r = 0; r < n; r++) neue.forEach(e => folge.push({ art: 'pruefen', key: e.key, neu: true }));
    } else {
      // Kaertchen und erste Auswahl leicht versetzt: K1 K2 A1 K3 A2 ... An; alte gleichmaessig dazwischen
      neue.forEach((e, i) => { folge.push({ art: 'kaertchen', key: e.key, neu: true }); if (i > 0) folge.push({ art: 'pruefen', key: neue[i - 1].key, neu: true }); });
      if (neue.length) folge.push({ art: 'pruefen', key: neue[neue.length - 1].key, neu: true });
    }
    if (!alte.length) return folge;
    const out = []; const schritt = Math.max(1, Math.floor((folge.length + alte.length) / (alte.length + 1)));
    let a = 0;
    // erste alte Karte als Aufwaermen ganz vorne, wenn vorhanden
    out.push({ art: 'pruefen', key: alte[a++].key, neu: false });
    for (let i = 0; i < folge.length; i++) { out.push(folge[i]); if (a < alte.length && (i + 1) % schritt === 0) out.push({ art: 'pruefen', key: alte[a++].key, neu: false }); }
    while (a < alte.length) out.push({ art: 'pruefen', key: alte[a++].key, neu: false });
    return out;
  }
  /* ---------- v1f: Extras Memory und Wort (Massstab 17.3–17.5); «Reihenfolge» und alte «Paare» entfernt ---------- */
  function memoryGruppe(paket, k) { return paket.art === 'funk' ? k.typ : (k.gruppe || ''); }
  function memoryTauglich(paket, k) { return paket.art !== 'funk' || k.typ === 'ziffer' || k.typ === 'wert'; }
  function memoryItem(paket, ts, level, keys, neueKeys) {
    const vorKey = k => schluessel(paket, k, 'vor');
    const bekannt = k => eingefuehrt(ts, vorKey(k)) || neueKeys.has(vorKey(k));
    let karten = [];
    const dazu = k => { if (k && memoryTauglich(paket, k) && !karten.includes(k)) karten.push(k); };
    if (level && level.typ === 'neu') {
      level.karten.map(id => paket.karten.find(k => k.id === id)).filter(k => k && bekannt(k)).forEach(dazu);
      if (karten.length < 3 && (paket.art === 'zeichen' || paket.art === 'buchstaben')) {
        // kleines Level (Kyrillisch Ъ Ь): mit zuletzt gelernten Karten aus tieferen Levels auf 4 ergänzen
        const g0 = karten.length ? memoryGruppe(paket, karten[0]) : '';
        for (const l of paket.levels.filter(x => x.typ === 'neu' && x.nr < level.nr).reverse())
          for (const id of mische(l.karten)) { const k = paket.karten.find(x => x.id === id); if (karten.length < 4 && k && bekannt(k) && memoryGruppe(paket, k) === g0) dazu(k); }
      }
    } else keys.forEach(key => dazu(einheit(paket, key).karte));
    if (paket.art === 'generator') return karten.length ? { art: 'memory', keys: karten.map(vorKey), extra: true } : null;
    // nie mischen (Buchstaben/Wörter; Ziffern/Werte): grösste Gruppe
    const gruppen = {}; karten.forEach(k => { (gruppen[memoryGruppe(paket, k)] = gruppen[memoryGruppe(paket, k)] || []).push(k); });
    const g = Object.values(gruppen).sort((a, b) => b.length - a.length)[0] || [];
    if (g.length < 3) return null;
    const max = paket.art === 'funk' && g[0].typ === 'wert' ? 4 : 6;
    return { art: 'memory', keys: mische(g).slice(0, max).map(vorKey), extra: true };
  }
  /* Bauwörter: eigene Liste (Griechisch, Flieger) oder aus den geprüften Karten (Kyrillisch: Beispielwörter + Wortkarten) */
  function bauWoerter(paket) {
    if (paket._bau) return paket._bau;
    let w = paket.bauWoerter ? paket.bauWoerter.slice() : [];
    if (!paket.bauWoerter && paket.art === 'zeichen') {
      for (const k of paket.karten) {
        if (k.gruppe === 'wort') w.push({ wort: k.klein, umschrift: k.name, de: k.wortDe });
        else if (k.wort) w.push({ wort: k.wort, umschrift: k.wortUmschrift, de: k.wortDe });
      }
    }
    const ges = new Set(); w = w.filter(x => !ges.has(x.wort) && ges.add(x.wort));
    Object.defineProperty(paket, '_bau', { value: w, enumerable: false });
    return w;
  }
  function bauGross(paket) { const w = bauWoerter(paket)[0]; return !!w && w.wort === w.wort.toUpperCase(); }
  /* Zeichen einer Karte, wie es in Bauwörtern vorkommt */
  function bauZeichen(paket, k) { return paket.art === 'buchstaben' ? k.zeichen : bauGross(paket) ? k.gross : k.klein; }
  function buchstabenKarten(paket) { return paket.karten.filter(k => !k.gruppe && (paket.art === 'buchstaben' || paket.art === 'zeichen')); }
  /* gelernte Buchstaben: Levels bis und mit dem aktuellen, Karte eingeführt (oder in dieser Runde neu) */
  function gelernteZeichen(paket, ts, level, neueKeys) {
    const bis = level ? level.nr : Infinity, out = [];
    for (const l of paket.levels) {
      if (l.typ !== 'neu' || l.nr > bis) continue;
      for (const id of l.karten) {
        const k = paket.karten.find(x => x.id === id); if (!k || k.gruppe) continue;
        const key = schluessel(paket, k, 'vor');
        if (eingefuehrt(ts, key) || neueKeys.has(key)) out.push(bauZeichen(paket, k));
      }
    }
    return out;
  }
  function zeichenFolge(paket, wort) { return paket.art === 'buchstaben' ? wort.split('') : Array.from(wort); }
  function wortItem(paket, ts, level, neueKeys) {
    const lern = gelernteZeichen(paket, ts, level, neueKeys); if (!lern.length) return null;
    const set = new Set(lern);
    const passend = bauWoerter(paket).filter(w => zeichenFolge(paket, w.wort).every(z => set.has(z)));
    if (!passend.length) return null;
    let bevorzugt = [];
    if (level && level.typ === 'neu') {
      const lk = level.karten.map(id => paket.karten.find(k => k.id === id)).filter(Boolean);
      const lz = new Set(lk.filter(k => !k.gruppe).map(k => bauZeichen(paket, k))), lw = new Set(lk.filter(k => k.gruppe === 'wort').map(k => k.klein));
      bevorzugt = passend.filter(w => lw.has(w.wort) || zeichenFolge(paket, w.wort).some(z => lz.has(z)));
    }
    const w = eines(bevorzugt.length ? bevorzugt : passend);
    return { art: 'wort', wort: w.wort, lern, extra: true };
  }
  function extrasAnhaengen(items, paket, ts, keys, level, neueKeys) {
    const ex = paket.extras || [];
    if (ex.includes('memory')) { const m = memoryItem(paket, ts, level, keys, neueKeys); if (m) items.push(m); }
    if (ex.includes('wort')) { const w = wortItem(paket, ts, level, neueKeys); if (w) items.push(w); }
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
    const items = verteile(neue, alte, paket);
    const keys = [...new Set(neue.concat(alte).map(e => e.key))];
    extrasAnhaengen(items, paket, ts, keys, level, new Set(neue.map(e => e.key)));
    return { paket: paket.id, level: level ? level.nr : null, typ, items, idx: 0, neue: neue.map(e => e.key),
             antworten: [], nachgeholt: {}, stats: { gewusst: 0, fast: 0, nochmals: 0, kennengelernt: 0 }, start: now, punkte: 0, serie: 0, besteSerie: 0 };
  }

  /* ---------- Aufgabe zu einem Eintrag ---------- */
  function stufeVon(ts, item) { const c = ts.karten[item.key]; return item.neu || !c ? 0 : c.stufe; }
  function formVon(paket, ts, item) {
    const e = einheit(paket, item.key); const c = ts.karten[item.key];
    const stufe = stufeVon(ts, item);
    const varianten = (e.karte.leiter || paket.richtungen[e.richtung].leiter)[stufe];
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
  /* v1f: Hör-Aufgabe nur, wo es Ton gibt. Gerätestimme fehlt (App meldet setzeStimme(id, false)) → Auswahl, ohne Wertung als Fehler */
  const STIMME = {};
  function setzeStimme(id, ok) { STIMME[id] = ok; }
  function hoerbar(paket, k) {
    if (paket.art === 'buchstaben') return STIMME[paket.id] !== false;
    if (paket.art !== 'zeichen' || k.gruppe) return false;
    if (k.audio) return true;
    return !!paket.hoerStimme && STIMME[paket.id] !== false;
  }
  /* Level, in dem eine Karte eingeführt wird; ohne Eintrag (sollte nicht vorkommen) = 0 */
  function karteLevelNr(paket, id) {
    for (const l of paket.levels) if (l.typ === 'neu' && (l.karten || []).includes(id)) return l.nr;
    return 0;
  }
  /* Bis zu welcher Level-Nummer gilt etwas als gelernt? Spartaner, Gegenrichtung, Meister: alles. */
  function lernStandNr(ts, paket) {
    const level = aktuellesLevel(ts, paket);
    if (!level || level.typ !== 'neu') return Infinity;
    return level.nr;
  }
  function gelernteKarten(paket, ts) {
    const bis = lernStandNr(ts, paket);
    if (!isFinite(bis)) return paket.karten.slice();
    return paket.karten.filter(k => karteLevelNr(paket, k.id) <= bis);
  }
  /* Ablenker nur aus gelernten Karten (aktuelles Level und darunter). Bevorzugte (klang/ähnlich) nur, wenn schon gelernt.
     Gibt es weniger als n, werden weniger geliefert (die Aufgabe zeigt dann weniger Antworten, mindestens die vorhandenen). */
  function andereKarten(paket, karte, n, bevorzugt, ts) {
    const satz = ts ? gelernteKarten(paket, ts) : paket.karten;
    const pool = satz.filter(k => k !== karte && (k.gruppe || '') === (karte.gruppe || '')   // Ablenker nur aus derselben Gruppe (Buchstaben / Wörter)
      && (k.ablenker !== false || (bevorzugt || []).includes(k.id)));                          // Ъ/Ь sind kein Laut → nur als gezielter Ablenker
    const erst = (bevorzugt || []).map(id => pool.find(k => k.id === id)).filter(Boolean);
    const rest = mische(pool.filter(k => !erst.includes(k)));
    return erst.concat(rest).slice(0, Math.min(n, pool.length));
  }
  function fallText(gross) { return gross ? 'das grosse' : 'das kleine'; }
  function aufgabe(stand, paket, item) {
    const ts = themaStand(stand, paket);
    if (item.art !== 'kaertchen' && item.art !== 'pruefen') return extraAufgabe(paket, item);
    const e = einheit(paket, item.key); const k = e.karte; const r = paket.richtungen[e.richtung];
    if (item.art === 'kaertchen') return { art: 'kaertchen', karte: k, richtung: e.richtung, neu: !!item.neu };
    let f = formVon(paket, ts, item);
    if (f.form === 'hoeren' && paket.art !== 'funk' && (item.ohneTon || !hoerbar(paket, k))) f = Object.assign({}, f, { form: 'auswahl', ohneTon: true });
    const a = { art: 'pruefen', form: f.form, stufe: f.stufe, zeit: f.zeit, zeitSek: k.zeitSek || paket.zeitSek || 10, karte: k, richtung: e.richtung, key: item.key };
    if (paket.art === 'generator') {
      const g = item.fest && item.fest.text ? item.fest : gen(k); a.fest = { a: g.a, b: g.b, loesung: g.loesung, text: g.text }; a.loesung = g.loesung; a.anzeige = g.text; a.frage = r.frage[f.form].replace('{aufgabe}', g.text);
      if (f.form === 'auswahl') a.optionen = mische([g.loesung].concat(zahlAblenker(k.reihe, g.a === k.reihe ? g.b : g.a, g.loesung))).map(String);
      a.loesungText = String(g.loesung);
      return a;
    }
    if (paket.art === 'funk') return funkAufgabe(paket, k, f, a, item);
    if (paket.art === 'zeichen') {
      const gross = zufall() < 0.5; a.gross = gross;
      const z = gross ? k.gross : k.klein;
      if (e.richtung === 'vor') {
        const fr = k.gruppe === 'wort' && r.frageWort ? r.frageWort : r.frage;
        a.anzeige = z; a.frage = fr[f.form].replace('{z}', z); a.loesungText = k.name;
        if (f.form === 'hoeren') {
          a.anzeige = null; a.loesungText = z; a.optionenEl = true; a.hoerLangs = paket.hoerStimme || paket.stimme;
          a.optionen = mische([z].concat(andereKarten(paket, k, 3, (k.klang || k.aehnlich).slice(0, 2), ts).map(x => gross ? x.gross : x.klein)));
          if (k.audio) { a.audio = k.audio; a.sprichErsatz = k.klein; } else a.sprich = k.sprich || k.name;
        }
        if (f.form === 'auswahl') a.optionen = mische([k.name].concat(andereKarten(paket, k, 3, k.aehnlich.slice(0, 1), ts).map(x => x.name)));
      } else {
        a.anzeige = null; a.frage = r.frage[f.form].replace('{fall}', fallText(gross)).replace('{name}', k.name);
        a.loesungText = z;
        const n = f.form === 'zeichen' ? 5 : 3;
        a.optionen = mische([z].concat(andereKarten(paket, k, n, k.aehnlich, ts).map(x => gross ? x.gross : x.klein)));
        a.optionenEl = true;
      }
      return a;
    }
    // Buchstaben (Fliegeralphabet)
    a.anzeige = k.zeichen; a.frage = r.frage[f.form].replace('{z}', k.zeichen); a.loesungText = k.name;
    if (f.form === 'auswahl') a.optionen = mische([k.name].concat(k.ablenker && k.ablenker.length >= 3 ? mische(k.ablenker).slice(0, 3) : andereKarten(paket, k, 3, null, ts).map(x => x.name)));
    if (f.form === 'hoeren') { a.anzeige = null; a.sprich = k.sprich || k.name; a.loesungText = k.zeichen; a.hoerLangs = paket.stimme; a.optionen = mische([k.zeichen].concat(andereKarten(paket, k, 3, null, ts).map(x => x.zeichen))); }
    return a;
  }

  /* ---------- Funk (Fundstellen: vorarbeit/MASSSTAB.md 12, Menue «Quellen») ---------- */
  const ICAO = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike',
    'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];  // Annex 10 Vol II Fig. 5-1
  const ZW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];                                    // 5.2.1.4.1 Beispiele
  const AUSSPRACHE = ['ZE-RO', 'WUN', 'TOO', 'TREE', 'FOW-er', 'FIFE', 'SIX', 'SEV-en', 'AIT', 'NIN-er'];                         // 5.2.1.4.3.1
  const WERT_NAME = { fl: 'Flugfläche', alt: 'Höhe (ft)', qnh: 'QNH', hdg: 'Kurs', rwy: 'Piste', frq: 'Frequenz', sqk: 'Squawk' };
  const WERT_FRAGE = { fl: 'Welche Flugfläche?', alt: 'Welche Höhe in Fuss?', qnh: 'Welches QNH?', hdg: 'Welcher Kurs?', rwy: 'Welche Piste?', frq: 'Welche Frequenz?', sqk: 'Welcher Squawk?' };
  function ziffern(str) { return String(str).split('').map(c => c === '.' ? 'decimal' : ZW[+c]).join(' '); }
  /* Stimme: tree / fife / niner (Annaeherung an TREE, FIFE, NIN-er); Anzeige bleibt three / five / nine */
  function sprechText(t) { return String(t).replace(/\bthree\b/g, 'tree').replace(/\bfive\b/g, 'fife').replace(/\bnine\b/g, 'niner'); }
  function frqText(v) { // v als String 'xxx.yyy'; 5.2.1.7.3.4.3: sechs Stellen, ausser 5. und 6. Stelle null -> vier
    const [g, d] = v.split('.'); return ziffern(d.slice(1) === '00' ? g + '.' + d[0] : g + '.' + d);
  }
  function pad(n, l) { return String(n).padStart(l, '0'); }
  /* Funkform eines Werts (ohne Rufzeichen) */
  function funkForm(art, v) {
    if (art === 'fl') return 'flight level ' + ziffern(v);                                                        // v1d (Tino): Doc 9432 2.4.2, FL 200 = two zero zero (Annex 5.2.1.4.1.2 weicht ab)
    if (art === 'alt') { const t = Math.floor(v / 1000), h = (v % 1000) / 100; return [t ? ziffern(t) + ' thousand' : '', h ? ZW[h] + ' hundred' : ''].filter(Boolean).join(' ') + ' feet'; } // 5.2.1.4.1.5
    if (art === 'qnh') return 'QNH ' + ziffern(v);                                                                // v1d (Tino): Doc 9432 2.4.2, QNH 1000 = one zero zero zero (Annex 5.2.1.4.1.3 weicht ab)
    if (art === 'hdg') return 'heading ' + ziffern(pad(v, 3));                                                      // 5.2.1.4.1.1
    if (art === 'rwy') return 'runway ' + ziffern(pad(v, 2));                                                       // 5.2.1.4.1.1
    if (art === 'frq') return frqText(v);                                                                           // 5.2.1.4.1.7, 5.2.1.7.3.4.3
    if (art === 'sqk') return 'squawk ' + ziffern(pad(v, 4));                                                     // v1d: Doc 9432 2.4.2 «squawk two four zero zero» (Annex 5.2.1.4.1.4 weicht bei vollen Tausendern ab)
    throw new Error('Wertart ' + art);
  }
  function wertAnzeige(art, v) { return { fl: 'FL ' + v, alt: v + ' ft', qnh: 'QNH ' + v, hdg: 'Kurs ' + pad(v, 3), rwy: 'Piste ' + pad(v, 2), frq: String(v), sqk: 'Squawk ' + pad(v, 4) }[art]; }
  function wertLoesung(art, v) { return art === 'frq' ? String(v) : art === 'hdg' ? pad(v, 3) : art === 'rwy' ? pad(v, 2) : art === 'sqk' ? pad(v, 4) : String(v); }
  /* Alltags-Englisch (nicht ICAO) als plausibler Ablenker */
  const EINER = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const ZEHNER = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function zahlwort(n) {
    if (n < 20) return EINER[n];
    if (n < 100) return ZEHNER[Math.floor(n / 10)] + (n % 10 ? '-' + EINER[n % 10] : '');
    if (n < 1000) return EINER[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + zahlwort(n % 100) : '');
    return zahlwort(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + zahlwort(n % 1000) : '');
  }
  /* v1d: Alltagsformen für Ablenker bei FL/QNH ohne hundred/thousand: «two eighty», «two oh oh», «ten thirteen», «ten oh oh» */
  function umgangFl(v) { if (v < 100) return zahlwort(v); const h = Math.floor(v / 100), r = v % 100; return EINER[h] + ' ' + (r === 0 ? 'oh oh' : r < 10 ? 'oh ' + EINER[r] : zahlwort(r)); }
  function umgangQnh(v) { const s = String(v); if (s.length !== 4) return zahlwort(Math.floor(v / 100)) + ' ' + (v % 100 < 10 ? 'oh ' + EINER[v % 100] : zahlwort(v % 100)); const a = zahlwort(+s.slice(0, 2)), r = +s.slice(2); return a + ' ' + (r === 0 ? 'oh oh' : r < 10 ? 'oh ' + EINER[r] : zahlwort(r)); }
  function paarweise(n) { const s = String(n); if (s.length !== 4) return zahlwort(n); const v = zahlwort(+s.slice(0, 2)); return s.slice(2) === '00' ? v + ' hundred' : v + ' ' + (s[2] === '0' ? 'oh ' + EINER[+s[3]] : zahlwort(+s.slice(2))); }
  function alltag(art, v) {
    if (art === 'fl') return 'flight level ' + umgangFl(v);   // v1d: falsche Alltagsform ohne hundred/thousand
    if (art === 'alt') return (v % 1000 && v > 1000 ? zahlwort(Math.floor(v / 100)) + ' hundred' : zahlwort(v)) + ' feet';
    if (art === 'qnh') return 'QNH ' + umgangQnh(v);
    if (art === 'hdg') return 'heading ' + zahlwort(v);
    if (art === 'rwy') return 'runway ' + zahlwort(v);
    if (art === 'frq') { const [g, d] = v.split('.'); return d.slice(1) === '00' ? ziffern(g + '.' + d) : zahlwort(+g) + ' decimal ' + ziffern(d); }
    if (art === 'sqk') return 'squawk ' + paarweise(pad(v, 4));
  }
  function frqAus(khz) { return (Math.floor(khz / 1000)) + '.' + pad(khz % 1000, 3); }
  function frqKhz(v) { const [g, d] = v.split('.'); return +g * 1000 + +d; }
  function wertGen(art) {
    if (art === 'fl') return zufall() < 0.2 ? eines([100, 200, 300]) : zahl(4, 39) * 10;
    if (art === 'alt') return zufall() < 0.6 ? zahl(3, 24) * 500 : zahl(15, 125) * 100;
    if (art === 'qnh') return zufall() < 0.1 ? 1000 : zahl(985, 1035);
    if (art === 'hdg') return zahl(1, 36) * 10;
    if (art === 'rwy') return zahl(1, 36);
    if (art === 'frq') { const block = zahl(118000 / 25, 136975 / 25) * 25; return frqAus(block + (zufall() < 0.5 ? 0 : eines([5, 10, 15]))); } // gueltige Kanalnamen 25 / 8,33 kHz
    if (art === 'sqk') { let v; do { v = zufall() < 0.12 ? zahl(1, 7) * 1000 : +[0, 0, 0, 0].map(() => zahl(0, 7)).join(''); } while ([7500, 7600, 7700].includes(v) || v === 0); return v; }
  }
  function wertNachbarn(art, v) {
    let k;
    if (art === 'fl') k = v % 100 === 0 ? [v - 100, v + 100, v + 10, v - 10] : [v + 10, v - 10, v + 20, v - 20, v + 100];
    else if (art === 'alt') k = [v + 500, v - 500, v + 1000, v - 100, v + 100];
    else if (art === 'qnh') k = [v + 1, v - 1, v + 2, v - 2, v + 10];
    else if (art === 'hdg') k = [v + 10, v - 10, v + 20, v - 20, (v + 180) % 360 || 360].map(x => x > 360 ? x - 360 : x <= 0 ? x + 360 : x);
    else if (art === 'rwy') k = [v + 1, v - 1, (v + 18 - 1) % 36 + 1, v + 2].map(x => x > 36 ? x - 36 : x <= 0 ? x + 36 : x);
    else if (art === 'frq') { const f = frqKhz(v); k = [f + 25, f - 25, f + 100, f - 100, f + 1000].filter(x => x >= 118000 && x <= 136990).map(frqAus); }
    else if (art === 'sqk') { const s = pad(v, 4); k = [0, 1, 2, 3].map(i => { const d = (+s[i] + 1 + zahl(0, 5)) % 8; return +(s.slice(0, i) + d + s.slice(i + 1)); }).filter(x => ![7500, 7600, 7700, 0].includes(x)); }
    if (art === 'fl') k = k.filter(x => x >= 10 && x <= 450);
    if (art === 'alt') k = k.filter(x => x >= 500);
    return [...new Set(k.filter(x => x !== v))];
  }
  function kennzeichenGen() { return [0, 1, 2].map(() => String.fromCharCode(65 + zahl(0, 25))).join(''); }
  function buchstabiere(z) { return z.split('').map(c => ICAO[c.charCodeAt(0) - 65]).join(' '); }
  function rufzeichen(z) { return 'Hotel Bravo ' + buchstabiere(z); }
  function kennzeichenVarianten(z) {
    const out = new Set();
    let n = 0;
    while (out.size < 3 && n++ < 60) {
      const i = zahl(0, 2); const s = z.split('');
      if (zufall() < 0.3 && s[1] !== s[2]) { [s[1], s[2]] = [s[2], s[1]]; }
      else { let c; do { c = String.fromCharCode(65 + zahl(0, 25)); } while (c === s[i]); s[i] = c; }
      const v = s.join(''); if (v !== z) out.add(v);
    }
    return [...out];
  }
  function mk(m, art, v) { return m === art ? '···' : v; }
  /* Funksprueche (Doc 9432 3.3.3.1, 2.8.3.6, 2.8.3.7, 6.2.1, 4.7; SERA AMC1 SERA.14001 App. 1) */
  const VORLAGEN = {
    steigen: { werte: ['fl', 'sqk'], text: w => `climb to ${funkForm('fl', w.fl)}, ${funkForm('sqk', w.sqk)}`, kurz: (w, m) => `climb to FL ${mk(m, 'fl', w.fl)}, squawk ${mk(m, 'sqk', pad(w.sqk, 4))}` },
    sinken: { werte: ['alt', 'qnh'], text: w => `descend to ${funkForm('alt', w.alt)}, ${funkForm('qnh', w.qnh)}`, kurz: (w, m) => `descend to ${mk(m, 'alt', w.alt)} feet, QNH ${mk(m, 'qnh', w.qnh)}` },
    kurs: { werte: ['hdg', 'frq'], text: w => `turn ${w.seite} ${funkForm('hdg', w.hdg)}, contact Tower ${funkForm('frq', w.frq)}`, kurz: (w, m) => `turn ${w.seite} heading ${mk(m, 'hdg', pad(w.hdg, 3))}, contact Tower ${mk(m, 'frq', w.frq)}` },
    landen: { werte: ['rwy'], text: w => `${funkForm('rwy', w.rwy)}, cleared to land`, kurz: (w, m) => `runway ${mk(m, 'rwy', pad(w.rwy, 2))}, cleared to land` },
  };
  function vergleicheFunk(eingabe, a) {
    const e = String(eingabe == null ? '' : eingabe).trim().replace(/[\s'’]/g, '');
    if (a.vergleich === 'kennzeichen') { const n = normalisiere(e); return n === a.kennzeichen.toLowerCase() || n === 'hb' + a.kennzeichen.toLowerCase() ? 'richtig' : 'falsch'; }
    if (a.wertArt === 'frq') { const x = e.replace(',', '.'); if (!/^\d{3}(\.\d{1,3})?$/.test(x)) return 'falsch'; return Math.round(parseFloat(x) * 1000) === frqKhz(a.loesungText) ? 'richtig' : 'falsch'; }
    if (!/^\d+$/.test(e)) return 'falsch';
    if (a.wertArt === 'sqk') return e.length <= 4 && pad(e, 4) === a.loesungText ? 'richtig' : 'falsch';
    if (a.wertArt === 'ziffer') return e === a.loesungText ? 'richtig' : 'falsch';
    return Number(e) === Number(a.loesungText) ? 'richtig' : 'falsch';
  }
  function funkGen(k) {
    if (k.typ === 'ziffer') return { wert: k.wert };
    if (k.typ === 'hb-lesen' || k.typ === 'hb-hoeren') { const z = kennzeichenGen(); return { kennzeichen: z, varianten: kennzeichenVarianten(z) }; }
    if (k.typ === 'wert') { const v = wertGen(k.wert); return { wert: v, nachbarn: mische(wertNachbarn(k.wert, v)).slice(0, 3) }; }
    if (k.typ === 'spruch') {
      const vl = VORLAGEN[k.vorlage], w = { seite: zufall() < 0.5 ? 'left' : 'right' };
      vl.werte.forEach(x => { w[x] = wertGen(x); });
      return { kennzeichen: kennzeichenGen(), werte: w, frage: eines(vl.werte) };
    }
    throw new Error('Funk-Typ ' + k.typ);
  }
  function funkAufgabe(paket, k, f, a, item) {
    const g = item.fest && item.fest.funk ? item.fest : Object.assign({ funk: true }, funkGen(k));
    a.fest = g; a.anzeige = null; a.rate = k.rate ? (f.stufe >= 1 ? k.rate[1] : k.rate[0]) : 0.9; a.klang = !!k.klang;
    const frageText = (r) => (paket.richtungen.vor.frage[r] || '');
    if (k.typ === 'ziffer') {
      a.wertArt = 'ziffer'; a.loesungText = String(k.wert);
      if (f.form === 'auswahl') { a.anzeige = String(k.wert); a.frage = frageText('auswahl'); a.loesungText = AUSSPRACHE[k.wert]; a.optionen = mische([AUSSPRACHE[k.wert]].concat(mische(AUSSPRACHE.filter((_, i) => i !== k.wert)).slice(0, 3))); return a; }
      a.sprich = sprechText(ZW[k.wert]);
      if (f.form === 'hoeren') { a.frage = frageText('hoeren'); a.optionen = mische([String(k.wert)].concat(mische([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => x !== k.wert)).slice(0, 3).map(String))); return a; }
      a.frage = frageText('zahlHoeren'); a.tastenfeld = { dezimal: false }; a.vergleich = 'funkzahl'; return a;
    }
    if (k.typ === 'hb-lesen') {
      a.anzeige = 'HB-' + g.kennzeichen; a.frage = frageText('lesen'); a.loesungText = rufzeichen(g.kennzeichen); a.lang = true;
      a.optionen = mische([a.loesungText].concat(g.varianten.map(rufzeichen))); return a;
    }
    if (k.typ === 'hb-hoeren') {
      a.sprich = rufzeichen(g.kennzeichen); a.kennzeichen = g.kennzeichen;
      if (f.form === 'hoerenWahl') { a.frage = frageText('hoerenWahl'); a.loesungText = 'HB-' + g.kennzeichen; a.optionen = mische([a.loesungText].concat(g.varianten.map(z => 'HB-' + z))); return a; }
      a.frage = frageText('textHoeren'); a.loesungText = 'HB-' + g.kennzeichen; a.vergleich = 'kennzeichen'; a.textfeld = true; return a;
    }
    if (k.typ === 'wert') {
      const art = k.wert, v = g.wert; a.wertArt = art;
      if (f.form === 'lesen') {
        a.anzeige = wertAnzeige(art, v); a.frage = frageText('lesen'); a.loesungText = funkForm(art, v); a.lang = true;
        const al = alltag(art, v); const kand = [];
        if (al && al !== a.loesungText) kand.push(al);
        g.nachbarn.forEach(n => kand.push(funkForm(art, n)));
        a.optionen = mische([a.loesungText].concat([...new Set(kand)].filter(x => x !== a.loesungText).slice(0, 3))); return a;
      }
      a.sprich = sprechText(funkForm(art, v));
      if (f.form === 'hoerenWahl') { a.frage = frageText('hoerenWahl'); a.loesungText = wertAnzeige(art, v); a.optionen = mische([a.loesungText].concat(g.nachbarn.map(n => wertAnzeige(art, n)))); return a; }
      a.frage = WERT_FRAGE[art]; a.loesungText = wertLoesung(art, v); a.tastenfeld = { dezimal: art === 'frq' }; a.vergleich = 'funkzahl'; a.einheit = art === 'alt' ? 'ft' : ''; return a;
    }
    // Funkspruch
    const vl = VORLAGEN[k.vorlage], w = g.werte, art = g.frage;
    a.kennzeichen = g.kennzeichen; a.wertArt = art;
    a.spruch = 'HB-' + g.kennzeichen + ', ' + vl.kurz(w);
    a.sprich = sprechText(rufzeichen(g.kennzeichen) + ', ' + vl.text(w));
    a.mitlesen = f.stufe === 0; a.spruchMaske = 'HB-' + g.kennzeichen + ', ' + vl.kurz(w, art);
    a.frage = WERT_FRAGE[art]; a.loesungText = wertLoesung(art, w[art]); a.tastenfeld = { dezimal: art === 'frq' }; a.vergleich = 'funkzahl';
    return a;
  }
  const FUNK = { ICAO, ZW, AUSSPRACHE, WERT_NAME, funkForm, wertAnzeige, wertLoesung, alltag, wertGen, wertNachbarn, sprechText, rufzeichen, buchstabiere, kennzeichenVarianten, vergleicheFunk, frqText, zahlwort, VORLAGEN };

  /* Umschrift für die Wort-Prüfung (gleiche Umschrift, andere Schreibung → «fast») */
  const KY_UM = { а: 'a', б: 'b', в: 'w', г: 'g', д: 'd', ж: 'sch', з: 's', и: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'ch', ц: 'z', ч: 'tsch', ш: 'sch', щ: 'schtsch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'ju', я: 'ja' };
  const KY_VOK = 'аеёиоуыэюя';
  function umschriftKy(w) {   // Duden-Umschrift (de.wikipedia «Kyrillisches Alphabet», Russisch)
    w = String(w).toLowerCase(); let o = '';
    for (let i = 0; i < w.length; i++) {
      const c = w[i], v = i ? w[i - 1] : '', n = w[i + 1] || '';
      const frei = !v || KY_VOK.includes(v) || v === 'ъ' || v === 'ь';
      if (c === 'е') o += frei ? 'je' : 'e';
      else if (c === 'ё') o += v && 'жчшщ'.includes(v) ? 'o' : 'jo';
      else if (c === 'й') o += n && KY_VOK.includes(n) ? 'j' : 'i';
      else if (c === 'с' && v && n && KY_VOK.includes(v) && KY_VOK.includes(n)) o += 'ss';
      else if (c === 'к' && n === 'с') { o += 'x'; i++; }
      else o += KY_UM[c] != null ? KY_UM[c] : c;
    }
    return o;
  }
  const GR_UM = { Α: 'a', Β: 'v', Γ: 'g', Δ: 'd', Ε: 'e', Ζ: 'z', Η: 'i', Θ: 'th', Ι: 'i', Κ: 'k', Λ: 'l', Μ: 'm', Ν: 'n', Ξ: 'x', Ο: 'o', Π: 'p', Ρ: 'r', Σ: 's', Τ: 't', Υ: 'y', Φ: 'f', Χ: 'ch', Ψ: 'ps', Ω: 'o' };
  function umschriftGr(w) { return Array.from(String(w).toUpperCase()).map(c => GR_UM[c] != null ? GR_UM[c] : c).join(''); }   // ELOT 743 Typ 1, Versalien ohne Digraph-Sonderfälle
  function umschrift(paket, w) { return paket.id === 'kyrillisch' ? umschriftKy(w) : paket.id === 'griechisch' ? umschriftGr(w) : String(w); }
  function wortErgebnis(paket, aufg, gebaut) {
    const g = gebaut.join(''), z = aufg.ziel.join('');
    if (g === z) return 'richtig';
    if (gebaut.length && paket.art === 'zeichen' && umschrift(paket, g) === umschrift(paket, z)) return 'fast';
    return 'falsch';
  }
  function memoryErgebnis(fehler) { return fehler === 0 ? 'richtig' : fehler <= 2 ? 'fast' : 'falsch'; }
  function extraAufgabe(paket, item) {
    if (item.art === 'memory') {
      const ks = item.keys.map(key => einheit(paket, key).karte), paare = [];
      if (paket.art === 'generator') {
        const werte = new Set(), texte = new Set();
        for (let i = 0, n = 0; paare.length < 6 && n < 400; i++, n++) { const g = gen(ks[i % ks.length]); if (werte.has(g.loesung) || texte.has(g.text)) continue; werte.add(g.loesung); texte.add(g.text); paare.push({ a: g.text, b: String(g.loesung) }); }
      } else for (const k of ks) {
        if (paket.art === 'funk') {
          if (k.typ === 'ziffer') paare.push({ a: String(k.wert), b: AUSSPRACHE[k.wert] });
          else { const v = wertGen(k.wert); paare.push({ a: wertAnzeige(k.wert, v), b: funkForm(k.wert, v) }); }
        } else if (paket.art === 'zeichen') paare.push({ a: k.klein, b: k.name, wort: k.gruppe === 'wort' });
        else paare.push({ a: k.zeichen, b: k.name });
      }
      paare.forEach((p, i) => { p.id = 'p' + i; });
      const kacheln = mische(paare.flatMap(p => [{ id: p.id, seite: 'a', text: p.a }, { id: p.id, seite: 'b', text: p.b }]));
      const lang = paket.art === 'funk' && ks[0] && ks[0].typ === 'wert';
      return { art: 'memory', frage: 'Finde die Paare.', paare, kacheln, aEl: paket.art === 'zeichen', spalten: lang ? 2 : 3, lang };
    }
    if (item.art === 'wort') {
      const w = bauWoerter(paket).find(x => x.wort === item.wort);
      const ziel = zeichenFolge(paket, w.wort);
      const doppel = (paket.doppel || []).filter(g => g.some(z => ziel.includes(z))).flat();
      const karteVon = z => buchstabenKarten(paket).find(k => bauZeichen(paket, k) === z);
      // Ablenker: gelernte Zeichen, nicht im Wort, kein Umschrift-Doppel; zuerst ähnlich aussehende
      const kand = [...new Set(item.lern)].filter(z => !ziel.includes(z) && !doppel.includes(z));
      const aehnlich = [...new Set(ziel.flatMap(z => { const k = karteVon(z); return ((k && k.aehnlich) || []).map(id => paket.karten.find(x => x.id === id)).filter(Boolean).map(x => bauZeichen(paket, x)); }))].filter(z => kand.includes(z));
      const nAbl = Math.min(ziel.length <= 3 ? 3 : 2, kand.length);
      const a1 = mische(aehnlich).slice(0, 1);
      const abl = a1.concat(mische(kand.filter(z => !a1.includes(z)))).slice(0, nAbl);
      const text = z => paket.art === 'buchstaben' ? karteVon(z).name : z;
      const kacheln = mische(ziel.concat(abl).map(z => ({ z, text: text(z) }))).map((t, i) => Object.assign(t, { id: 't' + i }));
      return { art: 'wort', frage: paket.art === 'buchstaben' ? 'Buchstabiere das Wort.' : 'Setze das Wort zusammen.', wort: w.wort, umschrift: w.umschrift || null, de: w.de || null,
               ziel, kacheln, el: paket.art === 'zeichen', codewoerter: paket.art === 'buchstaben' };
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
  function antworte(stand, paket, runde, ergebnis, now, detail) {
    detail = detail || {};
    now = now || jetzt();
    const ts = themaStand(stand, paket);
    const item = runde.items[runde.idx];
    if (!item) throw new Error('Runde ist fertig');
    let info = { art: item.art };
    if (item.extra) {
      const erg = typeof ergebnis === 'number' ? extraErgebnis(ergebnis) : ergebnis;
      zaehle(runde, erg); runde.antworten.push({ art: item.art, ergebnis: erg, zaehlt: true }); zaehleTag(stand, now);
      info.ergebnis = erg;
    } else if (item.art === 'kaertchen') {
      karteEinfuehren(ts, item.key, now);
      // v1c: Einführungskarten zählen weder in die Quote noch in die drei Zähler (sonst passen Zahlen und Prozent nicht zusammen)
      if (!runde.antworten.some(a => a.art === 'kaertchen' && a.key === item.key)) runde.stats.kennengelernt = (runde.stats.kennengelernt || 0) + 1;
      runde.antworten.push({ art: 'kaertchen', key: item.key, ergebnis, zaehlt: false });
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
          const nach = { art: 'pruefen', key: item.key, neu: false, nachholen: true };
          if (detail.fest) nach.fest = detail.fest;   // dieselbe Rechnung / derselbe Funkspruch nochmals
          runde.items.splice(ziel, 0, nach);
        }
      }
      c.zuletzt = now;
      zaehle(runde, ergebnis); runde.antworten.push({ art: 'pruefen', key: item.key, ergebnis, stufe: stufeVorher, zaehlt: true, neu: !!item.neu });
      zaehleTag(stand, now);
      info = Object.assign(info, { ergebnis, stufeVorher, stufeNachher: c.stufe, zeitOk: c.zeitOk });
      if (paket.punkte) Object.assign(info, punkteVergeben(runde, paket, ergebnis, detail.ms));
    }
    runde.idx++;
    return info;
  }
  /* Punkte auf Zeit: 3 / 2 / 1, falsch 0; Serienbonus +1 ab der 3. richtigen in Folge */
  function punkteFuer(ms, schwellen) { const s = schwellen || PUNKTE_SCHWELLEN; if (typeof ms !== 'number' || !isFinite(ms)) return 1; return ms < s[0] ? 3 : ms < s[1] ? 2 : 1; }
  function punkteVergeben(runde, paket, ergebnis, ms) {
    if (runde.punkte == null) { runde.punkte = 0; runde.serie = 0; runde.besteSerie = 0; }
    let p = 0, bonus = 0;
    if (ergebnis === 'falsch') runde.serie = 0;
    else {
      p = ergebnis === 'richtig' ? punkteFuer(ms, Array.isArray(paket.punkte) ? paket.punkte : null) : 1;
      runde.serie++; runde.besteSerie = Math.max(runde.besteSerie, runde.serie);
      if (runde.serie >= 3) bonus = 1;
    }
    runde.punkte += p + bonus;
    return { punkte: p, bonus, summe: runde.punkte, serie: runde.serie };
  }
  function rekordSchluessel(runde) { return runde.level != null ? 'L' + runde.level : runde.typ; }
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
    const out = { art, quote: q, level: runde.level, typ: runde.typ, stats: Object.assign({}, runde.stats),
             eingefuehrt: le.filter(e => eingefuehrt(ts, e.key)).length, levelGroesse: le.length,
             naechstesLevel: !!aktuellesLevel(ts, paket) && art === 'saeule' };
    if (paket.punkte) {
      if (!ts.rekorde) ts.rekorde = {};
      const rk = rekordSchluessel(runde), vorher = ts.rekorde[rk] || 0, p = runde.punkte || 0;
      out.punkte = p; out.rekordVorher = vorher; out.rekordNeu = p > vorher; out.rekord = Math.max(p, vorher); out.besteSerie = runde.besteSerie || 0;
      if (p > vorher) ts.rekorde[rk] = p;
    }
    return out;
  }
  function meisterZahlen(stand, paket, pakete) {
    const tempel = (pakete || [paket]).filter(p => stand.themen[p.id] && stand.themen[p.id].meister).length;
    return { karten: paket.zaehlwert || paket.karten.length, zaehlwort: paket.zaehlwort, levels: paket.levels.length, tempel: Math.max(1, tempel) };
  }

  /* ---------- Sicherung ---------- */
  function sicherung(stand, now) { return { typ: 'agora-sicherung', format: 1, app: 'v1f', exportiertAm: new Date(now || jetzt()).toISOString(), stand }; }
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
    FAECHER, BESTANDEN_AB, STAND_VERSION, TAG, SPARTANER_RUNDE, TAGESZIEL, PUNKTE_SCHWELLEN,
    migriere, datumKey, zaehleTag, tagesInfo, punkteFuer, funk: FUNK, vergleicheFunk,
    zufall, setzeSaat, mische, jetzt, setzeUhrVersatz, tagEnde, inTagen,
    normalisiere, abstand, vergleiche, vergleicheZahl,
    einheiten, einheit, levelEinheiten, schluessel,
    neuerStand, themaStand, kartenStand, aktuellesLevel, begonnen, levelBegonnen, faelligHeute, alleZeitOk,
    baueRunde, aufgabe, formVon, antworte, quote, rundeFertig, rundeEnde, extraErgebnis, meisterZahlen, gen,
    setzeStimme, hoerbar, bauWoerter, gelernteZeichen, gelernteKarten, karteLevelNr, andereKarten, umschriftKy, umschriftGr, wortErgebnis, memoryErgebnis,
    sicherung, pruefeSicherung,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Agora; else wurzel.Agora = Agora;
})(typeof window !== 'undefined' ? window : globalThis);
