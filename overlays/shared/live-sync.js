/**
 * Streamvirtooz — Sincronização em tempo real (SSE + fallback polling)
 * Permite que todos os overlays no OBS reajam instantaneamente ao Painel de Direção.
 */
(function (global) {
  const listeners = new Set();
  const alertListeners = new Set();
  let currentState = null;
  let es = null;

  function notify(state) {
    currentState = state;
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (err) {
        console.error("[LiveSync] Erro no listener:", err);
      }
    });
  }

  function notifyAlert(alertData) {
    alertListeners.forEach((fn) => {
      try {
        fn(alertData);
      } catch (err) {
        console.error("[LiveSync] Erro no alert listener:", err);
      }
    });
  }

  async function fetchInitial() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.ok) {
        notify(await res.json());
      }
    } catch (err) {
      console.warn("[LiveSync] Aguardando servidor...", err.message);
    }
  }

  function connectSSE() {
    if (es) {
      try { es.close(); } catch {}
    }
    try {
      es = new EventSource("/api/events");
      es.addEventListener("state", (ev) => {
        try {
          notify(JSON.parse(ev.data));
        } catch {}
      });
      es.addEventListener("alert", (ev) => {
        try {
          notifyAlert(JSON.parse(ev.data));
        } catch {}
      });
      es.onerror = () => {
        try { es.close(); } catch {}
        setTimeout(connectSSE, 2500);
      };
    } catch {
      setInterval(fetchInitial, 3000);
    }
  }

  function formatMMSS(totalSeconds) {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function computeRemaining(timerObj, prefix = "") {
    if (!timerObj) return 0;
    const runningKey = prefix ? `${prefix}Running` : "running";
    const endKey = prefix ? `${prefix}EndTimestamp` : "endTimestamp";
    const remKey = prefix ? `${prefix}RemainingSeconds` : "remainingSeconds";
    if (timerObj[runningKey] && timerObj[endKey]) {
      return Math.max(0, Math.ceil((timerObj[endKey] - Date.now()) / 1000));
    }
    return Math.max(0, Math.floor(timerObj[remKey] || 0));
  }

  function buildTickerHTML(items) {
    const list = Array.isArray(items) && items.length ? items : ["VIRTOOZ AO VIVO — TWITCH & YOUTUBE"];
    const chunk = list
      .map((text) => `<span>${escapeHtml(text)}</span><span class="ticker-sep"></span>`)
      .join("");
    return chunk + chunk;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  fetchInitial();
  if (!location.search.includes("static=1")) {
    connectSSE();
  }

  global.VirtoozSync = {
    onState(fn) {
      listeners.add(fn);
      if (currentState) fn(currentState);
    },
    onAlert(fn) {
      alertListeners.add(fn);
    },
    getState() {
      return currentState;
    },
    formatMMSS,
    computeRemaining,
    buildTickerHTML,
    escapeHtml,
  };
})(window);
