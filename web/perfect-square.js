/* RYTT Perfect Square — Discrete State Engine
   Zero continuous meaning metrics. Zero percentages. Zero external requests.
   State token schema matches Hood spec (artifacts/2026-12-13__muse__rytt-production-collab/src/core/state.ts). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.RYTTPerfectSquare = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CORNERS = Object.freeze(['C1', 'C2', 'C3', 'C4']);
  const EPISTEMICS = Object.freeze(['BOTH', 'EITHER', 'NEITHER']);
  const STATE_TOKEN_REGEX = /^RYTT1:([01]{4}):(BOTH|EITHER|NEITHER):([01]):([01]):([01])$/;

  const DEFAULT_STATE = Object.freeze({
    corners: ['C1', 'C3'],
    epistemic: 'BOTH',
    reversed: false,
    gammaRegister: false,
    yetHinge: false
  });

  function cloneState(s) {
    return {
      corners: CORNERS.filter(function (c) { return s.corners.indexOf(c) !== -1; }),
      epistemic: EPISTEMICS.indexOf(s.epistemic) !== -1 ? s.epistemic : 'BOTH',
      reversed: Boolean(s.reversed),
      gammaRegister: Boolean(s.gammaRegister),
      yetHinge: Boolean(s.yetHinge)
    };
  }

  function encode(state) {
    const s = cloneState(state);
    const bits = CORNERS.map(function (c) {
      return s.corners.indexOf(c) !== -1 ? '1' : '0';
    }).join('');
    return (
      'RYTT1:' +
      bits +
      ':' +
      s.epistemic +
      ':' +
      (s.reversed ? '1' : '0') +
      ':' +
      (s.gammaRegister ? '1' : '0') +
      ':' +
      (s.yetHinge ? '1' : '0')
    );
  }

  function decode(token) {
    if (typeof token !== 'string') return null;
    const m = STATE_TOKEN_REGEX.exec(token.trim());
    if (!m) return null;
    const corners = CORNERS.filter(function (_, i) { return m[1][i] === '1'; });
    return {
      corners: corners,
      epistemic: m[2],
      reversed: m[3] === '1',
      gammaRegister: m[4] === '1',
      yetHinge: m[5] === '1'
    };
  }

  /* Discrete 3x3 lattice coordinate in {-1, 0, +1} x {-1, 0, +1}.
     C1=(-1,-1), C2=(+1,-1), C3=(-1,+1), C4=(+1,+1).
     Sign-clamped to discrete {-1, 0, +1}; never a continuous average or percentage. */
  function latticeCell(state) {
    const s = cloneState(state);
    const coords = {
      C1: [-1, -1],
      C2: [1, -1],
      C3: [-1, 1],
      C4: [1, 1]
    };
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < s.corners.length; i++) {
      const pair = coords[s.corners[i]];
      sx += pair[0];
      sy += pair[1];
    }
    if (s.reversed) sx = -sx;
    const col = sx < 0 ? -1 : sx > 0 ? 1 : 0;
    const row = sy < 0 ? -1 : sy > 0 ? 1 : 0;
    const labels = {
      '-1,-1': 'NW · Upper-Left',
      '0,-1': 'N · Upper-Center',
      '1,-1': 'NE · Upper-Right',
      '-1,0': 'W · Mid-Left',
      '0,0': 'Center · Intersection',
      '1,0': 'E · Mid-Right',
      '-1,1': 'SW · Lower-Left',
      '0,1': 'S · Lower-Center',
      '1,1': 'SE · Lower-Right'
    };
    return { col: col, row: row, key: col + ',' + row, label: labels[col + ',' + row] };
  }

  function routingSummary(state) {
    const s = cloneState(state);
    const count = s.corners.length;
    if (count === 0) return 'Unmarked square (0 of 4 corners active)';
    if (count === 1) return 'Single corner ' + s.corners[0] + ' (' + s.epistemic + ')';
    if (count === 4) return 'Full square C1–C4 (' + s.epistemic + ')';
    return 'Active set {' + s.corners.join(', ') + '} (' + s.epistemic + ')';
  }

  function initBrowser() {
    if (typeof document === 'undefined') return;
    const rootEl = document.getElementById('ps-app');
    if (!rootEl) return;

    function readInitialState() {
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('state');
        if (q) {
          const decoded = decode(q);
          if (decoded) return decoded;
        }
        if (window.location.hash && window.location.hash.indexOf('state=') !== -1) {
          const h = window.location.hash.replace(/^#/, '');
          const hp = new URLSearchParams(h);
          const hs = hp.get('state');
          if (hs) {
            const decoded = decode(hs);
            if (decoded) return decoded;
          }
        }
      } catch (_) {
        /* ignore malformed URL */
      }
      return cloneState(DEFAULT_STATE);
    }

    let state = readInitialState();

    const cornerBtns = Array.prototype.slice.call(document.querySelectorAll('[data-corner]'));
    const epistemicBtns = Array.prototype.slice.call(document.querySelectorAll('[data-epistemic-choice]'));
    const dirBtn = document.getElementById('toggle-reversed');
    const gammaBtn = document.getElementById('toggle-gamma');
    const hingeBtn = document.getElementById('toggle-hinge');
    const resetBtn = document.getElementById('btn-reset');
    const copyBtn = document.getElementById('btn-copy-link');
    const surfaceBtn = document.getElementById('btn-surface-toggle');

    const outCorners = document.getElementById('out-corners');
    const outLattice = document.getElementById('out-lattice');
    const outEpistemic = document.getElementById('out-epistemic');
    const outRegister = document.getElementById('out-register');
    const outToken = document.getElementById('out-token');
    const liveStatus = document.getElementById('ps-live-status');

    const dirSvgLabel = document.getElementById('svg-dir-label');
    const centerSvgMark = document.getElementById('svg-center-mark');
    const svgCells = Array.prototype.slice.call(document.querySelectorAll('[data-lattice-cell]'));
    const svgDots = Array.prototype.slice.call(document.querySelectorAll('[data-svg-corner]'));
    const svgChords = Array.prototype.slice.call(document.querySelectorAll('[data-svg-chord]'));

    function syncUrl(token) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('state', token);
        window.history.replaceState(null, '', url.toString());
      } catch (_) {
        /* file:// or restricted history */
      }
    }

    function render(announce) {
      const token = encode(state);
      const cell = latticeCell(state);

      cornerBtns.forEach(function (btn) {
        const c = btn.getAttribute('data-corner');
        const active = state.corners.indexOf(c) !== -1;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      epistemicBtns.forEach(function (btn) {
        const val = btn.getAttribute('data-epistemic-choice');
        const checked = state.epistemic === val;
        btn.setAttribute('aria-checked', checked ? 'true' : 'false');
        btn.setAttribute('tabindex', checked ? '0' : '-1');
      });

      if (dirBtn) {
        dirBtn.setAttribute('aria-pressed', state.reversed ? 'true' : 'false');
        dirBtn.textContent = state.reversed ? 'Reversed · TTEY ←' : 'Forward · YETT →';
      }
      if (gammaBtn) {
        gammaBtn.setAttribute('aria-pressed', state.gammaRegister ? 'true' : 'false');
        gammaBtn.textContent = state.gammaRegister ? 'Register · γ ~ y' : 'Register · y';
      }
      if (hingeBtn) {
        hingeBtn.setAttribute('aria-pressed', state.yetHinge ? 'true' : 'false');
        hingeBtn.textContent = state.yetHinge ? 'Hinge · yet-active' : 'Hinge · resting';
      }

      svgDots.forEach(function (dot) {
        const c = dot.getAttribute('data-svg-corner');
        dot.classList.toggle('is-active', state.corners.indexOf(c) !== -1);
      });

      svgChords.forEach(function (line) {
        const pair = (line.getAttribute('data-svg-chord') || '').split('-');
        const both =
          pair.length === 2 &&
          state.corners.indexOf(pair[0]) !== -1 &&
          state.corners.indexOf(pair[1]) !== -1;
        line.classList.toggle('is-active', both);
      });

      svgCells.forEach(function (rect) {
        rect.classList.toggle('is-focus', rect.getAttribute('data-lattice-cell') === cell.key);
      });

      if (dirSvgLabel) {
        dirSvgLabel.textContent = state.reversed ? '← TTEY' : 'YETT →';
      }
      if (centerSvgMark) {
        centerSvgMark.textContent = state.gammaRegister
          ? (state.yetHinge ? 'γ·yet' : 'γ')
          : (state.yetHinge ? 'y·yet' : 'RY');
      }

      if (outCorners) {
        outCorners.textContent =
          state.corners.length === 0
            ? 'None (0 of 4)'
            : state.corners.join(' · ') + ' (' + state.corners.length + ' of 4)';
      }
      if (outLattice) outLattice.textContent = cell.label;
      if (outEpistemic) outEpistemic.textContent = state.epistemic;
      if (outRegister) {
        outRegister.textContent =
          (state.reversed ? 'TTEY' : 'YETT') +
          ' · ' +
          (state.gammaRegister ? 'γ ~ y' : 'y') +
          (state.yetHinge ? ' · yet-hinge' : '');
      }
      if (outToken) outToken.textContent = token;

      syncUrl(token);

      if (announce && liveStatus) {
        liveStatus.textContent = routingSummary(state) + ' · ' + token;
      }
    }

    /* Corner buttons + 2x2 arrow key navigation */
    const navMap = {
      C1: { ArrowRight: 'C2', ArrowDown: 'C3' },
      C2: { ArrowLeft: 'C1', ArrowDown: 'C4' },
      C3: { ArrowRight: 'C4', ArrowUp: 'C1' },
      C4: { ArrowLeft: 'C3', ArrowUp: 'C2' }
    };

    cornerBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const c = btn.getAttribute('data-corner');
        const idx = state.corners.indexOf(c);
        if (idx === -1) {
          state.corners = CORNERS.filter(function (k) {
            return k === c || state.corners.indexOf(k) !== -1;
          });
        } else {
          state.corners = state.corners.filter(function (k) { return k !== c; });
        }
        render(true);
      });

      btn.addEventListener('keydown', function (ev) {
        const c = btn.getAttribute('data-corner');
        const targetCode = navMap[c] && navMap[c][ev.key];
        if (targetCode) {
          ev.preventDefault();
          const target = document.querySelector('[data-corner="' + targetCode + '"]');
          if (target) target.focus();
        }
      });
    });

    /* Epistemic 3-way radiogroup + arrow keys */
    epistemicBtns.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        state.epistemic = btn.getAttribute('data-epistemic-choice');
        render(true);
      });

      btn.addEventListener('keydown', function (ev) {
        let nextIdx = -1;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
          nextIdx = (idx + 1) % epistemicBtns.length;
        } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
          nextIdx = (idx - 1 + epistemicBtns.length) % epistemicBtns.length;
        } else if (ev.key === 'Home') {
          nextIdx = 0;
        } else if (ev.key === 'End') {
          nextIdx = epistemicBtns.length - 1;
        }
        if (nextIdx !== -1) {
          ev.preventDefault();
          const nextBtn = epistemicBtns[nextIdx];
          state.epistemic = nextBtn.getAttribute('data-epistemic-choice');
          nextBtn.focus();
          render(true);
        }
      });
    });

    if (dirBtn) {
      dirBtn.addEventListener('click', function () {
        state.reversed = !state.reversed;
        render(true);
      });
    }
    if (gammaBtn) {
      gammaBtn.addEventListener('click', function () {
        state.gammaRegister = !state.gammaRegister;
        render(true);
      });
    }
    if (hingeBtn) {
      hingeBtn.addEventListener('click', function () {
        state.yetHinge = !state.yetHinge;
        render(true);
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state = cloneState(DEFAULT_STATE);
        render(true);
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        const token = encode(state);
        syncUrl(token);
        const link = window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(
            function () {
              if (liveStatus) liveStatus.textContent = 'Copied discrete state link: ' + token;
            },
            function () {
              if (liveStatus) liveStatus.textContent = 'State token ready: ' + token;
            }
          );
        } else if (liveStatus) {
          liveStatus.textContent = 'State token ready: ' + token;
        }
      });
    }

    if (surfaceBtn) {
      const prefersDark =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      let surface = prefersDark ? 'darkroom' : 'paper';
      function applySurface() {
        document.documentElement.setAttribute('data-surface', surface);
        surfaceBtn.textContent = surface === 'darkroom' ? 'Surface: Darkroom' : 'Surface: Paper';
        surfaceBtn.setAttribute(
          'aria-label',
          surface === 'darkroom' ? 'Switch to archival paper surface' : 'Switch to darkroom surface'
        );
      }
      applySurface();
      surfaceBtn.addEventListener('click', function () {
        surface = surface === 'darkroom' ? 'paper' : 'darkroom';
        applySurface();
      });
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && liveStatus) {
        liveStatus.textContent = '';
      }
    });

    render(false);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowser);
    } else {
      initBrowser();
    }
  }

  return {
    CORNERS: CORNERS,
    EPISTEMICS: EPISTEMICS,
    STATE_TOKEN_REGEX: STATE_TOKEN_REGEX,
    DEFAULT_STATE: DEFAULT_STATE,
    encode: encode,
    decode: decode,
    latticeCell: latticeCell,
    routingSummary: routingSummary
  };
});
