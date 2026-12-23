---
title: "Travo: a simple web UI for travel routers"
summary: "Hotel Wi-Fi, login pages, VPN and ad blocking on OpenWrt routers, all from your phone."
kind: Open source
drawing: travo
screenshot: images/pages/projects/travo.png
date: 2026-03-29T12:00:00+01:00
page_link: https://github.com/raydak-labs/travo
---

LuCI, the web interface of OpenWrt, can do everything, but it's built for network admins. Getting online in a hotel takes several pages, and one wrong setting can lock you out of your own router. Travo runs next to LuCI and makes the things you actually need on the road easy.

## What Travo does

- **Gets you online fast:** scan, join, and open the hotel's login page in one click.
- **Keeps you from locking yourself out:** changes to Wi-Fi, VPN and firewall wait for your confirmation. If you lose the connection, Travo rolls them back.
- **Stays private on any network:** WireGuard or Tailscale with a kill switch, plus ad blocking for every device.
- **Is still OpenWrt:** LuCI keeps working, and all settings live where OpenWrt expects them.

## Developed with agents

Travo is where we show in public how we work with AI agents. Every ticket has acceptance criteria that can be checked, an agent implements it in its own branch, tests and linters run before every commit, and a second agent reviews the result with fresh eyes. The whole workflow is in the [repository](https://github.com/raydak-labs/travo/blob/main/docs/agents/workflow.md).

## Getting started

You need an aarch64 router with OpenWrt 25.12 or newer. The guide and the source code are on [GitHub](https://github.com/raydak-labs/travo).
