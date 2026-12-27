/* RYTT HERO02 — Perfect Square Showcase Hero Discrete State Controller
   Discrete states only. Zero continuous meaning metrics. Zero external requests.
   Token schema: RYTT1:<4-bit-corners>:<BOTH|EITHER|NEITHER>:<rev>:<gamma>:<yet> */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.RYTTHeroPerfectSquare = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CORNERS = Object.freeze(['C1', 'C2', 'C3', 'C4']);
  var EPISTEMICS = Object.freeze(['BOTH', 'EITHER', 'NEITHER']);
  var STATE_TOKEN_REGEX = /^RYTT1:([01]{4}):(BOTH|EITHER|NEITHER):([01]):([01]):([01])$/;

  var DEFAULT_STATE = Object.freeze({
    corners: ['C1', 'C3'],
    epistemic: 'BOTH',
    reversed: false,
    gammaRegister: false,
    yetHinge: false
  });

  var CHORD_PAIRS = Object.freeze([
    ['C1', 'C2'],
    ['C2', 'C4'],
    ['C4', 'C3'],
    ['C3', 'C1'],
    ['C1', 'C4'],
    ['C2', 'C3']
  ]);

  function cloneState(s) {
    var src = s || DEFAULT_STATE;
    var active = Array.isArray(src.corners) ? src.corners : [];
    return {
      corners: CORNERS.filter(function (c) { return active.indexOf(c) !== -1; }),
      epistemic: EPISTEMICS.indexOf(src.epistemic) !== -1 ? src.epistemic : 'BOTH',
      reversed: Boolean(src.reversed),
      gammaRegister: Boolean(src.gammaRegister),
      yetHinge: Boolean(src.yetHinge)
    };
  }

  function encode(state) {
    var s = cloneState(state);
    var bits = CORNERS.map(function (c) {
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
    var m = STATE_TOKEN_REGEX.exec(token.trim());
    if (!m) return null;
    var corners = CORNERS.filter(function (_, i) { return m[1][i] === '1'; });
    return {
      corners: corners,
      epistemic: m[2],
      reversed: m[3] === '1',
      gammaRegister: m[4] === '1',
      yetHinge: m[5] === '1'
    };
  }

  function latticeCell(state) {
    var s = cloneState(state);
    var coords = {
      C1: [-1, -1],
      C2: [1, -1],
      C3: [-1, 1],
      C4: [1, 1]
    };
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < s.corners.length; i++) {
      var pair = coords[s.corners[i]];
      sx += pair[0];
      sy += pair[1];
    }
    if (s.reversed) sx = -sx;
    var col = sx < 0 ? -1 : sx > 0 ? 1 : 0;
    var row = sy < 0 ? -1 : sy > 0 ? 1 : 0;
    var labels = {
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
    var s = cloneState(state);
    var count = s.corners.length;
    if (count === 0) return 'Unmarked square (0 of 4 corners)';
    if (count === 1) return 'Single corner ' + s.corners[0] + ' (' + s.epistemic + ')';
    if (count === 4) return 'Full square C1-C4 (' + s.epistemic + ')';
    return 'Active {' + s.corners.join(', ') + '} (' + s.epistemic + ')';
  }

  function wireArrowGroup(elements) {
    elements.forEach(function (el, idx) {
      el.addEventListener('keydown', function (ev) {
        var nextIdx = -1;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
          nextIdx = (idx + 1) % elements.length;
        } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
          nextIdx = (idx - 1 + elements.length) % elements.length;
        } else if (ev.key === 'Home') {
          nextIdx = 0;
        } else if (ev.key === 'End') {
          nextIdx = elements.length - 1;
        }
        if (nextIdx !== -1) {
          ev.preventDefault();
          elements[nextIdx].focus();
        }
      });
    });
  }

  function initHero() {
    if (typeof document === 'undefined') return;
    var section = document.getElementById('hero-perfect-square');
    if (!section) return;

    var state = cloneState(DEFAULT_STATE);
    var cornerBtns = Array.prototype.slice.call(section.querySelectorAll('[data-hero-corner]'));
    var svgCornerNodes = Array.prototype.slice.call(section.querySelectorAll('[data-hero-svg-corner]'));
    var epistemicBtns = Array.prototype.slice.call(section.querySelectorAll('[data-hero-epistemic]'));
    var modBtns = Array.prototype.slice.call(section.querySelectorAll('[data-hero-mod]'));
    var latticeCells = Array.prototype.slice.call(section.querySelectorAll('[data-hero-cell]'));
    var chordEls = Array.prototype.slice.call(section.querySelectorAll('[data-hero-chord]'));
    var centerDiamond = section.querySelector('[data-hero-center]');
    var tokenEl = document.getElementById('hero-ps-token');
    var cellEl = document.getElementById('hero-ps-cell');
    var routingEl = document.getElementById('hero-ps-routing');
    var openLink = document.getElementById('hero-open-instrument');
    var surfaceBtn = document.getElementById('hero-surface-toggle');

    function toggleCorner(cornerId) {
      var idx = state.corners.indexOf(cornerId);
      if (idx === -1) state.corners.push(cornerId);
      else state.corners.splice(idx, 1);
      state = cloneState(state);
      render();
    }

    function render() {
      var token = encode(state);
      var cell = latticeCell(state);

      cornerBtns.forEach(function (btn) {
        var c = btn.getAttribute('data-hero-corner');
        var active = state.corners.indexOf(c) !== -1;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      svgCornerNodes.forEach(function (node) {
        var c = node.getAttribute('data-hero-svg-corner');
        var active = state.corners.indexOf(c) !== -1;
        node.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      epistemicBtns.forEach(function (btn) {
        var mode = btn.getAttribute('data-hero-epistemic');
        btn.setAttribute('aria-pressed', state.epistemic === mode ? 'true' : 'false');
      });

      modBtns.forEach(function (btn) {
        var mod = btn.getAttribute('data-hero-mod');
        var on = Boolean(state[mod]);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });

      latticeCells.forEach(function (rect) {
        var key = rect.getAttribute('data-hero-cell');
        rect.setAttribute('data-active', key === cell.key ? 'true' : 'false');
      });

      chordEls.forEach(function (line) {
        var pair = (line.getAttribute('data-hero-chord') || '').split('-');
        var on = pair.length === 2 &&
          state.corners.indexOf(pair[0]) !== -1 &&
          state.corners.indexOf(pair[1]) !== -1;
        line.setAttribute('data-active', on ? 'true' : 'false');
      });

      if (centerDiamond) {
        centerDiamond.setAttribute('data-hinge', state.yetHinge ? 'true' : 'false');
      }

      if (tokenEl) tokenEl.textContent = token;
      if (cellEl) cellEl.textContent = cell.label + ' (' + cell.col + ', ' + cell.row + ')';
      if (routingEl) routingEl.textContent = routingSummary(state);
      if (openLink) {
        openLink.setAttribute('href', '/web/perfect-square.html?state=' + encodeURIComponent(token));
      }
    }

    cornerBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        toggleCorner(btn.getAttribute('data-hero-corner'));
      });
    });

    svgCornerNodes.forEach(function (node) {
      node.addEventListener('click', function () {
        toggleCorner(node.getAttribute('data-hero-svg-corner'));
      });
      node.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggleCorner(node.getAttribute('data-hero-svg-corner'));
        }
      });
    });

    epistemicBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.epistemic = btn.getAttribute('data-hero-epistemic');
        state = cloneState(state);
        render();
      });
    });

    modBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mod = btn.getAttribute('data-hero-mod');
        state[mod] = !state[mod];
        state = cloneState(state);
        render();
      });
    });

    if (surfaceBtn) {
      surfaceBtn.addEventListener('click', function () {
        var cur = section.getAttribute('data-hero-surface') === 'paper' ? 'paper' : 'darkroom';
        var next = cur === 'paper' ? 'darkroom' : 'paper';
        section.setAttribute('data-hero-surface', next);
        surfaceBtn.textContent = next === 'paper' ? 'Surface: Paper' : 'Surface: Darkroom';
        surfaceBtn.setAttribute('aria-pressed', next === 'paper' ? 'true' : 'false');
      });
    }

    wireArrowGroup(cornerBtns);
    wireArrowGroup(svgCornerNodes);
    wireArrowGroup(epistemicBtns);
    wireArrowGroup(modBtns);

    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initHero);
    } else {
      initHero();
    }
  }

  return {
    CORNERS: CORNERS,
    EPISTEMICS: EPISTEMICS,
    CHORD_PAIRS: CHORD_PAIRS,
    DEFAULT_STATE: DEFAULT_STATE,
    encode: encode,
    decode: decode,
    latticeCell: latticeCell,
    routingSummary: routingSummary
  };
});
