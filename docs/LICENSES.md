# License inventory — RYTT Sovereign Semiotics

Inventory only. This file records the license labels currently present in the repository.
It changes no license label. Reconciling these labels is reserved for R.W. Yett (Ryan).

Recorded 2026-12-27 by Geo for RYTT PR-A (Block BLK-4219, audit BLK-4212).

| Location | Label as written | Notes |
|---|---|---|
| `LICENSE` | Apache License 2.0 | Repository license file. GitHub reports the repository license as Apache-2.0. |
| `pyproject.toml` (`license = {text = "MIT"}`) | MIT | Python package metadata. |
| `crates/rytt-core/Cargo.toml` (`license = "MIT"`) and `crates/rytt-core/LICENSE` | MIT | Rust portable core. |
| `web/wasm/package.json` (`"license": "MIT"`) | MIT | Generated WASM package metadata. |
| `index.html` footer ("CC BY 4.0") and JSON-LD (`"license": "https://creativecommons.org/licenses/by/4.0/"`) | CC BY 4.0 | Site-facing label. |

## Third-party web fonts added in PR-A

Self-hosted under `fonts/web/` so the home page, `styles.css`, and the playground make no Google Fonts requests.

| File | Family | License | License text |
|---|---|---|---|
| `fonts/web/InstrumentSerif-Regular.woff2`, `fonts/web/InstrumentSerif-Italic.woff2` | Instrument Serif | SIL Open Font License 1.1 | `fonts/web/OFL-InstrumentSerif.txt` |
| `fonts/web/Geist-Variable.woff2` | Geist (variable weight 100–900) | SIL Open Font License 1.1 | `fonts/web/OFL-Geist.txt` |
| `fonts/web/GeistMono-Variable.woff2` | Geist Mono (variable weight 100–900) | SIL Open Font License 1.1 | `fonts/web/OFL-Geist.txt` |

Sources: Instrument Serif from the google/fonts repository (`ofl/instrumentserif`), converted from TTF to WOFF2 without modification of glyph data. Geist and Geist Mono from the vercel/geist-font v1.10.0 release webfonts.

`fonts/RYTT-Regular.ttf` is the project's own glyph font. Its name table carries no license record, and no web page references it. Not changed here.

## Not changed

No license file, license field, footer label, or JSON-LD license value was edited by PR-A.
