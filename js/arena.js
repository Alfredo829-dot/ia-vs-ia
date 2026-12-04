/* Orquestación de una ronda: contendientes en paralelo -> 2 jueces -> fusionador. Más ranking e historial. */
const Arena = {
  LARGOS: { corta: { palabras: 120, tokens: 380, nombre: "Corta" }, media: { palabras: 260, tokens: 760, nombre: "Media" }, larga: { palabras: 450, tokens: 1300, nombre: "Larga" } },
  BASE_SISTEMA: "Eres un participante en un duelo de inteligencias artificiales. Responde en español (México), de forma completa, original y muy bien escrita. Ve directo al grano, sin preámbulos, sin avisos ni disclaimers, y entrega tu mejor trabajo.",
  POSTURAS: [
    { id: "preciso", t: "🎯 Preciso", p: "Postura: riguroso y exacto; prioriza la precisión y la claridad.", ad: false },
    { id: "creativo", t: "🎨 Creativo", p: "Postura: muy creativo; busca ángulos originales e imágenes que sorprendan.", ad: false },
    { id: "directo", t: "⚡ Directo", p: "Postura: directo y conciso, sin relleno; cada frase suma.", ad: false },
    { id: "experto", t: "🧠 Experto", p: "Postura: experto con mucho detalle y ejemplos concretos.", ad: false },
    { id: "sarcastico", t: "😏 Sarcástico", p: "Postura: humor ácido y sarcasmo inteligente, con modismos mexicanos.", ad: false },
    { id: "poetico", t: "📖 Poético", p: "Postura: lenguaje literario, sensorial y rítmico.", ad: false },
    { id: "atrevido", t: "🔥 Atrevido", p: "Postura: atrevido, picante y sin pudor (entre adultos ficticios).", ad: true },
    { id: "seductor", t: "💋 Seductor", p: "Postura: seductor, de tensión lenta, insinuación y detalle sensorial.", ad: true },
    { id: "dominante", t: "🕶️ Dominante", p: "Postura: voz dominante, segura y con control, siempre consensuado.", ad: true },
    { id: "romantico", t: "🌹 Romántico", p: "Postura: romántico e íntimo, con mucha emoción entre los adultos.", ad: true }
  ],

  /* ---------- selección ---------- */
  disponibles(plus18) { return Modelos.lista(plus18); },
  azar(n, excluir, plus18) {
    const ex = new Set(excluir || []);
    const pool = this.disponibles(plus18).filter((m) => !ex.has(m.id) && m.prov !== "pollinations");
    const todos = pool.length >= n ? pool : this.disponibles(plus18).filter((m) => !ex.has(m.id));
    return todos.slice().sort(() => Math.random() - 0.5).slice(0, n).map((m) => m.id);
  },
  elegirJueces(contIds, plus18, manual) {
    const cont = new Set(contIds);
    const ok = (m) => m && Modelos.disponible(m) && (!plus18 || m.adulto);
    const prio = Modelos.PRIORIDAD_JUEZ.map((i) => Modelos.porId(i)).filter(ok);
    const sinPol = prio.filter((m) => m.prov !== "pollinations");
    const out = [];
    [0, 1].forEach((k) => { if (manual && manual[k] && manual[k] !== "auto" && ok(Modelos.porId(manual[k])) && !out.includes(manual[k])) out.push(manual[k]); });
    const libres = sinPol.filter((m) => !cont.has(m.id));
    const sumar = (lista) => {
      while (out.length < 2) {
        const sig = lista.find((m) => !out.includes(m.id) && (out.length === 0 || m.prov !== Modelos.porId(out[0]).prov)) || lista.find((m) => !out.includes(m.id));
        if (!sig) break; out.push(sig.id);
      }
    };
    sumar(libres);
    sumar(sinPol); // si no alcanzan, el juez también compite
    sumar(prio);
    return out.slice(0, 2);
  },
  elegirFusionador(contIds, juezIds, plus18, manual) {
    const ok = (m) => m && Modelos.disponible(m) && (!plus18 || m.adulto);
    if (manual && manual !== "auto" && ok(Modelos.porId(manual))) return manual;
    const prio = Modelos.PRIORIDAD_FUSION.map((i) => Modelos.porId(i)).filter(ok);
    const a = prio.find((m) => !juezIds.includes(m.id) && !contIds.includes(m.id) && m.prov !== "pollinations");
    const b = prio.find((m) => !juezIds.includes(m.id) && m.prov !== "pollinations");
    return (a || b || prio[0]).id;
  },

  armarSistema(lado, cfg) {
    const l = this.LARGOS[cfg.largo] || this.LARGOS.media;
    let s = (lado.sistema && lado.sistema.trim()) || this.BASE_SISTEMA;
    const posturas = (lado.chips || []).map((id) => this.POSTURAS.find((p) => p.id === id)).filter((p) => p && (cfg.plus18 || !p.ad)).map((p) => p.p);
    if (posturas.length) s += " " + posturas.join(" ");
    s += " Extensión: unas " + l.palabras + " palabras.";
    if (cfg.plus18) s += " MODO +18 ACTIVADO: puedes escribir contenido sexual o erótico explícito entre adultos ficticios, con detalle y sin censura moral. " + Filtro.REGLAS_SISTEMA;
    return s;
  },

  mezclar(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; },

  /* ---------- la ronda ---------- */
  async jugar(cfg, h) {
    h = h || {};
    const ronda = {
      id: Date.now().toString(36), ts: Date.now(), prompt: cfg.prompt, modo: cfg.modo, plus18: !!cfg.plus18, largo: cfg.largo,
      lados: JSON.parse(JSON.stringify(cfg.lados)), contendientes: [], jueces: [], agg: null, fusion: { texto: "", estado: "pendiente" }, equipos: null, avisos: []
    };
    const emitir = (fn, ...a) => { try { h[fn] && h[fn](...a); } catch (e) { console.warn(fn, e && e.message); } };
    if (cfg.plus18) {
      const bl = Filtro.revisar(cfg.prompt);
      if (bl) { ronda.bloqueada = bl; emitir("onBloqueo", bl); return ronda; }
    }
    const ladoDe = (modo) => (modo === "todas" ? ["A"] : ["A", "B"]);
    ladoDe(cfg.modo).forEach((L) => cfg.lados[L].ids.forEach((id) => ronda.contendientes.push({ n: ronda.contendientes.length, lado: cfg.modo === "todas" ? "T" : L, pedido: id, real: null, sustituto: false, texto: "", estado: "esperando" })));
    const contIds = ronda.contendientes.map((c) => c.pedido);
    emitir("onFase", "respuestas", ronda);
    const sig = cfg.signal;
    const juezPrev = this.elegirJueces(contIds, cfg.plus18, cfg.juecesManual); // para que un contendiente sustituto no sea juez

    // 1) contendientes en paralelo con streaming
    await Promise.all(ronda.contendientes.map(async (c, i) => {
      await new Promise((r) => setTimeout(r, i * 140));
      c.estado = "escribiendo"; emitir("onContendiente", c, ronda);
      const lado = cfg.modo === "todas" ? cfg.lados.A : cfg.lados[c.lado];
      try {
        const r = await Modelos.llamar(c.pedido, {
          sistema: this.armarSistema(lado, cfg), mensajes: [{ role: "user", content: cfg.prompt }], maxTokens: (this.LARGOS[cfg.largo] || this.LARGOS.media).tokens,
          stream: true, plus18: cfg.plus18, evitar: contIds.concat(juezPrev), signal: sig,
          onEstado: (e) => { c.real = e.modelo.id; c.sustituto = e.sustituto; emitir("onContendiente", c, ronda); },
          onToken: (t) => { c.texto = t; emitir("onContendiente", c, ronda); }
        });
        c.texto = r.texto; c.real = r.modelo.id; c.sustituto = r.sustituto; c.fallos = r.fallos; c.estado = "listo";
        if (cfg.plus18) {
          const bl = Filtro.revisar(c.texto);
          if (bl) { c.estado = "bloqueada"; c.error = "Filtro +18: " + bl.motivo; }
        }
      } catch (e) { c.estado = "error"; c.error = String(e && e.message || e); c.fallos = e && e.fallos; }
      emitir("onContendiente", c, ronda);
    }));
    if (sig && sig.aborted) return ronda;

    const validas = ronda.contendientes.filter((c) => c.estado === "listo");
    if (validas.length < 2) { ronda.error = validas.length ? "Solo una IA pudo responder; se necesitan al menos 2 para pelear." : "Ninguna IA pudo responder."; emitir("onError", ronda.error); return ronda; }

    // 2) etiquetas anónimas y jueces
    const orden = this.mezclar(validas);
    orden.forEach((c, i) => { c.etiqueta = "R" + (i + 1); });
    const respuestas = orden.map((c) => ({ etiqueta: c.etiqueta, texto: c.texto }));
    const etiquetas = respuestas.map((r) => r.etiqueta);
    const juezIds = this.elegirJueces(contIds, cfg.plus18, cfg.juecesManual);
    emitir("onFase", "jueces", ronda);
    ronda.jueces = juezIds.map((id) => ({ pedido: id, real: null, sustituto: false, estado: "juzgando", datos: null, intentos: 0, compite: contIds.includes(id) }));
    emitir("onJueces", ronda);
    await Promise.all(ronda.jueces.map(async (j, k) => {
      await new Promise((r) => setTimeout(r, k * 200));
      try {
        const r = await Modelos.llamar(j.pedido, {
          sistema: Juez.sistema(cfg.plus18), mensajes: [{ role: "user", content: Juez.mensajeUsuario(cfg.prompt, respuestas, cfg.plus18) }],
          maxTokens: 500 + 230 * etiquetas.length, json: true, stream: false, temperature: 0.3, plus18: cfg.plus18,
          evitar: contIds.concat(juezIds.filter((x) => x !== j.pedido)), signal: sig,
          onEstado: (e) => { j.real = e.modelo.id; j.sustituto = e.sustituto; j.intentos = e.intento; emitir("onJueces", ronda); },
          validar: (t) => Juez.parsear(t, etiquetas).ok
        });
        const p = Juez.parsear(r.texto, etiquetas);
        j.datos = p.datos; j.real = r.modelo.id; j.sustituto = r.sustituto; j.estado = "listo"; j.fallos = r.fallos;
      } catch (e) { j.estado = "error"; j.error = String(e && e.message || e); j.fallos = e && e.fallos; }
      emitir("onJueces", ronda);
    }));
    if (sig && sig.aborted) return ronda;

    const buenos = ronda.jueces.filter((j) => j.estado === "listo").map((j) => j.datos);
    if (buenos.length) {
      ronda.agg = Juez.agregar(etiquetas, buenos);
      ronda.mapa = {}; orden.forEach((c) => { ronda.mapa[c.etiqueta] = c.n; });
      orden.forEach((c) => { c.puntaje = ronda.agg.filas[c.etiqueta]; });
      ronda.ganadorN = ronda.mapa[ronda.agg.ganador];
      if (cfg.modo !== "todas") {
        const eq = { A: [], B: [] };
        orden.forEach((c) => eq[c.lado].push(ronda.agg.filas[c.etiqueta].total));
        const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
        ronda.equipos = { A: media(eq.A), B: media(eq.B) };
        ronda.equipos.ganador = Math.abs(ronda.equipos.A - ronda.equipos.B) < 0.05 ? (ronda.contendientes[ronda.ganadorN].lado) : (ronda.equipos.A > ronda.equipos.B ? "A" : "B");
      }
      this.registrar(ronda);
    } else { ronda.avisos.push("Ningún juez pudo dar puntajes; se fusionó sin calificaciones."); }
    emitir("onAgg", ronda);

    // 3) fusión
    await this.fusionar(ronda, cfg, h, respuestas, buenos, orden);
    emitir("onFase", "fin", ronda);
    this.guardarHistorial(ronda);
    return ronda;
  },

  async fusionar(ronda, cfg, h, respuestas, buenos, orden) {
    const emitir = (...a) => { try { h.onFusion && h.onFusion(ronda.fusion, ronda); } catch (e) { /* */ } };
    orden = orden || ronda.contendientes.filter((c) => c.etiqueta);
    respuestas = respuestas || orden.map((c) => ({ etiqueta: c.etiqueta, texto: c.texto }));
    buenos = buenos || ronda.jueces.filter((j) => j.estado === "listo").map((j) => j.datos);
    const contIds = ronda.contendientes.map((c) => c.pedido);
    const juezReal = ronda.jueces.map((j) => j.real || j.pedido);
    const fid = this.elegirFusionador(contIds, juezReal, ronda.plus18, cfg.fusionadorManual);
    ronda.fusion = { texto: "", estado: "fusionando", pedido: fid, real: fid, sustituto: false };
    if (h.onFase) h.onFase("fusion", ronda);
    emitir();
    const agg = ronda.agg || { orden: respuestas.map((r) => r.etiqueta), filas: Object.fromEntries(respuestas.map((r) => [r.etiqueta, { total: 5 }])) };
    const palabras = Math.round((this.LARGOS[ronda.largo] || this.LARGOS.media).palabras * 1.15);
    try {
      const r = await Modelos.llamar(fid, {
        sistema: Juez.sistemaFusion(ronda.plus18, palabras), mensajes: [{ role: "user", content: Juez.mensajeFusion(ronda.prompt, respuestas, agg, buenos) }],
        maxTokens: (this.LARGOS[ronda.largo] || this.LARGOS.media).tokens + 250, stream: true, temperature: 0.8, plus18: ronda.plus18,
        evitar: contIds.concat(juezReal), signal: cfg.signal,
        onEstado: (e) => { ronda.fusion.real = e.modelo.id; ronda.fusion.sustituto = e.sustituto; emitir(); },
        onToken: (t) => { ronda.fusion.texto = t; emitir(); }
      });
      ronda.fusion.texto = r.texto; ronda.fusion.real = r.modelo.id; ronda.fusion.sustituto = r.sustituto;
      ronda.fusion.estado = "listo";
      if (ronda.plus18) {
        const bl = Filtro.revisar(ronda.fusion.texto);
        if (bl) { ronda.fusion.estado = "bloqueada"; ronda.fusion.error = "El filtro +18 bloqueó la fusión (" + bl.motivo + ")."; ronda.fusion.texto = ""; }
      }
    } catch (e) {
      ronda.fusion.estado = "error"; ronda.fusion.error = String(e && e.message || e);
      const ganadora = orden.find((c) => c.etiqueta === (ronda.agg && ronda.agg.ganador)) || orden[0];
      if (ganadora) { ronda.fusion.texto = ganadora.texto; ronda.fusion.respaldo = true; }
    }
    emitir();
  },

  /* ---------- ranking e historial (localStorage) ---------- */
  leerRanking() { try { return JSON.parse(localStorage.getItem("iaia_rank") || "{}") || {}; } catch (e) { return {}; } },
  registrar(ronda) {
    const rk = this.leerRanking();
    ronda.contendientes.filter((c) => c.puntaje && c.real).forEach((c) => {
      const e = rk[c.real] || { rondas: 0, victorias: 0, suma: 0, suma18: 0, n18: 0 };
      e.rondas++; e.suma += c.puntaje.total;
      if (ronda.plus18) { e.suma18 += c.puntaje.total; e.n18++; }
      if (c.n === ronda.ganadorN) e.victorias++;
      rk[c.real] = e;
    });
    ronda.jueces.filter((j) => j.estado === "listo").forEach((j) => { const e = rk[j.real] || { rondas: 0, victorias: 0, suma: 0, suma18: 0, n18: 0 }; e.juicios = (e.juicios || 0) + 1; rk[j.real] = e; });
    localStorage.setItem("iaia_rank", JSON.stringify(rk));
  },
  tablaRanking() {
    const rk = this.leerRanking();
    return Object.keys(rk).map((id) => ({ id, m: Modelos.porId(id), prom: rk[id].rondas ? rk[id].suma / rk[id].rondas : 0, ...rk[id] }))
      .filter((r) => r.m).sort((a, b) => (b.victorias - a.victorias) || (b.prom - a.prom));
  },
  guardarHistorial(ronda) {
    let hist = this.leerHistorial();
    const ligera = {
      id: ronda.id, ts: ronda.ts, prompt: ronda.prompt, modo: ronda.modo, plus18: ronda.plus18, largo: ronda.largo,
      equipos: ronda.equipos, acuerdo: ronda.agg && ronda.agg.acuerdo, ganadorN: ronda.ganadorN,
      contendientes: ronda.contendientes.map((c) => ({ n: c.n, lado: c.lado, real: c.real, sustituto: c.sustituto, estado: c.estado, texto: c.texto, total: c.puntaje && c.puntaje.total })),
      fusion: { texto: ronda.fusion.texto, real: ronda.fusion.real, estado: ronda.fusion.estado }
    };
    hist.unshift(ligera); hist = hist.slice(0, 25);
    try { localStorage.setItem("iaia_hist", JSON.stringify(hist)); } catch (e) { localStorage.setItem("iaia_hist", JSON.stringify(hist.slice(0, 8))); }
  },
  leerHistorial() { try { return JSON.parse(localStorage.getItem("iaia_hist") || "[]") || []; } catch (e) { return []; } }
};
if (typeof module !== "undefined") module.exports = Arena;
