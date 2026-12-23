---
title: "Pulumi-Linter: Fehler finden, bevor sie in der Cloud landen"
summary: "Regeln für ESLint und Oxlint, die falsch eingesetzte Pulumi-Werte in TypeScript finden und selbst korrigieren."
kind: Open Source
drawing: pulumi
date: 2025-09-18T12:00:00+02:00
page_link: https://github.com/raydak-labs/eslint-plugin-pulumi
---

Pulumi beschreibt Cloud-Infrastruktur in echtem Code. Viele Werte stehen dabei erst nach dem Ausrollen fest, zum Beispiel die ID eines neuen Netzes. Setzt man so einen Wert direkt in einen Text ein, übersetzt TypeScript das ohne Murren. In der Ressource steht danach aber eine Fehlermeldung statt des Werts.

## Was der Linter macht

- **Er findet solche Stellen** schon im Editor und in der CI-Pipeline.
- **Er korrigiert sie selbst** und stellt auf `pulumi.interpolate` um, sofern die Datei `pulumi` als Namespace importiert.
- **Er passt zu Eurem Werkzeug:** dieselben Regeln gibt es für ESLint und für Oxlint.

## Loslegen

```sh
npm install -D @raydak/eslint-plugin-pulumi eslint typescript-eslint
```

Die Einrichtung ist auf [GitHub](https://github.com/raydak-labs/eslint-plugin-pulumi) beschrieben. Das Projekt baut auf dem Plugin von Pulumi auf, das kaum noch gepflegt wird, und steht in keiner Verbindung zu Pulumi.
