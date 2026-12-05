# Quellen und Lizenzen

## Schriften (SIL Open Font License 1.1)
Teilmengen (Latein, Griechisch, Zeichen) als WOFF2 in `fonts/`, Lizenztexte daneben:
- ab v1e zusätzlich `fonts/noto-serif-kyrillisch.woff2`: Noto Serif, nur Kyrillisch (U+0400–045F, U+0301), erstellt aus Google Fonts «NotoSerif-VariableFont_wdth,wght.ttf» (Version 2.015), Breite 100 fixiert, Gewichtsachse erhalten – gleiche Lizenz `fonts/OFL-NotoSerif.txt`
- Cinzel – Copyright 2020 The Cinzel Project Authors – `fonts/OFL-Cinzel.txt`
- Inter – Copyright 2020 The Inter Project Authors – `fonts/OFL-Inter.txt`
- Noto Sans – Copyright 2022 The Noto Project Authors – `fonts/OFL-NotoSans.txt`
- Noto Serif – Copyright 2022 The Noto Project Authors – `fonts/OFL-NotoSerif.txt`

## Spartanerhelm
«Hoplite helmet» (Hoplite_helmet.svg) von Flanker, Wikimedia Commons, gemeinfrei (Public Domain); umgefärbt in Altgold. Angaben: `assets/helmet-SOURCE.txt`.

## Übrige Grafik
Mäander, Marmor, Kranz, Tempel und App-Symbol: eigene Gestaltung für Agora (Muster v3, Symbol Variante A).

## Funk (v1b)

Inhalte selbst formuliert nach den Regeln (keine Texte übernommen); Werte, Kennzeichen und Frequenzen werden zufällig erzeugt.

- ICAO Annex 10, Volume II, 7. Ausgabe 2016: 5.2.1.3 / Figure 5-1, 5.2.1.4.1.1–5.2.1.4.1.7 (Abweichung: Annex spricht volle FL-, QNH- und Squawk-Werte mit hundred/thousand; Agora folgt dort Doc 9432), 5.2.1.4.3.1, 5.2.1.7.3.4.3, 5.2.1.7.2.2.
- ICAO Doc 9432, Manual of Radiotelephony, 4. Ausgabe 2007 – Grundlage für Zahlen (ab v1d): 2.4.2 Ziffer für Ziffer (FL 200 «two zero zero», QNH 1000 «one zero zero zero», Squawk «two four zero zero»), 2.4.3 Höhen in Fuss mit hundred/thousand; weiter 2.4.1, 2.4.4, 2.8.3.6, 2.8.3.7, 3.3.3.1, 4.7, 6.2.1.
- SERA (Durchführungsverordnung (EU) Nr. 923/2012): SERA.14035, SERA.14050; AMC1 SERA.14001 Appendix 1.
- AIP Switzerland GEN 3.4 (21 MAR 2024); SR 748.216.1 (Kennzeichen HB).

## Kyrillisch (v1e)

### Tonaufnahmen (CC BY-SA 3.0)
33 Aufnahmen der russischen Buchstabennamen, Wikimedia Commons, Reihe «Ru-01-буква-А.ogg» bis «Ru-33-буква-Я.ogg»,
Urheber: Cherus (eigenes Werk, hochgeladen 13.03.2013), Lizenz: Creative Commons Namensnennung – Weitergabe unter gleichen
Bedingungen 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). Beschreibungsseiten:
https://commons.wikimedia.org/wiki/File:Ru-01-%D0%B1%D1%83%D0%BA%D0%B2%D0%B0-%D0%90.ogg (und entsprechend 02–33).

Bearbeitung für Agora: Stille am Anfang und Ende gekürzt, Lautheit angeglichen, umgewandelt in AAC/M4A mono 22,05 kHz,
40 kbit/s (`assets/ton/ky/01.m4a` … `33.m4a`, Nummer = Stelle im Alphabet). Die bearbeiteten Dateien stehen ebenfalls unter
CC BY-SA 3.0. Inhalt laut Beschreibung: Namen der Buchstaben (nicht der isolierte Laut).

### Sprachausgabe
Beispielwörter und Wortkarten («Wort anhören») spricht die russische Stimme des Geräts (ru-RU). Gibt es keine, zeigt
Agora «Keine russische Stimme auf diesem Gerät» statt falsch vorzulesen.

### Inhalte
- Umschrift nach Duden (deutsche Transkription), wiedergegeben in Wikipedia (de) «Kyrillisches Alphabet», Abschnitt Russisch
  (inkl. Fussnoten zu е/ё, ж, й, ь, ъ, кс, с zwischen Vokalen).
- Wörter und Bedeutungen: Wiktionary (en, russische Einträge; de, wo vorhanden). Übersetzungen in Schweizer Schreibweise.
- Laut-Hinweise selbst formuliert nach den IPA-Angaben ebd.

## v1f – Übungen Hören, Memory, Wort zusammensetzen

### Griechisch hören
Es gibt auf Wikimedia Commons keine vollständige, sauber lizenzierte Reihe der griechischen Buchstabennamen (gesucht:
Lingua Libre «ell», Dateien «El-*.ogg», Volltext). Darum spricht die **deutsche Stimme des Geräts** (de-CH, de-DE, de) die in
Agora gelernten deutschen Namen (Alpha, Beta … My als «Mü», Ny als «Nü»). Eine griechische Stimme (el-GR) würde die
neugriechischen Namen sprechen (vita, ita, ipsilon), die hier nicht gelernt werden. Gibt es keine deutsche Stimme oder schlägt
das Abspielen fehl, erscheint dieselbe Karte als Auswahl, ohne Fehlerwertung. Keine Tondateien, keine fremden Aufnahmen.

### Kyrillisch hören
Dieselben 33 Commons-Aufnahmen wie oben (Cherus, CC BY-SA 3.0). Sie sprechen den Buchstabennamen; die Aufgabe heisst darum
«Welcher Buchstabe wurde genannt?».

### Wörter für «Wort zusammensetzen»
- Kyrillisch: die schon geprüften Beispielwörter und Wortkarten (Wiktionary, Umschrift nach Duden), keine neuen Wörter.
- Griechisch: 18 Alltagswörter, jedes einzeln geprüft im englischen Wiktionary (en.wiktionary.org, Eintrag des Worts in
  Kleinschreibung mit Akzent, z. B. «γάλα»; Quelle je Wort in `data/griechisch.json`, Feld `quelle`). Gezeigt in Versalien
  ohne Akzent, wie im Griechischen üblich (Wikipedia en «Greek diacritics»: «In uppercase (all-caps), accents and breathings
  are eliminated»). Umschrift nach ELOT 743 / ISO 843 (Wikipedia en «Romanization of Greek»).
- Fliegeralphabet: 26 deutsche Alltagswörter aus A–Z, Codewörter nach ICAO Annex 10 (wie bisher).

### Funk-Memory
Ziffer ↔ Aussprache nach ICAO Annex 10, Band II, 5.2.1.4.3.1; Wert ↔ Phraseologie nach ICAO Doc 9432 (Regeln wie in v1d).
