# Agora

Lern-App (PWA) für das iPhone: Griechisches Alphabet, Fliegeralphabet, Einmaleins, Funk (Sprechfunk-Grundlagen nach ICAO), Kyrillisch (russisches Alphabet, Umschrift nach Duden).

- Öffnen in Safari, dann «Teilen» → «Zum Home-Bildschirm». Läuft danach auch ohne Internet.
- Der Lernstand liegt nur auf dem Gerät (localStorage «agora.stand»). Sicherung über «Menü» → Exportieren / Importieren.
- Jedes Thema ist ein Datenpaket in `data/` (`index.json` listet sie). Die App selbst kennt kein Thema.
- Version v1f, Cache «agora-v1f». Quellen und Lizenzen: `LIZENZEN.md`, Funk-Fundstellen in der App unter «Menü» → «Quellen».
- `sprechtest.html`: separate Testseite für Spracherkennung (nicht in der App verlinkt, nur im Safari-Tab nutzbar).
