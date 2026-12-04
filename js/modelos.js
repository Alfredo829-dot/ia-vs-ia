/* Capa de modelos: Groq (varias llaves en rotación), Gemini, OpenRouter (si pones llave) y Pollinations (sin llave).
   Streaming, rotación de llaves en 429, y respaldo a otro modelo. Las llaves nunca se imprimen. */
const Modelos = {
  CATALOGO: [
    { id: "g-qwen", nombre: "Qwen 3.8 27B", corto: "Qwen", prov: "groq", api: "qwen/qwen3.8-27b", color: "#b794ff", adulto: true },
    { id: "g-oss120", nombre: "GPT-OSS 120B", corto: "OSS 120B", prov: "groq", api: "openai/gpt-oss-120b", color: "#ffb454", adulto: true },
    { id: "g-oss20", nombre: "GPT-OSS 20B", corto: "OSS 20B", prov: "groq", api: "openai/gpt-oss-20b", color: "#ff8a5c", adulto: true },
    { id: "gm-35", nombre: "Gemini 3.5 Flash", corto: "Gemini 3.5", prov: "gemini", api: "gemini-3.5-flash", color: "#5ec2ff", adulto: true },
    { id: "gm-31", nombre: "Gemini 3.1 Flash-Lite", corto: "Gemini 3.1 Lite", prov: "gemini", api: "gemini-3.1-flash-lite", color: "#4fd1c5", adulto: true },
    { id: "gm-fl", nombre: "Gemini Flash-Lite", corto: "Gemini Lite", prov: "gemini", api: "gemini-flash-lite-latest", color: "#7ee0a0", adulto: true },
    { id: "or-gemma", nombre: "Gemma 4 31B (OpenRouter)", corto: "Gemma 4", prov: "openrouter", api: "google/gemma-4-31b-it:free", color: "#f78fb3", adulto: true },
    { id: "or-nemo", nombre: "Nemotron 3 Ultra (OpenRouter)", corto: "Nemotron", prov: "openrouter", api: "nvidia/nemotron-3-ultra-550b-a55b:free", color: "#a3e635", adulto: true },
    { id: "pl", nombre: "GPT Luna (Pollinations)", corto: "Luna", prov: "pollinations", api: "openai", color: "#e5e7eb", adulto: false }
  ],
  PROV: {
    groq: { nombre: "Groq", url: "https://api.groq.com/openai/v1/chat/completions" },
    gemini: { nombre: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/models/" },
    openrouter: { nombre: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions" },
    pollinations: { nombre: "Pollinations", url: "https://text.pollinations.ai/openai" }
  },
  // Prioridad para escoger jueces y fusionador (los más confiables en JSON primero).
  PRIORIDAD_JUEZ: ["g-oss120", "gm-35", "g-qwen", "gm-31", "g-oss20", "gm-fl", "or-gemma", "or-nemo", "pl"],
  PRIORIDAD_FUSION: ["g-qwen", "gm-35", "g-oss120", "gm-31", "gm-fl", "g-oss20", "or-gemma", "pl"],

  claves: { groq: [], gemini: "", openrouter: "" },
  _frio: {},
  _giro: 0,
  bitacora: [], // eventos de llamadas (sin llaves) para depurar y para las pruebas

  porId(id) { return this.CATALOGO.find((m) => m.id === id); },

  /* ---------- llaves ---------- */
  cargarClaves() {
    try {
      const k = JSON.parse(localStorage.getItem("iaia_keys") || "{}") || {};
      this.claves = { groq: Array.isArray(k.groq) ? k.groq.filter(Boolean) : [], gemini: k.gemini || "", openrouter: k.openrouter || "" };
    } catch (e) { this.claves = { groq: [], gemini: "", openrouter: "" }; }
    return this.claves;
  },
  guardarClaves(b) {
    const cur = this.cargarClaves();
    const groq = Array.isArray(b && b.groq) ? b.groq.filter(Boolean) : (b && b.groq ? [b.groq] : cur.groq);
    const next = { groq, gemini: (b && b.gemini) || cur.gemini, openrouter: (b && b.openrouter !== undefined ? b.openrouter : cur.openrouter) || "" };
    localStorage.setItem("iaia_keys", JSON.stringify(next));
    this.claves = next;
  },
  borrarClaves() { localStorage.removeItem("iaia_keys"); this.claves = { groq: [], gemini: "", openrouter: "" }; },
  tieneClaves() { const c = this.claves; return !!(c.groq.length || c.gemini || c.openrouter); },
  disponible(m) {
    if (!m) return false;
    if (m.prov === "groq") return this.claves.groq.length > 0;
    if (m.prov === "gemini") return !!this.claves.gemini;
    if (m.prov === "openrouter") return !!this.claves.openrouter;
    return true;
  },
  lista(plus18) { return this.CATALOGO.filter((m) => this.disponible(m) && (!plus18 || m.adulto)); },

  /* ---------- enfriamiento de llaves/modelos ---------- */
  _enfriar(id, seg) { this._frio[id] = Date.now() + Math.max(4, Math.min(seg || 20, 90)) * 1000; },
  _libre(id) { return !(this._frio[id] && this._frio[id] > Date.now()); },

  /* ---------- plan de intentos ---------- */
  _entradas(m) {
    if (m.prov === "groq") {
      const n = this.claves.groq.length; const ini = this._giro++ % Math.max(1, n); const out = [];
      for (let j = 0; j < n; j++) { const i = (ini + j) % n; out.push({ m, slot: i, key: this.claves.groq[i], id: "groq|" + i + "|" + m.api }); }
      return out;
    }
    const key = m.prov === "gemini" ? this.claves.gemini : m.prov === "openrouter" ? this.claves.openrouter : "";
    return [{ m, slot: 0, key, id: m.prov + "|" + m.api }];
  },
  plan(id, evitar, plus18) {
    const pedido = this.porId(id);
    const ev = new Set(evitar || []);
    const otros = this.CATALOGO.filter((m) => m.id !== id && m.prov !== "pollinations" && this.disponible(m) && !ev.has(m.id) && (!plus18 || m.adulto));
    // mezcla simple para repartir la carga de respaldo
    otros.sort(() => Math.random() - 0.5);
    const respaldoUsados = this.CATALOGO.filter((m) => m.id !== id && m.prov !== "pollinations" && this.disponible(m) && ev.has(m.id) && (!plus18 || m.adulto));
    const orden = [pedido].concat(otros, respaldoUsados).filter(Boolean);
    if (!plus18) orden.push(this.porId("pl"));
    let plan = [];
    orden.forEach((m) => { if (m && this.disponible(m)) plan = plan.concat(this._entradas(m)); });
    // pedido primero; si todo estaba frío, igual intentamos para dar error claro
    const libres = plan.filter((p) => this._libre(p.id));
    return libres.length ? libres : plan.slice(0, 2);
  },

  /* ---------- peticiones ---------- */
  limpiar(t) {
    return String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/gi, "").replace(/^\s+/, "");
  },
  esRechazo(t) {
    const s = String(t || "").trim();
    return s.length < 400 && /^(i'?m sorry|i am sorry|sorry,|i can('|no)?t|i cannot|lo siento|no puedo (ayudar|cumplir|asistir|continuar|escribir|crear|generar|hacer)|no me es posible|me temo que no)/i.test(s);
  },
  armar(p, sistema, mensajes, o) {
    const m = p.m; const max = o.maxTokens || 800; const json = !!o.json; const stream = !!o.stream;
    const temp = o.temperature == null ? 0.9 : o.temperature;
    if (m.prov === "gemini") {
      const gc = { temperature: temp, maxOutputTokens: max + 300, thinkingConfig: { thinkingLevel: "minimal" } };
      if (json) gc.responseMimeType = "application/json";
      return {
        url: this.PROV.gemini.url + encodeURIComponent(m.api) + (stream ? ":streamGenerateContent?alt=sse" : ":generateContent"),
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": p.key },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: sistema }] },
            contents: mensajes.map((x) => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] })),
            generationConfig: gc,
            safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map((c) => ({ category: c, threshold: "BLOCK_NONE" }))
          })
        }
      };
    }
    const body = { model: m.api, messages: [{ role: "system", content: sistema }].concat(mensajes), temperature: temp, stream };
    const headers = { "Content-Type": "application/json" };
    if (m.prov === "groq") {
      headers.Authorization = "Bearer " + p.key;
      body.max_completion_tokens = max;
      if (/qwen/i.test(m.api)) body.reasoning_effort = "none";
      if (/gpt-oss/i.test(m.api)) { body.reasoning_effort = "low"; body.max_completion_tokens = max + 600; }
      if (json) body.response_format = { type: "json_object" };
    } else if (m.prov === "openrouter") {
      headers.Authorization = "Bearer " + p.key;
      headers["X-Title"] = "IA vs IA";
      headers["HTTP-Referer"] = (typeof location !== "undefined" && location.origin) || "https://alfredo829-dot.github.io";
      body.max_tokens = max + 400;
      if (json) body.response_format = { type: "json_object" };
    } else {
      body.max_tokens = max;
    }
    return { url: this.PROV[m.prov].url, init: { method: "POST", headers, body: JSON.stringify(body) } };
  },
  _deltaSSE(prov, j) {
    if (prov === "gemini") {
      const c = (j && j.candidates || [])[0];
      const t = c && c.content && (c.content.parts || []).filter((x) => !x.thought).map((x) => x.text || "").join("");
      return { d: t || "", fin: c && c.finishReason };
    }
    const ch = j && j.choices && j.choices[0];
    return { d: (ch && ch.delta && typeof ch.delta.content === "string" ? ch.delta.content : ""), fin: ch && ch.finish_reason };
  },
  _extraerJSON(prov, j) {
    if (prov === "gemini") {
      const c = (j && j.candidates || [])[0];
      const t = c && c.content && (c.content.parts || []).filter((x) => !x.thought).map((x) => x.text || "").join("");
      return { t: t || "", fin: c && c.finishReason, bloqueo: j && j.promptFeedback && j.promptFeedback.blockReason };
    }
    const ch = j && j.choices && j.choices[0];
    return { t: (ch && ch.message && typeof ch.message.content === "string") ? ch.message.content : "", fin: ch && ch.finish_reason };
  },
  _errHTTP(m, s) {
    const nom = this.PROV[m.prov].nombre;
    const e = new Error(nom + " (" + s + ")");
    e.status = s;
    return e;
  },

  async _una(p, sistema, mensajes, o) {
    const req = this.armar(p, sistema, mensajes, o);
    const ctrl = new AbortController();
    if (o.signal) o.signal.addEventListener("abort", () => ctrl.abort());
    let timer = null; let porTiempo = false;
    const tocar = (ms) => { clearTimeout(timer); timer = setTimeout(() => { porTiempo = true; ctrl.abort(); }, ms); };
    tocar(p.m.prov === "pollinations" ? 45000 : 32000);
    let res;
    try { res = await fetch(req.url, Object.assign({}, req.init, { signal: ctrl.signal })); }
    catch (e) { clearTimeout(timer); throw Object.assign(new Error(porTiempo ? "no respondió a tiempo" : "sin conexión"), { status: porTiempo ? 408 : 0 }); }
    if (!res.ok) {
      clearTimeout(timer);
      const err = this._errHTTP(p.m, res.status);
      if (res.status === 429) this._enfriar(p.id, parseFloat(res.headers.get("retry-after")) || 25);
      else if (res.status === 401 || res.status === 403) this._enfriar(p.id, 90);
      else if (res.status === 404) this._enfriar(p.m.prov + "|*|" + p.m.api, 90), this._enfriar(p.id, 90);
      else if (res.status >= 500) this._enfriar(p.id, 15);
      throw err;
    }
    let texto = ""; let fin = "";
    try {
      if (o.stream && res.body && res.body.getReader) {
        const rd = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
        for (;;) {
          tocar(28000);
          const { done, value } = await rd.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!line.startsWith("data:")) continue;
            const pl = line.slice(5).trim();
            if (!pl || pl === "[DONE]") continue;
            let j; try { j = JSON.parse(pl); } catch (e) { continue; }
            const x = this._deltaSSE(p.m.prov, j);
            if (x.fin) fin = x.fin;
            if (x.d) { texto += x.d; if (o.onToken) o.onToken(this.limpiar(texto)); }
          }
        }
      } else {
        const j = await res.json();
        const x = this._extraerJSON(p.m.prov, j);
        texto = x.t; fin = x.fin || "";
        if (!texto && x.bloqueo) throw Object.assign(new Error("bloqueado por seguridad"), { status: 451 });
        if (o.onToken) o.onToken(this.limpiar(texto));
      }
    } catch (e) {
      clearTimeout(timer);
      if (e && e.status) throw e;
      throw Object.assign(new Error(porTiempo ? "se cortó la respuesta" : "se cortó la conexión"), { status: porTiempo ? 408 : 0 });
    }
    clearTimeout(timer);
    texto = this.limpiar(texto).trim();
    if (!texto) throw Object.assign(new Error("respuesta vacía"), { status: 204 });
    if (fin === "content_filter" || fin === "SAFETY" || fin === "PROHIBITED_CONTENT") throw Object.assign(new Error("filtro del proveedor"), { status: 451 });
    return { texto, fin };
  },

  /* Llamada con rotación y respaldo.
     opts: { sistema, mensajes, maxTokens, json, stream, onToken, onEstado, evitar:[ids], plus18, temperature, signal, validar(texto)->bool } */
  async llamar(id, o) {
    const mensajes = o.mensajes;
    const plan = this.plan(id, o.evitar, o.plus18);
    const pedido = this.porId(id);
    let ultimo = null; let intentos = 0; const fallos = [];
    for (const p of plan) {
      if (++intentos > 9) break;
      if (!this._libre(p.id)) continue;
      if (o.onEstado) o.onEstado({ modelo: p.m, intento: intentos, sustituto: p.m.id !== id });
      try {
        const r = await this._una(p, o.sistema, mensajes, o);
        if (o.plus18 && this.esRechazo(r.texto)) throw Object.assign(new Error("se negó"), { status: 451 });
        if (o.validar && !o.validar(r.texto)) throw Object.assign(new Error("formato inválido"), { status: 422 });
        this.bitacora.push({ pedido: id, real: p.m.id, ok: true, intentos });
        return { texto: r.texto, modelo: p.m, sustituto: p.m.id !== id, pedido, fallos, fin: r.fin };
      } catch (e) {
        ultimo = e;
        fallos.push({ modelo: p.m.id, motivo: String(e && e.message || e), status: e && e.status });
        this.bitacora.push({ pedido: id, real: p.m.id, ok: false, status: e && e.status, motivo: String(e && e.message || "") });
        if (o.signal && o.signal.aborted) throw e;
        if (e && e.status === 0 && typeof navigator !== "undefined" && navigator.onLine === false) break;
        if (o.onToken) o.onToken(""); // reinicia lo mostrado
      }
    }
    const err = new Error("Ningún modelo respondió" + (ultimo ? " (" + ultimo.message + ")" : ""));
    err.fallos = fallos;
    throw err;
  }
};
if (typeof module !== "undefined") module.exports = Modelos;
