/**
 * In-page overlay injected into every recorded page:
 * macOS-style cursor with trackpad glide, click ripple, spring focus ring,
 * step caption pill with step counter, and keycap HUD for key presses.
 *
 * Everything lives in an isolated Shadow DOM host with pointer-events: none,
 * so it never interferes with the app being recorded.
 *
 * NOTE: this function is serialized by Playwright and runs inside the page.
 * It must be fully self-contained (no imports, no outer-scope references).
 */
export function overlayInitScript(opts = {}) {
  const showCursor = opts.showCursor !== false;
  const showCaptions = opts.showCaptions !== false;
  const accent = typeof opts.accent === "string" && opts.accent ? opts.accent : "#38bdf8";
  const STORAGE_KEY = "__capture_mcp_cursor__";
  const HOTSPOT_X = 4;
  const HOTSPOT_Y = 3;

  function loadPos() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.x === "number" && typeof parsed.y === "number") return parsed;
      }
    } catch {
      // Storage can be blocked (sandboxed iframes, strict privacy modes).
    }
    return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.56 };
  }

  function savePos(pos) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    } catch {
      // Ignore storage restrictions.
    }
  }

  function setCursorTransform(cursor, x, y, tilt = 0) {
    cursor.style.transform = `translate3d(${(x - HOTSPOT_X).toFixed(2)}px, ${(y - HOTSPOT_Y).toFixed(2)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
  }

  function ensureOverlay() {
    let host = document.getElementById("__capture_mcp_host__");
    if (host && host.shadowRoot) return host;

    host = document.createElement("div");
    host.id = "__capture_mcp_host__";
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;margin:0;padding:0;";
    const shadow = host.attachShadow({ mode: "open" });

    shadow.innerHTML = `
      <style>
        :host { --accent: ${accent}; }
        .layer {
          position: fixed; inset: 0; pointer-events: none; overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Inter, sans-serif;
          -webkit-font-smoothing: antialiased;
        }

        /* ---------- cursor ---------- */
        .cursor {
          position: fixed; left: 0; top: 0; width: 32px; height: 32px;
          transform: translate3d(-100px, -100px, 0);
          transform-origin: ${HOTSPOT_X}px ${HOTSPOT_Y}px;
          filter: drop-shadow(0 1px 1.5px rgba(0,0,0,0.35)) drop-shadow(0 4px 10px rgba(0,0,0,0.22));
          will-change: transform, opacity;
          transition: opacity 180ms ease;
          display: ${showCursor ? "block" : "none"};
        }
        .cursor.hidden { opacity: 0; }
        .cursor svg {
          display: block;
          transform-origin: ${HOTSPOT_X}px ${HOTSPOT_Y}px;
          transition: transform 140ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .cursor.clicking svg { transform: scale(0.82); transition-duration: 90ms; }

        /* ---------- click ripple ---------- */
        .ripple {
          position: fixed; width: 44px; height: 44px; margin-left: -22px; margin-top: -22px;
          border-radius: 9999px; pointer-events: none; opacity: 0;
          background: radial-gradient(circle, color-mix(in srgb, var(--accent) 38%, transparent) 0%, transparent 70%);
          border: 2px solid color-mix(in srgb, var(--accent) 85%, white);
        }
        .ripple.active { animation: capture-ripple 640ms cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        @keyframes capture-ripple {
          0%   { opacity: 0.95; transform: scale(0.25); }
          60%  { opacity: 0.45; }
          100% { opacity: 0; transform: scale(1.9); }
        }

        /* ---------- focus ring ---------- */
        .focus-box {
          position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 12px;
          border: 2px solid color-mix(in srgb, var(--accent) 80%, transparent);
          box-shadow:
            0 0 0 5px color-mix(in srgb, var(--accent) 16%, transparent),
            0 10px 30px color-mix(in srgb, var(--accent) 20%, transparent);
          opacity: 0; transform: scale(1.06);
          transition:
            opacity 260ms ease,
            transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1),
            left 420ms cubic-bezier(0.22, 1, 0.36, 1),
            top 420ms cubic-bezier(0.22, 1, 0.36, 1),
            width 420ms cubic-bezier(0.22, 1, 0.36, 1),
            height 420ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .focus-box.visible { opacity: 1; transform: scale(1); }

        /* ---------- caption pill ---------- */
        .caption {
          position: fixed; left: 50%; bottom: 30px;
          transform: translate(-50%, 18px) scale(0.96);
          display: ${showCaptions ? "flex" : "none"}; align-items: center; gap: 12px;
          padding: 9px 20px 9px 9px; border-radius: 999px;
          background: rgba(14, 16, 24, 0.82);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 18px 44px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.08);
          backdrop-filter: blur(18px) saturate(160%);
          color: #f8fafc; font-size: 16px; font-weight: 550; letter-spacing: -0.012em;
          white-space: nowrap; max-width: 86vw;
          opacity: 0; filter: blur(6px);
          transition:
            opacity 300ms ease,
            filter 300ms ease,
            transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .caption.visible { opacity: 1; filter: blur(0); transform: translate(-50%, 0) scale(1); }
        .step {
          display: inline-flex; align-items: center; justify-content: center;
          min-width: 30px; height: 30px; padding: 0 9px; border-radius: 999px;
          background: var(--accent); color: #04121f;
          font-size: 13px; font-weight: 750; font-variant-numeric: tabular-nums;
          box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent);
        }
        .step.empty { display: none; }
        .caption-text { overflow: hidden; text-overflow: ellipsis; display: inline-block; }
        .caption-text.swap { animation: capture-text-in 380ms cubic-bezier(0.22, 1, 0.36, 1); }
        @keyframes capture-text-in {
          0%   { opacity: 0; transform: translateY(8px); filter: blur(4px); }
          100% { opacity: 1; transform: translateY(0); filter: blur(0); }
        }

        /* ---------- keycap HUD ---------- */
        .keys {
          position: fixed; left: 50%; bottom: 92px; transform: translate(-50%, 10px);
          display: flex; gap: 8px; opacity: 0;
          transition: opacity 200ms ease, transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .keys.visible { opacity: 1; transform: translate(-50%, 0); }
        .keycap {
          min-width: 44px; height: 44px; padding: 0 14px; border-radius: 10px;
          display: inline-flex; align-items: center; justify-content: center;
          background: linear-gradient(180deg, #2a2d38, #1b1d25);
          border: 1px solid rgba(255,255,255,0.16);
          box-shadow: 0 4px 0 #0c0d12, 0 12px 26px rgba(0,0,0,0.4);
          color: #f1f5f9; font-size: 17px; font-weight: 600;
        }
      </style>
      <div class="layer">
        <div class="focus-box" id="focus-box"></div>
        <div class="ripple" id="ripple"></div>
        <div class="keys" id="keys"></div>
        <div class="caption" id="caption"><span class="step empty" id="caption-step"></span><span class="caption-text" id="caption-text"></span></div>
        <div class="cursor" id="cursor">
          <svg width="32" height="32" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <path
              d="M4 3 L4 21.8 L8.9 17.2 L12.2 24.4 L14.8 23.2 L11.5 16.0 L18.0 16.0 Z"
              fill="#000000" stroke="#ffffff" stroke-width="2"
              stroke-linejoin="round" stroke-linecap="round" paint-order="stroke fill" />
          </svg>
        </div>
      </div>
    `;

    const root = document.documentElement || document.body;
    if (root) root.appendChild(host);

    const pos = loadPos();
    const cursor = shadow.getElementById("cursor");
    if (cursor) setCursorTransform(cursor, pos.x, pos.y);
    window.__captureCurrentPos = pos;
    return host;
  }

  const $ = (id) => ensureOverlay().shadowRoot.getElementById(id);

  // Smooth MacBook-trackpad ease: gentle acceleration, long silky settle.
  function easeTrackpad(t) {
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  window.__captureMoveTo = (targetX, targetY, durationMs = 680) => {
    const cursor = $("cursor");
    cursor.classList.remove("hidden");
    const start = window.__captureCurrentPos || loadPos();
    const dx = targetX - start.x;
    const dy = targetY - start.y;
    const dist = Math.hypot(dx, dy);

    if (durationMs <= 16 || dist < 1) {
      window.__captureCurrentPos = { x: targetX, y: targetY };
      savePos(window.__captureCurrentPos);
      setCursorTransform(cursor, targetX, targetY);
      return Promise.resolve();
    }

    // Distance-aware duration: short hops are quicker, long sweeps a bit slower.
    const ms = Math.max(320, Math.min(durationMs * 1.25, durationMs * (0.55 + Math.min(1, dist / 900) * 0.6)));

    // Subtle organic arc perpendicular to the travel path, like a real wrist on a trackpad.
    const arcMag = Math.min(34, dist * 0.09) * (dx >= 0 ? 1 : -1);
    const nx = -dy / dist;
    const ny = dx / dist;
    const ctrlX = (start.x + targetX) / 2 + nx * arcMag;
    const ctrlY = (start.y + targetY) / 2 + ny * arcMag;

    return new Promise((resolve) => {
      const startedAt = performance.now();
      let prevX = start.x;
      function step(now) {
        const rawT = Math.min(1, (now - startedAt) / ms);
        const t = easeTrackpad(rawT);
        const inv = 1 - t;
        const curX = inv * inv * start.x + 2 * inv * t * ctrlX + t * t * targetX;
        const curY = inv * inv * start.y + 2 * inv * t * ctrlY + t * t * targetY;
        // Tiny velocity tilt (max ~3deg) that settles to 0, gives the pointer some weight.
        const vx = curX - prevX;
        prevX = curX;
        const tilt = Math.max(-3, Math.min(3, vx * 0.12)) * (1 - rawT);
        setCursorTransform(cursor, curX, curY, tilt);
        window.__captureCurrentPos = { x: curX, y: curY };
        if (rawT < 1) {
          requestAnimationFrame(step);
        } else {
          setCursorTransform(cursor, targetX, targetY, 0);
          window.__captureCurrentPos = { x: targetX, y: targetY };
          savePos(window.__captureCurrentPos);
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  };

  window.__capturePulse = (x, y) => {
    const cursor = $("cursor");
    const ripple = $("ripple");
    cursor.classList.add("clicking");
    setTimeout(() => cursor.classList.remove("clicking"), 160);
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.classList.remove("active");
    void ripple.offsetWidth;
    ripple.classList.add("active");
  };

  // macOS hides the pointer while you type.
  window.__captureCursorVisible = (visible) => {
    $("cursor").classList.toggle("hidden", !visible);
  };

  window.__captureFocusBox = (box) => {
    const el = $("focus-box");
    if (!box) {
      el.classList.remove("visible");
      return;
    }
    const pad = 6;
    el.style.left = `${Math.max(0, box.x - pad)}px`;
    el.style.top = `${Math.max(0, box.y - pad)}px`;
    el.style.width = `${box.width + pad * 2}px`;
    el.style.height = `${box.height + pad * 2}px`;
    el.classList.add("visible");
  };

  window.__captureCaption = (text, stepLabel) => {
    const pill = $("caption");
    const label = $("caption-text");
    const step = $("caption-step");
    if (!text) {
      pill.classList.remove("visible");
      return;
    }
    if (label.textContent !== text) {
      label.textContent = text;
      label.classList.remove("swap");
      void label.offsetWidth;
      label.classList.add("swap");
    }
    if (stepLabel) {
      step.textContent = stepLabel;
      step.classList.remove("empty");
    } else {
      step.classList.add("empty");
    }
    pill.classList.add("visible");
  };

  const KEY_GLYPHS = {
    Enter: "⏎ Return", Tab: "⇥ Tab", Escape: "esc", Backspace: "⌫", Delete: "⌦",
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "space", " ": "space",
    Shift: "⇧", Control: "⌃", Alt: "⌥", Meta: "⌘", ControlOrMeta: "⌘",
  };

  window.__captureKeys = (combo) => {
    const wrap = $("keys");
    if (!combo) {
      wrap.classList.remove("visible");
      return;
    }
    wrap.innerHTML = "";
    for (const part of String(combo).split("+")) {
      const cap = document.createElement("span");
      cap.className = "keycap";
      cap.textContent = KEY_GLYPHS[part] || (part.length === 1 ? part.toUpperCase() : part);
      wrap.appendChild(cap);
    }
    wrap.classList.remove("visible");
    void wrap.offsetWidth;
    wrap.classList.add("visible");
    clearTimeout(window.__captureKeysTimer);
    window.__captureKeysTimer = setTimeout(() => wrap.classList.remove("visible"), 1100);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureOverlay, { once: true });
  } else {
    ensureOverlay();
  }
}
