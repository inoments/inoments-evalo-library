# Template Library

A library of assessment templates. People share templates here, and the site that serves this library lists them.

## Share a Template

1. Build your template in the builder and add a category, a license and tags under Details.
2. Choose File, then Share in the library. The builder checks the template and copies it.
3. Open the form it links to, paste the template into the Template box and submit.

A check runs within a minute and answers in your issue. When it passes, a maintainer reviews the template and it shows in the library.

## How This Repository Works

| Path | What it is |
| --- | --- |
| `<category>/<github-name>/<id>.json` | One template, in one file. The folder is the category and the middle folder is its owner. |
| `index.json` | The list the library page reads. It is rebuilt after every merge, do not edit it. |
| `policy.json` | What a shared template must have, such as a license from a list. |
| `categories.json` | The categories on offer, with a name per language. Optional. |
| `.github/ISSUE_TEMPLATE/` | The forms for sharing and reporting a template. |
| `.github/workflows/` | The checks, the intake of submissions and the index update. |
| `.github/scripts/` | The small Node scripts the workflows run. |

Only the owner of a folder can change the templates in it. Updating a template means submitting it again with the same id.

## Rules

- A template must pass the Evalo checks in every language it has.
- It must name a license from `policy.json`.
- It must not contain links, result delivery addresses or outside locale files.
- Do not copy a brand or an organization without their permission.

## Report a Problem

Use the Report link on a template card. The maintainers look at every report.

## Set Up Your Own

This folder comes from the Evalo repository (`docs/library/starter`). The setup guide there explains the repository variable `EVALO_SITE_URL`, the labels and how to connect your site.
