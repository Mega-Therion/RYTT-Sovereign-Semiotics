# License Inventory (Pending Owner Reconciliation)

This document records the license declarations currently present across the
`RYTT-Sovereign-Semiotics` repository. It does **not** relicense any file or
resolve conflicts; it is an inventory for owner (R.W. Yett) reconciliation.

| Path / Component | Declared License | Notes |
| --- | --- | --- |
| `LICENSE` (repository root) | `Apache-2.0` | Full Apache License, Version 2.0 text. |
| `crates/rytt-core/LICENSE` | `MIT` | Copyright (c) 2026 R.W. Yett. |
| `crates/rytt-core/Cargo.toml` | `MIT` | Package metadata `license = "MIT"`. |
| `pyproject.toml` | `MIT` | Package metadata `license = {text = "MIT"}`. |
| `.hf-dataset-card/README.md` | `MIT` | YAML frontmatter `license: mit`; notes match with `crates/rytt-core/LICENSE`. |
| `index.html` | `CC BY 4.0` | Declared in JSON-LD (`https://creativecommons.org/licenses/by/4.0/`) and footer text. |
| `fonts/RYTT-Regular.ttf` | **Unlabeled** | No dedicated font license file (e.g. OFL) or embedded license notice verified in repo root. |

## Open Owner Decisions

1. **Code license reconciliation:** Clarify whether the repository root `LICENSE` (`Apache-2.0`) applies to the whole repo or should align with the `MIT` declarations in `pyproject.toml`, `crates/rytt-core/`, and `.hf-dataset-card/README.md`.
2. **Site / documentation / monograph license:** Confirm whether `CC BY 4.0` applies specifically to prose, diagrams, monographs, and web content.
3. **Font artifact (`fonts/RYTT-Regular.ttf`):** Add an explicit license declaration (e.g. SIL OFL 1.1 or CC BY 4.0 / Apache-2.0 / MIT).
