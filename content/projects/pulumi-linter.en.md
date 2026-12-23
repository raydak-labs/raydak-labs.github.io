---
title: "Pulumi linter: catch mistakes before they reach your cloud"
summary: "Rules for ESLint and Oxlint that find misused Pulumi values in TypeScript and fix them for you."
kind: Open source
drawing: pulumi
date: 2025-09-18T12:00:00+02:00
page_link: https://github.com/raydak-labs/eslint-plugin-pulumi
---

Pulumi describes cloud infrastructure in real code. Many values are only known after a deployment, such as the ID of a new network. Put one of those straight into a string and TypeScript compiles it without a word. Your resource then contains an error message instead of the value.

## What the linter does

- **Finds these spots** right in your editor and in the CI pipeline.
- **Fixes them for you** by switching to `pulumi.interpolate`, as long as the file imports `pulumi` as a namespace.
- **Fits your tools:** the same rules for ESLint and for Oxlint.

## Getting started

```sh
npm install -D @raydak/eslint-plugin-pulumi eslint typescript-eslint
```

The setup is described on [GitHub](https://github.com/raydak-labs/eslint-plugin-pulumi). The project is derived from Pulumi's own plugin, which is barely maintained, and is not affiliated with Pulumi.
