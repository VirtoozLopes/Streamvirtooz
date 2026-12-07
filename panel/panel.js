/**
 * Streamvirtooz — Lógica do Painel de Direção + Cliente OBS WebSocket v5 nativo (zero dependências)
 */

const DEFAULT_SCENES = [
  "01 - Começando em Breve",
  "02 - Bate-Papo (Just Chatting)",
  "03 - Gameplay",
  "04 - Destaque E-CAN",
  "05 - Já Voltamos (BRB)",
  "06 - Encerramento",
  "99 - PRIVACIDADE (Pânico)",
];

const PRELIVE_CHECKS = [
  "OBS Studio aberto com a Coleção de Cenas 'Streamvirtooz' selecionada",
  "Ferramentas → Servidor WebSocket ativado e Painel conectado (bolinha verde acima)",
  "Webcam enquadrada dentro da moldura e iluminação ligada",
  "Microfone testado (barra de áudio batendo no amarelo, sem estourar no vermelho)",
  "Plugin Aitum Multistream configurado com Twitch + YouTube (chaves conferidas)",
  "Slides, imagens e QR Code do espaço E-CAN conferidos",
  "Buffer de Repetição (Replay Buffer) ligado para salvar cortes rápidos",
  "Notificações do Windows / WhatsApp fechadas ou no modo Não Perturbe",
];

let appState = null;
let editingSlideIdx = 0;
let ltAutoTimer = null;

/* ============================================================================
   CLIENTE OBS WEBSOCKET v5 PURO (protocolo oficial OBS 28+)
   ============================================================================ */
class ObsClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.reqCounter = 1;
    this.pending = new Map();
    this.scenes = [...DEFAULT_SCENES];
    this.currentScene = "";
    this.micMuted = false;
    this.recording = false;
  }

  async sha256Base64(text) {
    const data = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return btoa(String.fromCharCode(...new Uint8Array(hash)));
  }

  async connect(host, port, password) {
    this.disconnect();
    return new Promise((resolve, reject) => {
      const url = `ws://${host}:${port}`;
      let settled = false;
      try {
        this.ws = new WebSocket(url);
      } catch (err) {
        return reject(err);
      }

      this.ws.onmessage = async (ev) => {
        const msg = JSON.parse(ev.data);
        // Op 0: Hello
        if (msg.op === 0) {
          const identify = { op: 1, d: { rpcVersion: 1, eventSubscriptions: 33 } };
          if (msg.d.authentication && password) {
            const { challenge, salt } = msg.d.authentication;
            const secret = await this.sha256Base64(password + salt);
            identify.d.authentication = await this.sha256Base64(secret + challenge);
          } else if (msg.d.authentication && !password) {
            settled = true;
            this.disconnect();
            return reject(new Error("OBS exige senha do WebSocket"));
          }
          this.ws.send(JSON.stringify(identify));
        }
        // Op 2: Identified
        else if (msg.op === 2) {
          this.connected = true;
          settled = true;
          updateObsStatusUI(true);
          await this.refreshObsState();
          resolve(true);
        }
        // Op 5: Event
        else if (msg.op === 5) {
          if (msg.d.eventType === "CurrentProgramSceneChanged") {
            this.currentScene = msg.d.eventData.sceneName;
            renderSceneDeck();
          } else if (msg.d.eventType === "SceneListChanged") {
            this.refreshObsState();
          }
        }
        // Op 7: RequestResponse
        else if (msg.op === 7) {
          const p = this.pending.get(msg.d.requestId);
          if (p) {
            this.pending.delete(msg.d.requestId);
            if (msg.d.requestStatus.result) p.resolve(msg.d.responseData || {});
            else p.reject(new Error(msg.d.requestStatus.comment || "Erro OBS"));
          }
        }
      };

      this.ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error("Não foi possível conectar ao OBS WebSocket"));
        }
      };

      this.ws.onclose = () => {
        this.connected = false;
        updateObsStatusUI(false);
      };
    });
  }

  disconnect() {
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    updateObsStatusUI(false);
  }

  request(requestType, requestData = {}) {
    if (!this.connected || !this.ws) return Promise.reject(new Error("OBS desconectado"));
    const requestId = String(this.reqCounter++);
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
      setTimeout(() => {
        if (this.pending.has(requestId)) {
          this.pending.delete(requestId);
          reject(new Error("Timeout na resposta do OBS"));
        }
      }, 4000);
    });
  }

  async refreshObsState() {
    try {
      const res = await this.request("GetSceneList");
      if (Array.isArray(res.scenes) && res.scenes.length) {
        this.scenes = res.scenes.map((s) => s.sceneName).reverse();
      }
      this.currentScene = res.currentProgramSceneName || "";
      renderSceneDeck();
    } catch {}
  }

  async setScene(sceneName) {
    await this.request("SetCurrentProgramScene", { sceneName });
    this.currentScene = sceneName;
    renderSceneDeck();
  }

  async toggleMicMute(forceMute = null) {
    // Tenta mutar a fonte padrão da coleção 'Microfone Virtooz' ou qualquer input de áudio encontrado
    const candidates = ["Microfone Virtooz", "Mic/Aux", "Microfone"];
    try {
      const list = await this.request("GetInputList");
      for (const inp of list.inputs || []) {
        if (/mic|microfone/i.test(inp.inputName) && !candidates.includes(inp.inputName)) {
          candidates.push(inp.inputName);
        }
      }
    } catch {}

    for (const name of candidates) {
      try {
        if (forceMute === null) {
          const r = await this.request("ToggleInputMute", { inputName: name });
          this.micMuted = Boolean(r.inputMuted);
        } else {
          await this.request("SetInputMute", { inputName: name, inputMuted: forceMute });
          this.micMuted = forceMute;
        }
        return this.micMuted;
      } catch {}
    }
    throw new Error("Microfone não encontrado no OBS");
  }
}

const obs = new ObsClient();

/* ============================================================================
   COMUNICAÇÃO COM O SERVIDOR LOCAL
   ============================================================================ */
async function patchState(patch, toastMsg = "") {
  const res = await fetch("/api/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (data.ok && toastMsg) showToast(toastMsg);
  return data;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function updateObsStatusUI(connected) {
  const chip = document.getElementById("obsChip");
  const txt = document.getElementById("obsStatusText");
  chip.classList.toggle("ok", connected);
  txt.textContent = connected ? "OBS Conectado" : "OBS Desconectado";
}

/* ============================================================================
   RENDERIZAÇÃO DA INTERFACE
   ============================================================================ */
function renderSceneDeck() {
  const deck = document.getElementById("sceneDeck");
  deck.innerHTML = "";
  obs.scenes.forEach((name, idx) => {
    const btn = document.createElement("button");
    const isPanic = /pânico|privacidade/i.test(name);
    btn.className = `deck-btn ${obs.currentScene === name ? "active" : ""} ${isPanic ? "panic" : ""}`;
    btn.innerHTML = `<span class="deck-num">CENA ${String(idx + 1).padStart(2, "0")}</span><span>${VirtoozSync.escapeHtml(name)}</span>`;
    btn.onclick = async () => {
      if (!obs.connected) {
        showToast("Conecte ao OBS WebSocket primeiro (botão 'Config OBS WebSocket')");
        return;
      }
      try {
        await obs.setScene(name);
        showToast(`Cena ativa: ${name}`);
      } catch (e) {
        showToast(e.message);
      }
    };
    deck.appendChild(btn);
  });
}

function renderEcanThumbs(containerId, activeIdx, onSelect) {
  const container = document.getElementById(containerId);
  const slides = (appState && appState.ecan && appState.ecan.slides) || [];
  container.innerHTML = "";
  slides.forEach((sl, idx) => {
    const div = document.createElement("div");
    div.className = `slide-thumb-card ${idx === activeIdx ? "active" : ""}`;
    div.innerHTML = `
      <img src="${VirtoozSync.escapeHtml(sl.image || "/assets/ecan/ecan_card_1.jpg")}" alt="" />
      <div class="caption">0${idx + 1}. ${VirtoozSync.escapeHtml(sl.title || "Slide")}</div>
    `;
    div.onclick = () => onSelect(idx);
    container.appendChild(div);
  });
}

function populateSlideEditor(idx) {
  const slides = (appState && appState.ecan && appState.ecan.slides) || [];
  editingSlideIdx = Math.min(Math.max(0, idx), Math.max(0, slides.length - 1));
  const sl = slides[editingSlideIdx];
  renderEcanThumbs("editorEcanThumbs", editingSlideIdx, populateSlideEditor);
  if (!sl) return;
  document.getElementById("edBadge").value = sl.badge || "";
  document.getElementById("edTitle").value = sl.title || "";
  document.getElementById("edSubtitle").value = sl.subtitle || "";
  document.getElementById("edBullets").value = (sl.bullets || []).join("\n");
  document.getElementById("edCta").value = sl.cta || "";
  document.getElementById("edImage").value = sl.image || "";
}

function syncFormFromState(s) {
  const firstLoad = !appState;
  appState = s;
  document.getElementById("serverChip").classList.add("ok");

  // Botões toggle ao vivo
  const popBtn = document.getElementById("btnToggleEcanPopup");
  popBtn.classList.toggle("on", Boolean(s.ecan.popupVisible));
  popBtn.textContent = s.ecan.popupVisible ? "POP-UP: NO AR" : "POP-UP: OFF";

  const autoBtn = document.getElementById("btnEcanAuto");
  autoBtn.classList.toggle("on", Boolean(s.ecan.autoRotate));
  autoBtn.textContent = s.ecan.autoRotate ? "AUTO-GIRAR: ON" : "AUTO-GIRAR: OFF";

  const ltBtn = document.getElementById("btnToggleLT");
  ltBtn.classList.toggle("on", Boolean(s.lowerThird.visible));
  ltBtn.textContent = s.lowerThird.visible ? "TARJA: NO AR" : "TARJA: OFF";

  const topBtn = document.getElementById("btnToggleTopBar");
  topBtn.classList.toggle("on", s.live.showTopBar !== false);
  topBtn.textContent = s.live.showTopBar !== false ? "ON" : "OFF";

  const camBtn = document.getElementById("btnToggleCamFrame");
  camBtn.classList.toggle("on", s.live.showWebcamFrame !== false);
  camBtn.textContent = s.live.showWebcamFrame !== false ? "ON" : "OFF";

  renderEcanThumbs("liveEcanThumbs", s.ecan.activeSlide || 0, (idx) => {
    patchState({ ecan: { activeSlide: idx } }, `Slide E-CAN 0${idx + 1} ativado`);
  });

  // Atualiza prévia do QR Code no editor
  document.getElementById("panelQrPreview").innerHTML = VirtoozQR.renderSvg(s.ecan.qrUrl, 150);

  // Só preenche inputs de texto na primeira carga (ou se não estiverem em foco)
  const setIfIdle = (id, val) => {
    const el = document.getElementById(id);
    if (el && (firstLoad || document.activeElement !== el)) el.value = val ?? "";
  };

  setIfIdle("ltEyebrow", s.lowerThird.eyebrow);
  setIfIdle("ltTitle", s.lowerThird.title);
  setIfIdle("ltSubtitle", s.lowerThird.subtitle);
  setIfIdle("inCurrentGame", s.live.currentGame);
  setIfIdle("inStreamTitle", s.live.streamTitle);
  setIfIdle("inGoalLabel", s.live.goalLabel);
  setIfIdle("inGoalCurrent", s.live.goalCurrent);
  setIfIdle("inGoalTarget", s.live.goalTarget);

  setIfIdle("edQrUrl", s.ecan.qrUrl);
  setIfIdle("edQrLabel", s.ecan.qrLabel);
  setIfIdle("edRotateSec", s.ecan.rotateIntervalSec || 12);

  setIfIdle("chName", s.channel.name);
  setIfIdle("chTagline", s.channel.tagline);
  setIfIdle("chTwitch", s.channel.twitch);
  setIfIdle("chYoutube", s.channel.youtube);
  setIfIdle("chInstagram", s.channel.instagram);
  setIfIdle("chTiktok", s.channel.tiktok);
  setIfIdle("chDiscord", s.channel.discord);
  setIfIdle("chLivepix", s.channel.livepix || "livepix.gg/virtooz");
  setIfIdle("chSchedule", s.channel.schedule || "Segunda, Quarta e Sexta a partir das 20h");
  setIfIdle("chSetup", s.channel.setup || "PC Gamer Windows • OBS Studio + Streamvirtooz");
  setIfIdle("chTicker", (s.live.tickerItems || []).join("\n"));

  setIfIdle("obsHost", (s.obs && s.obs.host) || "127.0.0.1");
  setIfIdle("obsPort", (s.obs && s.obs.port) || 4455);
  setIfIdle("obsPassword", (s.obs && s.obs.password) || "");

  renderBotKit(s);

  if (firstLoad) {
    populateSlideEditor(0);
    // Tenta auto-conectar silenciosamente ao OBS local se estiver rodando
    if (s.obs && s.obs.host) {
      obs.connect(s.obs.host, s.obs.port || 4455, s.obs.password || "").catch(() => {});
    }
  } else {
    renderEcanThumbs("editorEcanThumbs", editingSlideIdx, populateSlideEditor);
  }
}

/* ============================================================================
   EVENTOS DOS CONTROLES
   ============================================================================ */
document.querySelectorAll(".nav-tab").forEach((tab) => {
  tab.onclick = () => {
    document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
    if (tab.dataset.tab === "preview") {
      loadPreviews();
      scalePreviews();
    }
  };
});

// OBS WebSocket config
document.getElementById("btnToggleObsCfg").onclick = () => {
  const box = document.getElementById("obsConfigBox");
  box.style.display = box.style.display === "none" ? "block" : "none";
};

document.getElementById("btnConnectObs").onclick = async () => {
  const host = document.getElementById("obsHost").value.trim() || "127.0.0.1";
  const port = Number(document.getElementById("obsPort").value) || 4455;
  const password = document.getElementById("obsPassword").value;
  await patchState({ obs: { host, port, password } });
  try {
    await obs.connect(host, port, password);
    showToast("Conectado ao OBS Studio!");
  } catch (err) {
    showToast(err.message);
  }
};

document.getElementById("btnDisconnectObs").onclick = () => {
  obs.disconnect();
  showToast("Desconectado do OBS");
};

document.getElementById("btnMuteMic").onclick = async () => {
  try {
    const muted = await obs.toggleMicMute();
    document.getElementById("btnMuteMic").textContent = muted ? "Microfone MUTADO (Clique p/ abrir)" : "Mutar Microfone";
    showToast(muted ? "Microfone mutado" : "Microfone ativo");
  } catch (e) {
    showToast(e.message);
  }
};

document.getElementById("btnSaveReplay").onclick = async () => {
  try {
    await obs.request("SaveReplayBuffer");
    showToast("Corte salvo pelo Buffer de Repetição!");
  } catch {
    showToast("Ative o Buffer de Repetição no OBS para salvar cortes");
  }
};

document.getElementById("btnToggleRecord").onclick = async () => {
  try {
    await obs.request("ToggleRecord");
    showToast("Gravação alternada no OBS");
  } catch (e) {
    showToast(e.message);
  }
};

document.getElementById("btnPanic").onclick = async () => {
  await patchState({ ecan: { popupVisible: false }, lowerThird: { visible: false } });
  if (obs.connected) {
    const panicScene = obs.scenes.find((n) => /pânico|privacidade/i.test(n)) || "99 - PRIVACIDADE (Pânico)";
    try { await obs.setScene(panicScene); } catch {}
    try { await obs.toggleMicMute(true); } catch {}
    showToast("MODO PÂNICO ATIVADO: Tela oculta e microfone mutado!");
  } else {
    showToast("Overlays ocultados (conecte ao OBS para trocar de cena e mutar)");
  }
};

// E-CAN ao vivo
const toggleEcanPopup = () => {
  const next = !appState.ecan.popupVisible;
  patchState({ ecan: { popupVisible: next } }, next ? "Card E-CAN exibido na tela!" : "Card E-CAN ocultado");
};
document.getElementById("btnToggleEcanPopup").onclick = toggleEcanPopup;
document.getElementById("btnEcanPopupQuick").onclick = toggleEcanPopup;

document.getElementById("btnEcanPrev").onclick = () => {
  const len = (appState.ecan.slides || []).length || 1;
  const next = (Number(appState.ecan.activeSlide || 0) - 1 + len) % len;
  patchState({ ecan: { activeSlide: next } }, `Slide E-CAN 0${next + 1}`);
};

document.getElementById("btnEcanNext").onclick = () => {
  const len = (appState.ecan.slides || []).length || 1;
  const next = (Number(appState.ecan.activeSlide || 0) + 1) % len;
  patchState({ ecan: { activeSlide: next } }, `Slide E-CAN 0${next + 1}`);
};

document.getElementById("btnEcanAuto").onclick = () => {
  const next = !appState.ecan.autoRotate;
  patchState({ ecan: { autoRotate: next } }, next ? "Rotação automática E-CAN ativada" : "Rotação automática pausada");
};

// Timers
document.getElementById("btnStartTimer").onclick = () => {
  const rem = VirtoozSync.computeRemaining(appState.timer) || appState.timer.durationSeconds || 300;
  patchState({ timer: { running: true, remainingSeconds: rem, endTimestamp: Date.now() + rem * 1000 } }, "Contagem iniciada!");
};

document.getElementById("btnPauseTimer").onclick = () => {
  const rem = VirtoozSync.computeRemaining(appState.timer);
  patchState({ timer: { running: false, remainingSeconds: rem, endTimestamp: null } }, "Contagem pausada");
};

document.querySelectorAll("[data-set-start]").forEach((btn) => {
  btn.onclick = () => {
    const sec = Number(btn.dataset.setStart);
    patchState({ timer: { durationSeconds: sec, remainingSeconds: sec, running: false, endTimestamp: null } }, `Timer ajustado para ${sec / 60} min`);
  };
});

document.getElementById("btnStartBrb").onclick = () => {
  const rem = VirtoozSync.computeRemaining(appState.timer, "brb") || appState.timer.brbDurationSeconds || 180;
  patchState({ timer: { brbRunning: true, brbRemainingSeconds: rem, brbEndTimestamp: Date.now() + rem * 1000 } }, "Timer de intervalo iniciado");
};

document.getElementById("btnPauseBrb").onclick = () => {
  const rem = VirtoozSync.computeRemaining(appState.timer, "brb");
  patchState({ timer: { brbRunning: false, brbRemainingSeconds: rem, brbEndTimestamp: null } }, "Timer de intervalo pausado");
};

document.querySelectorAll("[data-set-brb]").forEach((btn) => {
  btn.onclick = () => {
    const sec = Number(btn.dataset.setBrb);
    patchState({ timer: { brbDurationSeconds: sec, brbRemainingSeconds: sec, brbRunning: false, brbEndTimestamp: null } }, `Intervalo ajustado para ${sec / 60} min`);
  };
});

// Tarjas Lower Third
document.getElementById("btnToggleLT").onclick = () => {
  clearTimeout(ltAutoTimer);
  const next = !appState.lowerThird.visible;
  patchState({
    lowerThird: {
      visible: next,
      eyebrow: document.getElementById("ltEyebrow").value,
      title: document.getElementById("ltTitle").value,
      subtitle: document.getElementById("ltSubtitle").value,
    },
  }, next ? "Tarja exibida na tela" : "Tarja ocultada");
};

document.getElementById("btnSaveLT").onclick = () => {
  patchState({
    lowerThird: {
      eyebrow: document.getElementById("ltEyebrow").value,
      title: document.getElementById("ltTitle").value,
      subtitle: document.getElementById("ltSubtitle").value,
    },
  }, "Texto da tarja atualizado");
};

document.getElementById("btnShowLT8s").onclick = () => {
  clearTimeout(ltAutoTimer);
  patchState({
    lowerThird: {
      visible: true,
      eyebrow: document.getElementById("ltEyebrow").value,
      title: document.getElementById("ltTitle").value,
      subtitle: document.getElementById("ltSubtitle").value,
    },
  }, "Tarja exibida por 8 segundos");
  ltAutoTimer = setTimeout(() => patchState({ lowerThird: { visible: false } }), 8000);
};

document.querySelectorAll("[data-preset-lt]").forEach((btn) => {
  btn.onclick = () => {
    const p = btn.dataset.presetLt;
    if (p === "socials") {
      document.getElementById("ltEyebrow").value = "SIGA NAS REDES";
      document.getElementById("ltTitle").value = appState.channel.name;
      document.getElementById("ltSubtitle").value = `${appState.channel.twitch}  •  ${appState.channel.youtube}  •  ${appState.channel.instagram}`;
    } else if (p === "ecan") {
      document.getElementById("ltEyebrow").value = "ESPAÇO DESTAQUE";
      document.getElementById("ltTitle").value = "CONHEÇA O E-CAN";
      document.getElementById("ltSubtitle").value = "Digite !ecan no chat ou escaneie o QR Code na tela!";
    } else {
      document.getElementById("ltEyebrow").value = "MULTISTREAM AO VIVO";
      document.getElementById("ltTitle").value = "TWITCH & YOUTUBE AO MESMO TEMPO";
      document.getElementById("ltSubtitle").value = "Deixe o like e siga para apoiar o canal!";
    }
    showToast("Preset preenchido — clique em 'Exibir por 8s'");
  };
});

// HUD Gameplay
document.getElementById("btnGoalPlus1").onclick = () => {
  const next = Number(document.getElementById("inGoalCurrent").value || 0) + 1;
  document.getElementById("inGoalCurrent").value = next;
  patchState({ live: { goalCurrent: next } }, `Meta atualizada para ${next}`);
};

document.getElementById("btnToggleTopBar").onclick = () => {
  patchState({ live: { showTopBar: appState.live.showTopBar === false } });
};

document.getElementById("btnToggleCamFrame").onclick = () => {
  patchState({ live: { showWebcamFrame: appState.live.showWebcamFrame === false } });
};

document.getElementById("btnSaveLiveHud").onclick = () => {
  patchState({
    live: {
      currentGame: document.getElementById("inCurrentGame").value,
      streamTitle: document.getElementById("inStreamTitle").value,
      goalLabel: document.getElementById("inGoalLabel").value,
      goalCurrent: Number(document.getElementById("inGoalCurrent").value || 0),
      goalTarget: Number(document.getElementById("inGoalTarget").value || 100),
    },
  }, "HUD da gameplay atualizado!");
};

// Editor E-CAN
document.getElementById("btnSaveSlide").onclick = () => {
  const slides = [...(appState.ecan.slides || [])];
  slides[editingSlideIdx] = {
    id: (slides[editingSlideIdx] && slides[editingSlideIdx].id) || `ecan-${Date.now()}`,
    badge: document.getElementById("edBadge").value.trim(),
    title: document.getElementById("edTitle").value.trim(),
    subtitle: document.getElementById("edSubtitle").value.trim(),
    bullets: document.getElementById("edBullets").value.split("\n").map((l) => l.trim()).filter(Boolean),
    cta: document.getElementById("edCta").value.trim(),
    image: document.getElementById("edImage").value.trim() || "/assets/ecan/ecan_card_1.jpg",
  };
  patchState({ ecan: { slides, activeSlide: editingSlideIdx } }, "Slide do E-CAN salvo e atualizado no OBS!");
};

document.getElementById("btnAddSlide").onclick = () => {
  const slides = [...(appState.ecan.slides || [])];
  const n = slides.length + 1;
  slides.push({
    id: `ecan-${Date.now()}`,
    badge: `DESTAQUE E-CAN • 0${n}`,
    title: `NOVO DESTAQUE 0${n}`,
    subtitle: "Descreva aqui a novidade ou detalhe do E-CAN.",
    bullets: ["Ponto importante 1", "Ponto importante 2"],
    cta: "Digite !ecan no chat para saber mais",
    image: "/assets/ecan/ecan_card_1.jpg",
  });
  editingSlideIdx = slides.length - 1;
  patchState({ ecan: { slides, activeSlide: editingSlideIdx } }, "Novo slide criado!").then(() => populateSlideEditor(editingSlideIdx));
};

document.getElementById("btnDeleteSlide").onclick = () => {
  const slides = [...(appState.ecan.slides || [])];
  if (slides.length <= 1) return showToast("Mantenha pelo menos 1 slide no E-CAN");
  slides.splice(editingSlideIdx, 1);
  editingSlideIdx = Math.max(0, editingSlideIdx - 1);
  patchState({ ecan: { slides, activeSlide: editingSlideIdx } }, "Slide removido").then(() => populateSlideEditor(editingSlideIdx));
};

document.getElementById("edImageUpload").onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const res = await fetch("/api/upload-ecan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
    });
    const data = await res.json();
    if (data.ok) {
      document.getElementById("edImage").value = data.url;
      document.getElementById("btnSaveSlide").click();
      showToast("Imagem enviada e aplicada no slide!");
    } else {
      showToast(data.error || "Erro ao enviar imagem");
    }
  };
  reader.readAsDataURL(file);
};

document.getElementById("btnSaveEcanGlobal").onclick = () => {
  patchState({
    ecan: {
      qrUrl: document.getElementById("edQrUrl").value.trim(),
      qrLabel: document.getElementById("edQrLabel").value.trim(),
      rotateIntervalSec: Number(document.getElementById("edRotateSec").value || 12),
    },
  }, "QR Code e configurações do E-CAN atualizados!");
};

// Canal & Alertas
document.getElementById("btnSaveChannel").onclick = () => {
  const tickerItems = document.getElementById("chTicker").value.split("\n").map((l) => l.trim()).filter(Boolean);
  patchState({
    channel: {
      name: document.getElementById("chName").value.trim() || "VIRTOOZ",
      tagline: document.getElementById("chTagline").value.trim(),
      twitch: document.getElementById("chTwitch").value.trim(),
      youtube: document.getElementById("chYoutube").value.trim(),
      instagram: document.getElementById("chInstagram").value.trim(),
      tiktok: document.getElementById("chTiktok").value.trim(),
      discord: document.getElementById("chDiscord").value.trim(),
      livepix: document.getElementById("chLivepix").value.trim(),
      schedule: document.getElementById("chSchedule").value.trim(),
      setup: document.getElementById("chSetup").value.trim(),
    },
    live: { tickerItems },
  }, "Identidade do canal e comandos do bot atualizados!");
};

/* ============================================================================
   ABA CHAT & BOT — COMANDOS DINÂMICOS E CÓPIA DE CSS MEDIEVAL
   ============================================================================ */
function buildBotKit(s) {
  const ch = (s && s.channel) || {};
  const ecan = (s && s.ecan) || {};
  const name = ch.name || "VIRTOOZ";
  const qrUrl = ecan.qrUrl || "https://twitch.tv/virtooz";
  const twitch = ch.twitch || "twitch.tv/virtooz";
  const youtube = ch.youtube || "youtube.com/@virtooz";
  const ig = ch.instagram || "@virtooz";
  const tt = ch.tiktok || "@virtooz";
  const dc = ch.discord || "discord.gg/virtooz";
  const pix = ch.livepix || "livepix.gg/virtooz";
  const schedule = ch.schedule || "Segunda, Quarta e Sexta a partir das 20h";
  const setup = ch.setup || "PC Gamer Windows • OBS Studio + Streamvirtooz";

  const commands = [
    { trigger: "!ecan", text: `Conheça o espaço E-CAN! Escaneie o QR Code na tela ou acesse: ${qrUrl}` },
    { trigger: "!redes", text: `Siga ${name} em todas as redes → Twitch: ${twitch} | YouTube: ${youtube} | IG: ${ig} | TikTok: ${tt}` },
    { trigger: "!pix", text: `Quer fortalecer a forja e mandar mensagem ao vivo na tela? Apoie via LivePix: ${pix}` },
    { trigger: "!discord", text: `Entre na nossa Guilda do Discord para jogar junto e receber avisos de live: ${dc}` },
    { trigger: "!horario", text: `As lives do ${name} acontecem: ${schedule}. Ative as notificações para não perder!` },
    { trigger: "!setup", text: `Setup do ${name}: ${setup}` },
    { trigger: "!multistream", text: `Estamos AO VIVO na Twitch (${twitch}) e no YouTube (${youtube}) ao mesmo tempo! Assista onde preferir.` },
    { trigger: "!clip", text: `Curtiu a jogada? Na Twitch clique no ícone de Clipe; no YouTube clique em Clipe abaixo do vídeo e marque ${ig}!` },
    { trigger: "!lurk", text: `Valeu demais pelo lurk! Pode deixar a forja acesa no fundo, bom descanso e volta quando puder!` },
    { trigger: "!regras", text: `Regras da Guilda: 1) Respeito acima de tudo • 2) Sem spam ou links sem permissão • 3) Sem spoilers de jogos • 4) Divirta-se!` },
    { trigger: "!comandos", text: `Comandos disponíveis: !ecan • !redes • !pix • !discord • !horario • !setup • !clip • !lurk • !regras` },
  ];

  const timers = [
    { trigger: "TIMER 15 MIN — E-CAN", text: `Já conhece o espaço E-CAN? Confira os detalhes na tela, escaneie o QR Code ou digite !ecan no chat!` },
    { trigger: "TIMER 20 MIN — REDES", text: `Curtindo a gameplay? Deixe o like no YouTube, siga na Twitch e ative o sininho para acompanhar todas as lives do ${name}! Digite !redes` },
    { trigger: "TIMER 25 MIN — GUILDA & PIX", text: `Quer jogar com a galera ou fortalecer o canal? Entre no Discord (!discord) ou mande uma mensagem na tela pelo LivePix (!pix)!` },
  ];

  return { commands, timers };
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(successMsg);
  }
}

function renderBotKit(s) {
  const cmdBox = document.getElementById("botCommandsList");
  const timerBox = document.getElementById("botTimersList");
  if (!cmdBox || !timerBox) return;
  const { commands, timers } = buildBotKit(s);

  cmdBox.innerHTML = "";
  commands.forEach((c) => {
    const row = document.createElement("div");
    row.className = "cmd-row";
    row.innerHTML = `
      <div>
        <div class="cmd-trigger">${VirtoozSync.escapeHtml(c.trigger)}</div>
        <div class="cmd-body">${VirtoozSync.escapeHtml(c.text)}</div>
      </div>
      <button class="btn btn-ghost" style="flex:0 0 auto;">Copiar</button>
    `;
    row.querySelector("button").onclick = () => copyText(c.text, `Texto de ${c.trigger} copiado!`);
    cmdBox.appendChild(row);
  });

  timerBox.innerHTML = "";
  timers.forEach((t) => {
    const row = document.createElement("div");
    row.className = "cmd-row";
    row.innerHTML = `
      <div>
        <div class="cmd-trigger">${VirtoozSync.escapeHtml(t.trigger)}</div>
        <div class="cmd-body">${VirtoozSync.escapeHtml(t.text)}</div>
      </div>
      <button class="btn btn-ghost" style="flex:0 0 auto;">Copiar</button>
    `;
    row.querySelector("button").onclick = () => copyText(t.text, `${t.trigger} copiado!`);
    timerBox.appendChild(row);
  });
}

function buildBotExportText() {
  const { commands, timers } = buildBotKit(appState || {});
  const lines = [
    "============================================================",
    "  STREAMVIRTOOZ — KIT DE COMANDOS E TIMERS (TWITCH + YT)",
    "============================================================",
    "",
    "--- COMANDOS ---",
    ...commands.map((c) => `${c.trigger}\n  ${c.text}\n`),
    "--- TIMERS AUTOMATICOS (minimo 5 linhas no chat) ---",
    ...timers.map((t) => `[${t.trigger}]\n  ${t.text}\n`),
  ];
  return lines.join("\n");
}

document.getElementById("btnCopyAllCmds").onclick = () => {
  copyText(buildBotExportText(), "Todos os comandos e timers copiados!");
};

document.getElementById("btnDownloadCmds").onclick = () => {
  const blob = new Blob([buildBotExportText()], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Streamvirtooz_Comandos_Bot.txt";
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("Arquivo Streamvirtooz_Comandos_Bot.txt baixado!");
};

document.getElementById("btnCopySsnCss").onclick = async () => {
  const css = await fetch("/chat/social-stream-ninja-medieval.css").then((r) => r.text());
  copyText(css, "CSS Medieval (Social Stream Ninja) copiado!");
};

document.getElementById("btnCopySeCss").onclick = async () => {
  const css = await fetch("/chat/streamelements-medieval.css").then((r) => r.text());
  copyText(css, "CSS Medieval (StreamElements) copiado!");
};

document.getElementById("btnFireAlert").onclick = async () => {
  await fetch("/api/alert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: document.getElementById("alType").value,
      user: document.getElementById("alUser").value.trim(),
      message: document.getElementById("alMessage").value.trim(),
      amount: document.getElementById("alAmount").value.trim(),
    }),
  });
  showToast("Alerta disparado na tela!");
};

/* ============================================================================
   PREVIEW ESCALADO, CHECKLIST & INFO WI-FI
   ============================================================================ */
let previewsLoaded = false;
function loadPreviews() {
  if (previewsLoaded) return;
  previewsLoaded = true;
  document.querySelectorAll("#previewGrid iframe").forEach((fr) => {
    fr.src = fr.dataset.src;
  });
}

function scalePreviews() {
  document.querySelectorAll(".preview-frame-wrap").forEach((wrap) => {
    const fr = wrap.querySelector("iframe");
    if (!fr) return;
    const scale = wrap.clientWidth / 1920;
    fr.style.transform = `scale(${scale})`;
  });
}
window.addEventListener("resize", scalePreviews);

function initChecklist() {
  const box = document.getElementById("checklistContainer");
  const saved = JSON.parse(localStorage.getItem("virtooz_checklist") || "{}");
  box.innerHTML = "";
  PRELIVE_CHECKS.forEach((text, i) => {
    const label = document.createElement("label");
    label.className = `check-item ${saved[i] ? "done" : ""}`;
    label.innerHTML = `<input type="checkbox" ${saved[i] ? "checked" : ""} /><span>${text}</span>`;
    const cb = label.querySelector("input");
    cb.onchange = () => {
      saved[i] = cb.checked;
      label.classList.toggle("done", cb.checked);
      localStorage.setItem("virtooz_checklist", JSON.stringify(saved));
    };
    box.appendChild(label);
  });
}

async function loadNetworkInfo() {
  try {
    const res = await fetch("/api/info");
    const info = await res.json();
    const urls = (info.lanIps || []).map((ip) => `http://${ip}:${info.port}/panel/`);
    document.getElementById("lanInfo").innerHTML = urls.length
      ? `CONTROLE PELO CELULAR OU TABLET NO WI-FI: abra <strong>${urls.join("</strong> ou <strong>")}</strong> no navegador.`
      : `Painel rodando em <strong>http://localhost:${info.port}/panel/</strong>.`;
  } catch {}
}

// Loop de atualização dos relógios no painel
setInterval(() => {
  if (!appState || !appState.timer) return;
  document.getElementById("panelStartTimer").textContent = VirtoozSync.formatMMSS(VirtoozSync.computeRemaining(appState.timer));
  document.getElementById("panelBrbTimer").textContent = VirtoozSync.formatMMSS(VirtoozSync.computeRemaining(appState.timer, "brb"));
}, 250);

renderSceneDeck();
initChecklist();
loadNetworkInfo();
VirtoozSync.onState(syncFormFromState);
