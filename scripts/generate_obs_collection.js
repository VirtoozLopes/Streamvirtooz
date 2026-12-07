#!/usr/bin/env node
/**
 * Streamvirtooz — Gerador & Instalador Portátil de Coleção de Cenas do OBS Studio (Windows)
 *
 * Uso:
 *   node scripts/generate_obs_collection.js            -> Gera obs/Streamvirtooz.json adaptado à pasta atual
 *   node scripts/generate_obs_collection.js --install  -> Gera e instala direto na pasta de cenas do OBS (%APPDATA%\obs-studio\basic\scenes)
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const OBS_OUT = path.join(ROOT, "obs", "Streamvirtooz.json");
const BASE_URL = "http://localhost:3456";

function toObsPath(p) {
  return p.replace(/\\/g, "/");
}

function uuid() {
  return crypto.randomUUID();
}

function makeBrowserSource(name, urlPath, { shutdownWhenHidden = false, width = 1920, height = 1080, customCss = null, isFullUrl = false } = {}) {
  return {
    prev_ver: 503316480,
    name,
    uuid: uuid(),
    id: "browser_source",
    versioned_id: "browser_source",
    settings: {
      url: isFullUrl ? urlPath : `${BASE_URL}${urlPath}`,
      width,
      height,
      fps_custom: true,
      fps: 60,
      reroute_audio: false,
      restart_when_active: false,
      shutdown: shutdownWhenHidden,
      css: customCss || "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }",
    },
    mixers: 255,
    sync: 0,
    flags: 0,
    volume: 1.0,
    balance: 0.5,
    enabled: true,
    muted: false,
    "push-to-mute": false,
    "push-to-mute-delay": 0,
    "push-to-talk": false,
    "push-to-talk-delay": 0,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {},
  };
}

function makeSceneItem(sourceName, sourceUuid, id, { x = 0, y = 0, w = 1920, h = 1080, boundsType = 2, visible = true, locked = false } = {}) {
  return {
    name: sourceName,
    source_uuid: sourceUuid,
    visible,
    locked,
    rot: 0.0,
    scale_ref: { x: 1920.0, y: 1080.0 },
    align: 5,
    bounds_type: boundsType, // 2 = OBS_BOUNDS_SCALE_INNER (encaixa perfeitamente na moldura 16:9!)
    bounds_align: 0,
    bounds_crop: false,
    crop_left: 0,
    crop_top: 0,
    crop_right: 0,
    crop_bottom: 0,
    id,
    group_item_backup: false,
    pos: { x, y },
    pos_rel: { x: 0.0, y: 0.0 },
    scale: { x: 1.0, y: 1.0 },
    scale_rel: { x: 1.0, y: 1.0 },
    bounds: { x: w, y: h },
    bounds_rel: { x: 0.0, y: 0.0 },
    scale_filter: "disable",
    blend_method: "default",
    blend_type: "normal",
    show_transition: { duration: 0 },
    hide_transition: { duration: 0 },
    private_settings: {},
  };
}

function buildCollection() {
  const stingerMainPath = toObsPath(path.join(ROOT, "assets", "transitions", "virtooz_stinger_main.webm"));
  const stingerEcanPath = toObsPath(path.join(ROOT, "assets", "transitions", "virtooz_stinger_ecan.webm"));
  const ssnCssPath = path.join(ROOT, "chat", "social-stream-ninja-medieval.css");
  const medievalChatCss = fs.existsSync(ssnCssPath) ? fs.readFileSync(ssnCssPath, "utf-8") : null;

  // Fontes compartilhadas (reaproveitadas entre cenas sem duplicar recursos)
  const srcStarting = makeBrowserSource("Overlay - Começando em Breve", "/overlays/starting-soon.html", { shutdownWhenHidden: true });
  const srcJustChat = makeBrowserSource("Overlay - Bate-Papo", "/overlays/just-chatting.html");
  const srcGameplayHud = makeBrowserSource("Overlay - HUD Gameplay", "/overlays/gameplay-hud.html");
  const srcEcanScene = makeBrowserSource("Overlay - Destaque E-CAN", "/overlays/ecan-showcase.html");
  const srcBrb = makeBrowserSource("Overlay - Já Voltamos", "/overlays/brb.html", { shutdownWhenHidden: true });
  const srcEnding = makeBrowserSource("Overlay - Encerramento", "/overlays/ending.html", { shutdownWhenHidden: true });
  const srcPrivacy = makeBrowserSource("Overlay - Privacidade (Pânico)", "/overlays/privacy.html");
  const srcEcanPopup = makeBrowserSource("Global - Card Pop-up E-CAN", "/overlays/ecan-popup.html");
  const srcAlerts = makeBrowserSource("Global - Tarjas e Alertas", "/overlays/alerts-lowerthird.html");
  // Chat Unificado (já vem com o CSS Medieval embutido — basta colar a URL do Social Stream Ninja!)
  const srcUnifiedChat = makeBrowserSource("Chat Unificado (Social Stream / SE)", "/overlays/chat-preview.html", {
    width: 476,
    height: 540,
    customCss: medievalChatCss,
  });

  // Webcam (Windows DirectShow — o usuário só escolhe a câmera na lista na 1ª vez!)
  const srcWebcam = {
    prev_ver: 503316480,
    name: "Webcam Virtooz",
    uuid: uuid(),
    id: "dshow_input",
    versioned_id: "dshow_input",
    settings: {
      res_type: 0,
      video_format: 0,
      color_space: "default",
      color_range: "default",
    },
    mixers: 0,
    sync: 0,
    flags: 0,
    volume: 1.0,
    balance: 0.5,
    enabled: true,
    muted: true,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {},
  };

  // Captura de Jogo (Windows — modo automático para qualquer jogo em tela cheia)
  const srcGameCapture = {
    prev_ver: 503316480,
    name: "Captura de Jogo (Automática)",
    uuid: uuid(),
    id: "game_capture",
    versioned_id: "game_capture",
    settings: {
      capture_mode: "any_fullscreen",
      allow_transparency: false,
      force_scaling: false,
      capture_cursor: true,
      anti_cheat_hook: true,
    },
    mixers: 0,
    sync: 0,
    flags: 0,
    volume: 1.0,
    balance: 0.5,
    enabled: true,
    muted: false,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {},
  };

  // Captura de Tela (Fallback para jogos em modo janela sem borda)
  const srcDisplayCapture = {
    prev_ver: 503316480,
    name: "Captura de Tela (Reserva)",
    uuid: uuid(),
    id: "monitor_capture",
    versioned_id: "monitor_capture",
    settings: {
      capture_cursor: true,
    },
    mixers: 0,
    sync: 0,
    flags: 0,
    volume: 1.0,
    balance: 0.5,
    enabled: true,
    muted: false,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {},
  };

  // Microfone com cadeia de filtros profissionais pré-configurada (RNNoise + Gate + Compressor + Limiter)
  const srcMic = {
    prev_ver: 503316480,
    name: "Microfone Virtooz",
    uuid: uuid(),
    id: "wasapi_input_capture",
    versioned_id: "wasapi_input_capture",
    settings: {
      device_id: "default",
    },
    mixers: 255,
    sync: 0,
    flags: 0,
    volume: 1.0,
    balance: 0.5,
    enabled: true,
    muted: false,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    filters: [
      {
        prev_ver: 503316480,
        name: "1. Supressão de Ruído (IA RNNoise)",
        uuid: uuid(),
        id: "noise_suppress_filter_v2",
        versioned_id: "noise_suppress_filter_v2",
        settings: { method: "rnnoise" },
        enabled: true,
      },
      {
        prev_ver: 503316480,
        name: "2. Noise Gate (Corta Silêncio)",
        uuid: uuid(),
        id: "noise_gate_filter",
        versioned_id: "noise_gate_filter",
        settings: {
          open_threshold: -32.0,
          close_threshold: -38.0,
          attack_time: 20,
          hold_time: 180,
          release_time: 150,
        },
        enabled: true,
      },
      {
        prev_ver: 503316480,
        name: "3. Compressor (Voz Firme)",
        uuid: uuid(),
        id: "compressor_filter",
        versioned_id: "compressor_filter",
        settings: {
          ratio: 4.0,
          threshold: -18.0,
          attack_time: 6,
          release_time: 60,
          output_gain: 3.0,
        },
        enabled: true,
      },
      {
        prev_ver: 503316480,
        name: "4. Limitador (Anti-Estouro)",
        uuid: uuid(),
        id: "limiter_filter",
        versioned_id: "limiter_filter",
        settings: {
          threshold: -2.0,
          release_time: 60,
        },
        enabled: true,
      },
    ],
    private_settings: {},
  };

  // Áudio do Desktop / Jogo (Faixa 1 + 2 para separar VOD se quiser depois)
  const srcDesktopAudio = {
    prev_ver: 503316480,
    name: "Áudio do Jogo / PC",
    uuid: uuid(),
    id: "wasapi_output_capture",
    versioned_id: "wasapi_output_capture",
    settings: {
      device_id: "default",
    },
    mixers: 255,
    sync: 0,
    flags: 0,
    volume: 0.75,
    balance: 0.5,
    enabled: true,
    muted: false,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {},
  };

  function makeScene(name, items, extraPrivate = {}) {
    return {
      prev_ver: 503316480,
      name,
      uuid: uuid(),
      id: "scene",
      versioned_id: "scene",
      settings: {
        id_counter: items.length + 1,
        custom_size: false,
        items,
      },
      mixers: 0,
      sync: 0,
      flags: 0,
      volume: 1.0,
      balance: 0.5,
      enabled: true,
      muted: false,
      hotkeys: {},
      deinterlace_mode: 0,
      deinterlace_field_order: 0,
      monitoring_type: 0,
      private_settings: extraPrivate,
    };
  }

  // Montagem das 7 Cenas (ordem de items = de baixo para cima no OBS!)
  const scene01 = makeScene("01 - Começando em Breve", [
    makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
    makeSceneItem(srcStarting.name, srcStarting.uuid, 2, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    makeSceneItem(srcAlerts.name, srcAlerts.uuid, 3, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
  ]);

  const scene02 = makeScene("02 - Bate-Papo (Just Chatting)", [
    makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
    makeSceneItem(srcMic.name, srcMic.uuid, 2, { boundsType: 0 }),
    // Webcam atrás do overlay, encaixada EXATAMENTE na janela 1280x720 (left:56, top:126)
    makeSceneItem(srcWebcam.name, srcWebcam.uuid, 3, { x: 56, y: 126, w: 1280, h: 720, boundsType: 2 }),
    makeSceneItem(srcJustChat.name, srcJustChat.uuid, 4, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    // Chat Unificado posicionado exatamente na caixa lateral direita do Bate-Papo
    makeSceneItem(srcUnifiedChat.name, srcUnifiedChat.uuid, 5, { x: 1378, y: 204, w: 476, h: 540, boundsType: 2 }),
    makeSceneItem(srcEcanPopup.name, srcEcanPopup.uuid, 6, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    makeSceneItem(srcAlerts.name, srcAlerts.uuid, 7, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
  ]);

  const scene03 = makeScene("03 - Gameplay", [
    makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
    makeSceneItem(srcMic.name, srcMic.uuid, 2, { boundsType: 0 }),
    makeSceneItem(srcDisplayCapture.name, srcDisplayCapture.uuid, 3, { x: 0, y: 0, w: 1920, h: 1080, visible: false }),
    makeSceneItem(srcGameCapture.name, srcGameCapture.uuid, 4, { x: 0, y: 0, w: 1920, h: 1080 }),
    // Webcam atrás do HUD, encaixada EXATAMENTE na moldura (left:36, top:822, 384x216)
    makeSceneItem(srcWebcam.name, srcWebcam.uuid, 5, { x: 36, y: 822, w: 384, h: 216, boundsType: 2 }),
    makeSceneItem(srcGameplayHud.name, srcGameplayHud.uuid, 6, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    // Chat opcional sobre a gameplay (oculto por padrão — basta clicar no olho no OBS para ligar!)
    makeSceneItem(srcUnifiedChat.name, srcUnifiedChat.uuid, 7, { x: 1476, y: 92, w: 408, h: 460, boundsType: 2, visible: false }),
    makeSceneItem(srcEcanPopup.name, srcEcanPopup.uuid, 8, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    makeSceneItem(srcAlerts.name, srcAlerts.uuid, 9, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
  ]);

  const scene04 = makeScene(
    "04 - Destaque E-CAN",
    [
      makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
      makeSceneItem(srcMic.name, srcMic.uuid, 2, { boundsType: 0 }),
      // Webcam atrás na janela PiP (left:1472, top:756, 384x216)
      makeSceneItem(srcWebcam.name, srcWebcam.uuid, 3, { x: 1472, y: 756, w: 384, h: 216, boundsType: 2 }),
      makeSceneItem(srcEcanScene.name, srcEcanScene.uuid, 4, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
      makeSceneItem(srcAlerts.name, srcAlerts.uuid, 5, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    ],
    {
      transition: "Transição E-CAN (Stinger)",
      transition_duration: 1400,
    }
  );

  const scene05 = makeScene("05 - Já Voltamos (BRB)", [
    makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
    makeSceneItem(srcBrb.name, srcBrb.uuid, 2, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
    makeSceneItem(srcAlerts.name, srcAlerts.uuid, 3, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
  ]);

  const scene06 = makeScene("06 - Encerramento", [
    makeSceneItem(srcDesktopAudio.name, srcDesktopAudio.uuid, 1, { boundsType: 0 }),
    makeSceneItem(srcEnding.name, srcEnding.uuid, 2, { x: 0, y: 0, w: 1920, h: 1080, locked: true }),
  ]);

  const scene99 = makeScene(
    "99 - PRIVACIDADE (Pânico)",
    [makeSceneItem(srcPrivacy.name, srcPrivacy.uuid, 1, { x: 0, y: 0, w: 1920, h: 1080, locked: true })],
    {
      transition: "Corte",
      transition_duration: 0,
    }
  );

  const allScenes = [scene01, scene02, scene03, scene04, scene05, scene06, scene99];

  return {
    name: "Streamvirtooz",
    current_scene: scene01.name,
    current_program_scene: scene01.name,
    current_transition: "Transição Virtooz (Stinger)",
    transition_duration: 1500,
    scene_order: allScenes.map((s) => ({ name: s.name })),
    sources: [
      srcStarting,
      srcJustChat,
      srcGameplayHud,
      srcEcanScene,
      srcBrb,
      srcEnding,
      srcPrivacy,
      srcEcanPopup,
      srcAlerts,
      srcUnifiedChat,
      srcWebcam,
      srcGameCapture,
      srcDisplayCapture,
      srcMic,
      srcDesktopAudio,
      ...allScenes,
    ],
    transitions: [
      {
        id: "obs_stinger_transition",
        name: "Transição Virtooz (Stinger)",
        settings: {
          path: stingerMainPath,
          tp_type: 0, // 0 = Tempo em milissegundos
          transition_point: 750,
          audio_monitoring_type: 0,
          audio_fade_style: 0,
        },
      },
      {
        id: "obs_stinger_transition",
        name: "Transição E-CAN (Stinger)",
        settings: {
          path: stingerEcanPath,
          tp_type: 0,
          transition_point: 700,
          audio_monitoring_type: 0,
          audio_fade_style: 0,
        },
      },
      {
        id: "cut_transition",
        name: "Corte",
        settings: {},
      },
      {
        id: "fade_transition",
        name: "Esmaecer",
        settings: {},
      },
    ],
    groups: [],
    quick_transitions: [
      { name: "Transição Virtooz (Stinger)", duration: 1500, hotkeys: [], id: 1, fade_to_black: false },
      { name: "Transição E-CAN (Stinger)", duration: 1400, hotkeys: [], id: 2, fade_to_black: false },
      { name: "Corte", duration: 0, hotkeys: [], id: 3, fade_to_black: false },
    ],
    modules: {
      "scripts-tool": [],
      "output-timer": {
        streamTimerHours: 0,
        streamTimerMinutes: 0,
        streamTimerSeconds: 30,
        recordTimerHours: 0,
        recordTimerMinutes: 0,
        recordTimerSeconds: 30,
        autoStartStreamTimer: false,
        autoStartRecordTimer: false,
        pauseRecordTimer: true,
      },
      "auto-scene-switcher": {
        interval: 300,
        non_matching_scene: "",
        switch_if_not_matching: false,
        active: false,
        switches: [],
      },
    },
  };
}

function main() {
  const collection = buildCollection();
  fs.mkdirSync(path.dirname(OBS_OUT), { recursive: true });
  fs.writeFileSync(OBS_OUT, JSON.stringify(collection, null, 2), "utf-8");
  console.log(`[OK] Coleção OBS gerada com caminhos deste PC:\n     ${OBS_OUT}`);

  if (process.argv.includes("--install")) {
    const appData = process.env.APPDATA;
    if (!appData) {
      console.log("[INFO] Variável APPDATA não encontrada (ambiente não-Windows).");
      console.log("       No Windows, basta importar o arquivo acima no OBS em: Coleção de Cenas → Importar.");
      return;
    }
    const obsScenesDir = path.join(appData, "obs-studio", "basic", "scenes");
    if (!fs.existsSync(obsScenesDir)) {
      console.log(`[AVISO] Pasta do OBS não encontrada em ${obsScenesDir}.`);
      console.log("        Abra o OBS Studio pelo menos uma vez ou importe manualmente: Coleção de Cenas → Importar → obs/Streamvirtooz.json");
      return;
    }
    const target = path.join(obsScenesDir, "Streamvirtooz.json");
    if (fs.existsSync(target)) {
      const backup = path.join(obsScenesDir, `Streamvirtooz_backup_${Date.now()}.json`);
      fs.copyFileSync(target, backup);
      console.log(`[OK] Backup da coleção anterior salvo em:\n     ${backup}`);
    }
    fs.copyFileSync(OBS_OUT, target);
    console.log(`[SUCESSO] Coleção 'Streamvirtooz' instalada direto no OBS!\n          ${target}`);
    console.log("          Agora abra (ou reinicie) o OBS e selecione: Coleção de Cenas → Streamvirtooz.");
  }
}

main();
