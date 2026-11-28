# Pulse – Statistik-Tracker (Mobile PWA)

Eine mobile Web-App (Progressive Web App) zum Erfassen und Auswerten persönlicher Kennzahlen – z. B. Schritte, Ausgaben, Gewicht, Stimmung oder Training. Alle Daten bleiben lokal auf dem Gerät (localStorage), die App funktioniert vollständig offline und lässt sich auf dem Homescreen installieren.

## Lokal starten

```sh
cd pulse
python3 -m http.server 8080
```

Dann im Browser (idealerweise auf dem Handy im selben Netzwerk) öffnen: `http://<deine-ip>:8080`

Hinweis: Der Service Worker braucht einen HTTP-Server – `file://` funktioniert nicht.

## Als App installieren

- **Android/Chrome:** Menü → „Zum Startbildschirm hinzufügen" oder der „Installieren"-Button oben rechts.
- **iOS/Safari:** Teilen-Button → „Zum Home-Bildschirm".

## Funktionen

- Metriken anlegen (Name, Einheit, Farbe, optionaler Zielwert)
- Werte mit Notiz erfassen
- Übersicht: Verlaufsdiagramm (SVG) mit Ø / Min / Max / Trend je Metrik, Ziel-Linie im Chart
- Verlauf: alle Einträge gruppiert nach Tag, einzeln löschbar
- Export & Import der Daten als JSON
- Offline-fähig dank Service Worker, Dark Theme, mobile Bottom-Navigation

## Technik

Vanilla HTML/CSS/JavaScript – kein Build-Schritt, keine Abhängigkeiten. Dateien: `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, `icons/`.
