---
title: "Travo: eine einfache Oberfläche für Reiserouter"
summary: "Hotel-WLAN, Login-Seiten, VPN und Werbeblocker auf OpenWrt‑Routern, bedienbar vom Handy aus."
kind: Open Source
drawing: travo
screenshot: images/pages/projects/travo.png
date: 2026-03-29T12:00:00+01:00
page_link: https://github.com/raydak-labs/travo
---

Mit LuCI, der Oberfläche von OpenWrt, geht alles, aber sie ist für Netzwerkadministratoren gemacht. Wer im Hotel nur schnell online gehen will, klickt sich durch mehrere Seiten, und eine falsche Einstellung sperrt einen aus dem eigenen Router aus. Travo läuft daneben und macht die Dinge einfach, die man unterwegs wirklich braucht.

## Was Travo macht

- **Schnell online:** Netze suchen, verbinden und die Login-Seite des Hotels mit einem Klick öffnen.
- **Niemand sperrt sich aus:** Änderungen an WLAN, VPN und Firewall warten auf eine Bestätigung. Bricht die Verbindung ab, macht Travo sie rückgängig.
- **Privat in jedem Netz:** WireGuard oder Tailscale mit Kill Switch, dazu ein Werbeblocker für alle Geräte.
- **Weiterhin OpenWrt:** LuCI bleibt erreichbar, und alle Einstellungen liegen dort, wo OpenWrt sie erwartet.

## Entwickelt mit Agenten

An Travo zeigen wir offen, wie wir mit KI-Agenten arbeiten. Jedes Ticket hat prüfbare Abnahmekriterien, ein Agent setzt es in einem eigenen Branch um, Tests und Linter laufen vor jedem Commit, und ein zweiter Agent prüft das Ergebnis mit frischem Blick. Der ganze Ablauf steht im [Repository](https://github.com/raydak-labs/travo/blob/main/docs/agents/workflow.md).

## Loslegen

Ihr braucht einen Router mit aarch64-Prozessor und OpenWrt 25.12 oder neuer. Die Anleitung und den Quellcode findet Ihr auf [GitHub](https://github.com/raydak-labs/travo).
