#!/usr/bin/env node
/**
 * Streamvirtooz — Servidor Local Portátil (ZERO dependências externas!)
 * Serve os overlays do OBS e o Painel de Direção na porta 3456 (acessível também via celular/tablet na rede Wi-Fi).
 * Sincroniza tudo em tempo real via Server-Sent Events (SSE) e salva alterações em config.json.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = Number(process.env.PORT || 3456);
const ROOT = __dirname;
const CONFIG_PATH = path.join(ROOT, "config.json");
const ECAN_DIR = path.join(ROOT, "assets", "ecan");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

let state = loadConfig();
const sseClients = new Set();

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
  } catch (err) {
    console.error("[ERRO] Falha ao ler config.json:", err.message);
    process.exit(1);
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(state, null, 2), "utf-8");
  } catch (err) {
    console.error("[ERRO] Falha ao salvar config.json:", err.message);
  }
}

function deepMerge(target, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out = { ...target };
  for (const key of Object.keys(patch)) {
    const val = patch[key];
    if (val && typeof val === "object" && !Array.isArray(val) && target[key] && typeof target[key] === "object" && !Array.isArray(target[key])) {
      out[key] = deepMerge(target[key], val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function broadcast(eventName = "state", payload = state) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function readBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Arquivo excede o limite de 15MB"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(obj));
}

function safePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  const full = path.join(ROOT, normalized);
  if (!full.startsWith(ROOT)) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // Redireciona raiz para o Painel de Direção
  if (pathname === "/" || pathname === "/panel") {
    res.writeHead(302, { Location: "/panel/index.html" });
    res.end();
    return;
  }

  // SSE stream para atualização instantânea dos overlays e múltiplos painéis
  if (pathname === "/api/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });
    res.write(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);
    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
    return;
  }

  // GET estado atual
  if (pathname === "/api/state" && req.method === "GET") {
    return sendJson(res, 200, state);
  }

  // GET informações de rede (para abrir o painel no celular/tablet do operador)
  if (pathname === "/api/info" && req.method === "GET") {
    return sendJson(res, 200, {
      port: PORT,
      lanIps: getLanAddresses(),
      rootDir: ROOT,
      clientsConnected: sseClients.size,
    });
  }

  // POST atualização parcial de estado
  if (pathname === "/api/state" && req.method === "POST") {
    try {
      const raw = await readBody(req);
      const patch = JSON.parse(raw || "{}");
      state = deepMerge(state, patch);
      saveConfig();
      broadcast("state", state);
      return sendJson(res, 200, { ok: true, state });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // POST disparar alerta animado
  if (pathname === "/api/alert" && req.method === "POST") {
    try {
      const raw = await readBody(req);
      const data = JSON.parse(raw || "{}");
      state.alert = {
        id: Date.now(),
        type: data.type || "follow",
        user: data.user || "Viewer",
        message: data.message || "acabou de chegar na live!",
        amount: data.amount || "",
      };
      saveConfig();
      broadcast("alert", state.alert);
      broadcast("state", state);
      return sendJson(res, 200, { ok: true, alert: state.alert });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // POST upload de imagem do E-CAN em base64 direto pelo Painel (salva em assets/ecan/)
  if (pathname === "/api/upload-ecan" && req.method === "POST") {
    try {
      const raw = await readBody(req);
      const { filename, dataUrl } = JSON.parse(raw || "{}");
      const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i.exec(dataUrl || "");
      if (!match) {
        return sendJson(res, 400, { ok: false, error: "Formato de imagem inválido (use PNG, JPG, WEBP ou GIF)" });
      }
      const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
      const safeBase = (filename || "ecan_custom")
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 40);
      const outName = `${safeBase}_${Date.now()}.${ext}`;
      fs.mkdirSync(ECAN_DIR, { recursive: true });
      fs.writeFileSync(path.join(ECAN_DIR, outName), Buffer.from(match[2], "base64"));
      const publicUrl = `/assets/ecan/${outName}`;
      return sendJson(res, 200, { ok: true, url: publicUrl });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // GET listar imagens disponíveis na pasta assets/ecan
  if (pathname === "/api/ecan-images" && req.method === "GET") {
    try {
      fs.mkdirSync(ECAN_DIR, { recursive: true });
      const files = fs
        .readdirSync(ECAN_DIR)
        .filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f))
        .map((f) => `/assets/ecan/${f}`);
      return sendJson(res, 200, { ok: true, images: files });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // Servir arquivos estáticos (overlays, assets, painel)
  let filePath = safePath(pathname);
  if (!filePath) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Arquivo não encontrado: " + pathname);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control": ext === ".html" || ext === ".js" || ext === ".css" ? "no-cache" : "public, max-age=3600",
    "Access-Control-Allow-Origin": "*",
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "0.0.0.0", () => {
  const ips = getLanAddresses();
  console.log("============================================================");
  console.log("  STREAMVIRTOOZ — SERVIDOR DE OVERLAYS E PAINEL DE DIREÇÃO");
  console.log("============================================================");
  console.log(`  Painel (neste PC):   http://localhost:${PORT}/panel/`);
  for (const ip of ips) {
    console.log(`  Painel (Wi-Fi/Cel):  http://${ip}:${PORT}/panel/`);
  }
  console.log(`  Overlays OBS Base:   http://localhost:${PORT}/overlays/`);
  console.log("============================================================");
  console.log("  Mantenha esta janela aberta durante a live.");
  console.log("  Para encerrar, feche a janela ou pressione Ctrl+C.");
});
