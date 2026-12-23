---
title: "Configarr: Sonarr und Radarr automatisch konfigurieren"
summary: "Configarr hält Qualitätsprofile und Custom Formats in Sonarr und Radarr mit den TRaSH Guides synchron, auf Wunsch über mehrere Instanzen hinweg."
kind: Open Source
drawing: configarr
date: 2024-08-01T09:00:00+01:00
page_link: https://github.com/raydak-labs/configarr
---

Wer Sonarr und Radarr betreibt, pflegt Qualitätsprofile und Custom Formats meist von Hand. Die [TRaSH Guides](https://trash-guides.info) geben dafür gute Empfehlungen, ändern sich aber laufend. Configarr übernimmt den Abgleich.

## Was Configarr macht

- **TRaSH Guides übernehmen:** Custom Formats und Einstellungen landen direkt in Euren Instanzen.
- **Eigene Formate ergänzen:** Was Ihr selbst definiert, wird genauso synchronisiert.
- **Quellen kombinieren:** TRaSH Guides, lokale Dateien und die Konfigurationsdatei lassen sich mischen.
- **Regelmäßig laufen:** mit Docker, Docker Compose oder als CronJob in Kubernetes.

## Loslegen

Ihr braucht eine `config.yml` mit den Einstellungen und eine `secrets.yml` mit den API-Schlüsseln. Beispiele und die ausführliche Anleitung findet Ihr im [GitHub-Repository](https://github.com/raydak-labs/configarr) und unter [configarr.de](https://configarr.de).

## Ein Projekt der Community

Configarr ist Open Source und wird von Einzelnen und der Community entwickelt. Es ist kein offiziell unterstütztes Produkt der raydak GmbH. Fragen und Fehler gehören deshalb ins GitHub-Repository, und Beiträge sind willkommen.
