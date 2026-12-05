# Memoria – Your second brain

Deutschsprachige persönliche Gedächtnishilfe für Menschen mit ADHS: Gespräche aufnehmen, datierte Erinnerungen nach Personen und Themen sammeln, To-dos planen und per KI wiederfinden.

## Direkt nutzen & installieren

**Live-App (GitHub Pages):** https://lobbsterkingdom-boop.github.io/memoria/

- **iPhone / iPad (Safari):** Link öffnen → **Teilen** → **Zum Home-Bildschirm** → **Hinzufügen**
- **Android (Chrome):** Link öffnen → Menü (**⋮**) → **App installieren** (oder direkt über die Schaltfläche *App installieren*)

## Einrichtung (Mistral API-Key)

Memoria läuft vollständig im Browser bzw. auf deinem Gerät – ohne eigenen Server.

1. App öffnen und oben rechts **Profil** öffnen.
2. Unter **KI-Zugang** deinen eigenen **Mistral API-Key** einfügen und auf **Schlüssel prüfen und speichern** tippen.
3. Hinweis: Für die Mistral-API (Transkription, Chat, Sprachausgabe) muss im Mistral Admin-Panel unter **Billing** Guthaben bzw. Pay-as-you-go aktiviert sein.

## Datenschutz & lokale Daten

- Alle Erinnerungen, To-dos, Chat-Verläufe und Profilangaben bleiben **lokal auf deinem Gerät**.
- Es gibt kein Konto, keinen App-Server und keine Cloud-Synchronisierung.
- KI-Anfragen gehen bei Nutzung direkt über HTTPS an `api.mistral.ai`.
- Regelmäßige Sicherungen sind jederzeit über **Profil → Daten sichern** (JSON-Export & Wiederherstellung) möglich.

## Lokal entwickeln

```bash
npm install --legacy-peer-deps
npm run web
```

Statischen Web-Build erzeugen:

```bash
BASE_PATH=/memoria/ npm run build:web
```

Tests ausführen:

```bash
npm test
```
