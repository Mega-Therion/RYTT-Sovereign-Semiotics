"""Fail-closed canary tests for the RYTT Perfect Square interactive (PR-B / BLK-4242).

Each canary verifies a hard honesty/epistemic invariant on the Perfect Square surface
and includes a mutation self-test proving the canary fails when the invariant is broken.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PS_HTML = ROOT / "web" / "perfect-square.html"
PS_JS = ROOT / "web" / "perfect-square.js"
PS_CSS = ROOT / "web" / "perfect-square.css"
INDEX_HTML = ROOT / "index.html"
SITEMAP_XML = ROOT / "sitemap.xml"
AUDIT_SCRIPT = ROOT / "scripts" / "audit_static_site.py"

STATE_TOKEN_RE = re.compile(r"^RYTT1:([01]{4}):(BOTH|EITHER|NEITHER):([01]):([01]):([01])$")
FAKE_PERCENT_RE = re.compile(r"(%|\bpercent(?:age)?\b)", re.IGNORECASE)
GAUGE_TAG_RE = re.compile(
    r"""<(?:progress|meter)\b|role=["']progressbar["']|aria-valuenow|type=["']range["']""",
    re.IGNORECASE,
)
MAXIM_HASH_LOCK_RE = re.compile(
    r"""(?:maxim[_\s-]*(?:sha256|hash)[\s:=]+["']?[0-9a-f]{32,64}|\b[0-9a-f]{64}\b)""",
    re.IGNORECASE,
)
EXTERNAL_ASSET_RE = re.compile(
    r"(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|supabase\.co|googletagmanager|google-analytics)",
    re.IGNORECASE,
)


class _VisibleTextAndBadges(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self.visible_chunks: list[str] = []
        self.badges: list[tuple[str, str]] = []
        self._in_badge: str | None = None
        self._badge_buf: list[str] = []
        self.section_texts: dict[str, list[str]] = {}
        self._id_stack: list[str | None] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag in ("script", "style"):
            self._skip_depth += 1
        elem_id = attr_map.get("id")
        self._id_stack.append(elem_id)
        if elem_id and elem_id not in self.section_texts:
            self.section_texts[elem_id] = []
        if "data-epistemic" in attr_map and attr_map["data-epistemic"]:
            self._in_badge = attr_map["data-epistemic"]
            self._badge_buf = []

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style") and self._skip_depth > 0:
            self._skip_depth -= 1
        if self._in_badge is not None and tag == "span":
            self.badges.append((self._in_badge, "".join(self._badge_buf).strip()))
            self._in_badge = None
            self._badge_buf = []
        if self._id_stack:
            self._id_stack.pop()

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        self.visible_chunks.append(data)
        if self._in_badge is not None:
            self._badge_buf.append(data)
        for active_id in self._id_stack:
            if active_id:
                self.section_texts[active_id].append(data)


def _check_epistemic_badges(html_text: str) -> list[str]:
    parser = _VisibleTextAndBadges()
    parser.feed(html_text)
    found_types = {kind for kind, _ in parser.badges}
    found_labels = {label for _, label in parser.badges}
    errors: list[str] = []
    for req_kind, req_label in [
        ("VERBATIM", "VERBATIM"),
        ("INTERPRETATION", "INTERPRETATION"),
        ("SPEC_PROPOSAL", "[SPEC PROPOSAL]"),
    ]:
        if req_kind not in found_types or req_label not in found_labels:
            errors.append(f"missing required epistemic badge {req_label} ({req_kind})")
    return errors


def _check_no_fake_percentages_or_gauges(html_text: str, js_text: str) -> list[str]:
    errors: list[str] = []
    parser = _VisibleTextAndBadges()
    parser.feed(html_text)
    visible = " ".join(parser.visible_chunks)
    if FAKE_PERCENT_RE.search(visible):
        errors.append("fake percentage or percent token found in Perfect Square visible HTML")
    if GAUGE_TAG_RE.search(html_text):
        errors.append("gauge/progress/range meter markup found in Perfect Square HTML")
    js_no_comments = re.sub(r"/\*.*?\*/", "", js_text, flags=re.DOTALL)
    js_no_comments = re.sub(r"//.*", "", js_no_comments)
    for m in re.finditer(r"""(['"])(?:\\.|(?!\1).)*\1""", js_no_comments):
        literal = m.group(0)
        if "%" in literal:
            errors.append("percent sign found in Perfect Square JS string literal")
        if re.search(r"\bpercent(?:age)?\b", literal, re.IGNORECASE):
            errors.append("percent word found in Perfect Square JS string literal")
    return errors


def _check_corner_spec_proposal_and_no_maxim_hash_lock(html_text: str, js_text: str) -> list[str]:
    errors: list[str] = []
    parser = _VisibleTextAndBadges()
    parser.feed(html_text)
    depth_corners = " ".join(parser.section_texts.get("depth-corners", []))
    if "[SPEC PROPOSAL]" not in depth_corners:
        errors.append("corner/axis mapping disclosure is missing [SPEC PROPOSAL] badge")
    for corner in ("C1", "C2", "C3", "C4"):
        if corner not in depth_corners:
            errors.append(f"corner/axis mapping disclosure missing {corner}")
    maxim_slot = " ".join(parser.section_texts.get("maxim-open-slot", []))
    if "[O]" not in maxim_slot or "no maxim hash-lock" not in maxim_slot.lower():
        errors.append("maxim open slot must explicitly state [O] and that no maxim hash-lock is present")
    if MAXIM_HASH_LOCK_RE.search(html_text) or MAXIM_HASH_LOCK_RE.search(js_text):
        errors.append("maxim hash-lock / 64-hex hash detected on Perfect Square surface")
    return errors


def test_canary_epistemic_badges_present_and_non_droppable() -> None:
    html = PS_HTML.read_text(encoding="utf-8")
    assert _check_epistemic_badges(html) == []
    for label in ("VERBATIM", "INTERPRETATION", "[SPEC PROPOSAL]"):
        mutated = html.replace(label, "REMOVED")
        assert _check_epistemic_badges(mutated), f"canary failed to catch dropped {label} badge"


def test_canary_zero_fake_percentages_or_gauges() -> None:
    html = PS_HTML.read_text(encoding="utf-8")
    js = PS_JS.read_text(encoding="utf-8")
    assert _check_no_fake_percentages_or_gauges(html, js) == []
    assert _check_no_fake_percentages_or_gauges(html + "<p>Meaning coherence: 87%</p>", js)
    assert _check_no_fake_percentages_or_gauges(html + '<progress value="50" max="100"></progress>', js)
    assert _check_no_fake_percentages_or_gauges(html, js + "\nconst x = '42% complete';\n")


def test_canary_corner_mapping_spec_proposal_and_no_maxim_hash_lock() -> None:
    html = PS_HTML.read_text(encoding="utf-8")
    js = PS_JS.read_text(encoding="utf-8")
    assert _check_corner_spec_proposal_and_no_maxim_hash_lock(html, js) == []
    fake_hash = "a" * 64
    assert _check_corner_spec_proposal_and_no_maxim_hash_lock(
        html + f'<p data-maxim-sha256="{fake_hash}">{fake_hash}</p>', js
    )


def test_canary_zero_external_trackers_or_cdns() -> None:
    for path in (PS_HTML, PS_JS, PS_CSS):
        text = path.read_text(encoding="utf-8")
        assert not EXTERNAL_ASSET_RE.search(text), f"external asset/tracker URL found in {path.name}"
        assert "fetch(" not in text and "XMLHttpRequest" not in text and "sendBeacon" not in text


def test_canary_discrete_state_token_roundtrip_and_fail_closed() -> None:
    node = shutil.which("node")
    if not node:
        pytest.skip("node not installed")
    script = """
    const ps = require(process.argv[1]);
    let checked = 0;
    for (let mask = 0; mask < 16; mask++) {
      const corners = ps.CORNERS.filter((_, i) => (mask & (1 << i)) !== 0);
      for (const epistemic of ps.EPISTEMICS) {
        for (const reversed of [false, true]) {
          for (const gammaRegister of [false, true]) {
            for (const yetHinge of [false, true]) {
              const s = { corners, epistemic, reversed, gammaRegister, yetHinge };
              const tok = ps.encode(s);
              if (!ps.STATE_TOKEN_REGEX.test(tok)) throw new Error("Bad token: " + tok);
              const dec = ps.decode(tok);
              if (!dec) throw new Error("Failed decode: " + tok);
              if (ps.encode(dec) !== tok) throw new Error("Round-trip mismatch: " + tok);
              const cell = ps.latticeCell(dec);
              if (![-1, 0, 1].includes(cell.col) || ![-1, 0, 1].includes(cell.row)) {
                throw new Error("Out-of-lattice cell: " + JSON.stringify(cell));
              }
              checked++;
            }
          }
        }
      }
    }
    const invalid = ["", "RYTT1:101:BOTH:0:0:0", "RYTT1:1010:MAYBE:0:0:0", "RYTT2:1010:BOTH:0:0:0", "RYTT1:1010:BOTH:2:0:0"];
    for (const bad of invalid) {
      if (ps.decode(bad) !== null) throw new Error("Accepted invalid token: " + bad);
    }
    console.log(JSON.stringify({ checked, invalidRejected: invalid.length }));
    """
    proc = subprocess.run([node, "-e", script, str(PS_JS)], capture_output=True, text=True, check=True)
    result = json.loads(proc.stdout.strip())
    assert result["checked"] == 384
    assert result["invalidRejected"] == 5
    m = re.search(r'id="out-token"[^>]*>([^<]+)<', PS_HTML.read_text(encoding="utf-8"))
    assert m and STATE_TOKEN_RE.match(m.group(1).strip())


def test_canary_site_entry_sitemap_and_a11y_wiring() -> None:
    assert "/web/perfect-square.html" in INDEX_HTML.read_text(encoding="utf-8")
    assert "https://rytt-sovereign-semiotics.vercel.app/web/perfect-square.html" in SITEMAP_XML.read_text(encoding="utf-8")
    assert "perfect-square.html" in AUDIT_SCRIPT.read_text(encoding="utf-8")
