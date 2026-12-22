# Changelog

## 0.1.0 — 2026-12-22

First listing of the plugin in the Claude plugin marketplace. No change to the format.

- The tools of the skill are the npm package `openworld-converter` (was a private folder of scripts): `ruler`, `build` and `draw`, as the commands `openworld-converter` and `owf`. The skill runs them with `npx --yes --ignore-scripts openworld-converter@0.1.0`, at that exact version, which a test keeps equal to `package.json` and to the plugin's version. The package pins its direct dependencies to exact versions in `package.json`; what they depend on follows their own ranges. No install script runs. The skill no longer installs anything into its own folder.
- Release by tag: `.github/workflows/release.yml` runs the tests, publishes with npm trusted publishing and provenance, and creates the GitHub release with the notes of this file.
- The skill's folder has its own `README.md` (what it needs, how to install and use it, and exactly what it runs, sends and downloads) and `LICENSE`.
- An icon for the listing: `.claude-plugin/icon.svg` and `icon.png` (512 × 512).
