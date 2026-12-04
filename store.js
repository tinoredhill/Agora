/* Agora – Speicher: localStorage, Schluessel «agora.stand», Version im Stand. Schluessel nie umbenennen. */
(function () {
  'use strict';
  const KEY = 'agora.stand';
  function laden() {
    try {
      const roh = localStorage.getItem(KEY);
      if (!roh) return Agora.neuerStand();
      const s = JSON.parse(roh);
      if (!s || typeof s !== 'object' || !s.themen) return Agora.neuerStand();
      if (!s.version) s.version = 1;
      return Agora.migriere(s);   // v1/v1a -> v1b: nur ergaenzen (tag), Schluessel bleiben
    } catch (e) { return Agora.neuerStand(); }
  }
  function speichern(stand) {
    try { localStorage.setItem(KEY, JSON.stringify(stand)); return true; } catch (e) { return false; }
  }
  function dauerhaft() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  }
  window.AgoraSpeicher = { KEY, laden, speichern, dauerhaft };
})();
