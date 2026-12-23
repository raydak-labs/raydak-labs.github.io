---
title: "Configarr: hands-off configuration for Sonarr and Radarr"
summary: "Configarr keeps quality profiles and custom formats in Sonarr and Radarr in sync with the TRaSH Guides, across several instances if you like."
kind: Open source
drawing: configarr
date: 2024-08-01T09:00:00+01:00
page_link: https://github.com/raydak-labs/configarr
---

If you run Sonarr and Radarr, you probably maintain quality profiles and custom formats by hand. The [TRaSH Guides](https://trash-guides.info) offer solid recommendations, but they keep changing. Configarr does the syncing for you.

## What Configarr does

- **Pulls in the TRaSH Guides:** custom formats and settings go straight into your instances.
- **Adds your own formats:** whatever you define yourself is synced the same way.
- **Combines sources:** mix the TRaSH Guides, local files and the config file.
- **Runs on a schedule:** with Docker, Docker Compose or as a Kubernetes CronJob.

## Getting started

You need a `config.yml` with your settings and a `secrets.yml` with your API keys. You'll find examples and the full guide in the [GitHub repository](https://github.com/raydak-labs/configarr) and at [configarr.de](https://configarr.de).

## A community project

Configarr is open source, developed by individuals and the community. It is not an officially supported product of raydak GmbH, so please take questions and bugs to the GitHub repository. Contributions are welcome.
