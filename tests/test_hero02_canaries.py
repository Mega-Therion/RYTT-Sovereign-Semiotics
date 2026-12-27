"""Fail-closed canary tests for RYTT HERO02 (Perfect Square Showcase Hero on index.html).

Each canary verifies both the live hero files and a mutated copy so the check
cannot silently pass if an invariant is violated.
"""
from __future__ import annotations

import json
import re
import subprocess
from html.parser import HTMLParser
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
INDEX_HTML = ROOT / "index.html"
HERO_CSS = ROOT / "web" / "hero-perfect-square.css"
HERO_JS = ROOT / "web" / "hero-perfect-square.js"

FAKE_PERCENT_RE = re.compile(r"\d+\s*%|\bpercent(?:age)?\b", re.IGNORECASE)
GAUGE_TAG_RE = re.compile(
    r"""<\s*(?:progress|meter)\b|<\s*input\b[^>]*\btype\s*=\s*['"]?range\b""",
    re.IGNORECASE,
)
EXTERNAL_URL_RE = re.compile(r"https?://", re.IGNORECASE)


def _extract_hero_section(html_text: str) -> str:
    m = re.search(
        r'<section\s+id="hero-perfect-square"[^>]*>.*?</section>',
        html_text,
        re.DOTALL,
    )
    assert m is not None, "Missing #hero-perfect-square section in index.html"
    return m.group(0)


class _HeroParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self.visible_chunks: list[str] = []
        self.badges: list[tuple[str, str]] = []
        self._in_badge: str | None = None
        self._badge_buf: list[str] = []
        self.seal_statuses: list[str] = []
        self.maxim_statuses: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag in ("script", "style"):
            self._skip_depth += 1
        if "data-epistemic" in attr_map:
            self._in_badge = attr_map["data-epistemic"] or ""
            self._badge_buf = []
        if "data-seal-status" in attr_map:
            self.seal_statuses.append(attr_map["data-seal-status"] or "")
        if "data-maxim-status" in attr_map:
            self.maxim_statuses.append(attr_map["data-maxim-status"] or "")

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style") and self._skip_depth > 0:
            self._skip_depth -= 1
        if self._in_badge is not None and tag == "span":
            self.badges.append((self._in_badge, "".join(self._badge_buf).strip()))
            self._in_badge = None
            self._badge_buf = []

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        self.visible_chunks.append(data)
        if self._in_badge is not None:
            self._badge_buf.append(data)


def _check_epistemic_badges(hero_html: str) -> list[str]:
    p = _HeroParser()
    p.feed(hero_html)
    kinds = {k for k, _ in p.badges}
    labels = {lbl for _, lbl in p.badges}
    errs: list[str] = []
    for k, lbl in [
        ("VERBATIM", "VERBATIM"),
        ("INTERPRETATION", "INTERPRETATION"),
        ("SPEC_PROPOSAL", "[SPEC PROPOSAL]"),
    ]:
        if k not in kinds or lbl not in labels:
            errs.append(f"missing badge {lbl} ({k})")
    return errs


def _check_no_percentages_or_gauges(hero_html: str, js_text: str) -> list[str]:
    errs: list[str] = []
    p = _HeroParser()
    p.feed(hero_html)
    visible = " ".join(p.visible_chunks)
    if FAKE_PERCENT_RE.search(visible):
        errs.append("percentage token found in HERO02 visible HTML")
    if GAUGE_TAG_RE.search(hero_html):
        errs.append("gauge/progress/range markup found in HERO02 HTML")
    js_no_comments = re.sub(r"/\*.*?\*/", "", js_text, flags=re.DOTALL)
    js_no_comments = re.sub(r"//.*", "", js_no_comments)
    for m in re.finditer(r"""(['"])(?:\\.|(?!\1).)*\1""", js_no_comments):
        lit = m.group(0)
        if "%" in lit or re.search(r"\bpercent(?:age)?\b", lit, re.IGNORECASE):
            errs.append(f"percentage token in HERO02 JS literal: {lit}")
    return errs


def _check_corner_mapping_spec_proposal(hero_html: str) -> list[str]:
    errs: list[str] = []
    if "[SPEC PROPOSAL]" not in hero_html:
        errs.append("missing [SPEC PROPOSAL] label")
    if not re.search(r"Corner\s*&amp;\s*Axis\s*Mapping", hero_html, re.IGNORECASE):
        errs.append("missing Corner & Axis Mapping heading")
    if not re.search(r"NORTH AXIS.*\[SPEC PROPOSAL\]", hero_html):
        errs.append("axis annotation missing [SPEC PROPOSAL]")
    return errs


def _check_maxim_unconfirmed(hero_html: str) -> list[str]:
    errs: list[str] = []
    p = _HeroParser()
    p.feed(hero_html)
    if "unconfirmed" not in p.maxim_statuses:
        errs.append("missing data-maxim-status=unconfirmed")
    visible = " ".join(p.visible_chunks).lower()
    if "not hash-locked" not in visible:
        errs.append("missing explicit 'not hash-locked' maxim notice")
    if "maxim wording unconfirmed" not in visible:
        errs.append("missing explicit 'maxim wording unconfirmed' notice")
    return errs


def _check_seal_placeholder_honesty(hero_html: str) -> list[str]:
    errs: list[str] = []
    p = _HeroParser()
    p.feed(hero_html)
    if "placeholder" not in p.seal_statuses:
        errs.append("missing data-seal-status=placeholder")
    if "FALLBACK SEAL PLACEHOLDER" not in hero_html:
        errs.append("missing explicit FALLBACK SEAL PLACEHOLDER HTML comment")
    return errs


def test_hero02_epistemic_badges_present() -> None:
    hero = _extract_hero_section(INDEX_HTML.read_text(encoding="utf-8"))
    assert _check_epistemic_badges(hero) == []
    mutated = hero.replace("[SPEC PROPOSAL]", "FINAL")
    assert _check_epistemic_badges(mutated) != []


def test_hero02_zero_percentages_or_gauges() -> None:
    hero = _extract_hero_section(INDEX_HTML.read_text(encoding="utf-8"))
    js_text = HERO_JS.read_text(encoding="utf-8")
    assert _check_no_percentages_or_gauges(hero, js_text) == []
    assert _check_no_percentages_or_gauges(hero + "<p>72% meaning</p>", js_text) != []
    assert _check_no_percentages_or_gauges(hero + "<progress value=1 max=4></progress>", js_text) != []
    assert _check_no_percentages_or_gauges(hero, js_text + "var x = '80%';") != []


def test_hero02_corner_axis_mapping_spec_proposal() -> None:
    hero = _extract_hero_section(INDEX_HTML.read_text(encoding="utf-8"))
    assert _check_corner_mapping_spec_proposal(hero) == []
    assert _check_corner_mapping_spec_proposal(hero.replace("[SPEC PROPOSAL]", "")) != []


def test_hero02_maxim_unconfirmed_not_hash_locked() -> None:
    hero = _extract_hero_section(INDEX_HTML.read_text(encoding="utf-8"))
    assert _check_maxim_unconfirmed(hero) == []
    assert _check_maxim_unconfirmed(hero.replace("not hash-locked", "hash-locked")) != []


def test_hero02_seal_placeholder_honest() -> None:
    hero = _extract_hero_section(INDEX_HTML.read_text(encoding="utf-8"))
    assert _check_seal_placeholder_honesty(hero) == []
    assert _check_seal_placeholder_honesty(hero.replace("FALLBACK SEAL PLACEHOLDER", "REAL SEAL")) != []


def test_hero02_zero_external_urls_and_reduced_motion() -> None:
    css_text = HERO_CSS.read_text(encoding="utf-8")
    js_text = HERO_JS.read_text(encoding="utf-8")
    assert not EXTERNAL_URL_RE.search(css_text), "External URL found in hero-perfect-square.css"
    assert not EXTERNAL_URL_RE.search(js_text), "External URL found in hero-perfect-square.js"
    assert "prefers-reduced-motion: reduce" in css_text


def test_hero02_exhaustive_384_discrete_states_round_trip() -> None:
    script = f"""
const api = require({json.dumps(str(HERO_JS))});
let count = 0;
for (let mask = 0; mask < 16; mask++) {{
  const corners = api.CORNERS.filter((_, i) => (mask & (1 << i)) !== 0);
  for (const epistemic of api.EPISTEMICS) {{
    for (const reversed of [false, true]) {{
      for (const gammaRegister of [false, true]) {{
        for (const yetHinge of [false, true]) {{
          const s = {{ corners, epistemic, reversed, gammaRegister, yetHinge }};
          const tok = api.encode(s);
          const dec = api.decode(tok);
          if (!dec || api.encode(dec) !== tok) {{
            console.error('Round-trip mismatch', tok);
            process.exit(1);
          }}
          const cell = api.latticeCell(s);
          if (![-1, 0, 1].includes(cell.col) || ![-1, 0, 1].includes(cell.row)) {{
            console.error('Non-discrete cell', cell);
            process.exit(1);
          }}
          count++;
        }}
      }}
    }}
  }}
}}
console.log(JSON.stringify({{ checked: count }}));
"""
    res = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    assert data["checked"] == 384
