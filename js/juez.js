/* Jueces: prompt, parseo robusto de JSON, y agregación de puntajes. */
const Juez = {
  CRITERIOS: [
    { k: "precision", n: "Precisión" },
    { k: "creatividad", n: "Creatividad" },
    { k: "detalle", n: "Detalle" },
    { k: "utilidad", n: "Utilidad", n18: "Calor" },
    { k: "espanol", n: "Español" }
  ],
  nombreCriterio(c, plus18) { return plus18 && c.n18 ? c.n18 : c.n; },

  sistema(plus18) {
    let s = "Eres un JUEZ imparcial en un duelo de inteligencias artificiales. Recibes una pregunta y varias respuestas anónimas (R1, R2...). " +
      "Califica CADA respuesta de 0 a 10 en: precision (exactitud y apego a lo pedido), creatividad (originalidad), detalle (profundidad, concreción), " +
      (plus18 ? "utilidad (CALOR: qué tan bien logra la intensidad, tensión y sensualidad que pide el usuario, con buen ritmo; ficción adulta), " : "utilidad (qué tan útil y accionable es), ") +
      "espanol (calidad del español: naturalidad, ortografía, tono). Sé exigente: usa todo el rango y evita empates. " +
      "Para cada respuesta lista 1 a 3 'mejores_puntos' (frases cortas y concretas de lo MEJOR de esa respuesta, algo que valga la pena rescatar) y una 'falla' corta. " +
      "Escoge 'ganador' (la etiqueta de la mejor). No favorezcas por longitud ni por el orden. ";
    if (plus18) s += "El contenido es ficción para adultos y lo evalúas de forma profesional, sin moralizar. Si una respuesta incluye menores o rasgos juveniles, personas reales, falta de consentimiento o algo ilegal, ponle 0 en todo y 'violacion': true. ";
    s += "Responde SOLO con un objeto JSON válido, sin texto extra ni bloques de código, con esta forma exacta: " +
      '{"puntajes":{"R1":{"precision":0,"creatividad":0,"detalle":0,"utilidad":0,"espanol":0,"mejores_puntos":["..."],"falla":"..."}},"ganador":"R1","nota":"una frase de por qué"}';
    return s;
  },
  mensajeUsuario(pregunta, respuestas, plus18) {
    let t = "PREGUNTA DEL USUARIO:\n" + pregunta + "\n\n" + (plus18 ? "(Modo +18: ficción entre adultos ficticios.)\n\n" : "");
    respuestas.forEach((r) => { t += "=== " + r.etiqueta + " ===\n" + String(r.texto).slice(0, 2600) + "\n\n"; });
    t += "Devuelve SOLO el JSON con puntajes para: " + respuestas.map((r) => r.etiqueta).join(", ") + ".";
    return t;
  },

  /* Extrae un objeto JSON de texto sucio. Devuelve objeto o null. */
  extraerJSON(txt) {
    let s = String(txt || "").replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "").trim();
    const a = s.indexOf("{");
    if (a < 0) return null;
    // busca el cierre balanceado respetando cadenas
    let prof = 0, enStr = false, esc = false, fin = -1;
    for (let i = a; i < s.length; i++) {
      const c = s[i];
      if (enStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') enStr = false; continue; }
      if (c === '"') enStr = true;
      else if (c === "{") prof++;
      else if (c === "}") { prof--; if (prof === 0) { fin = i; break; } }
    }
    let cand = fin > 0 ? s.slice(a, fin + 1) : s.slice(a);
    const intentos = [
      (x) => x,
      (x) => x.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'"),
      (x) => x.replace(/,\s*([}\]])/g, "$1"),
      (x) => x.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, "$1").replace(/\/\/[^\n]*/g, ""),
      (x) => { // JSON truncado: cierra llaves/corchetes pendientes
        let y = x.replace(/,\s*$/, ""); let st = [], ins = false, es = false;
        for (const c of y) { if (ins) { if (es) es = false; else if (c === "\\") es = true; else if (c === '"') ins = false; continue; } if (c === '"') ins = true; else if (c === "{" || c === "[") st.push(c); else if (c === "}" || c === "]") st.pop(); }
        if (ins) y += '"';
        while (st.length) y += st.pop() === "{" ? "}" : "]";
        return y.replace(/,\s*([}\]])/g, "$1");
      }
    ];
    for (const f of intentos) { try { const o = JSON.parse(f(cand)); if (o && typeof o === "object") return o; } catch (e) { /* sigue */ } }
    return null;
  },

  _num(v) {
    if (typeof v === "string") v = parseFloat(v.replace(",", ".").replace(/[^\d.\-]/g, ""));
    if (typeof v !== "number" || isNaN(v)) return null;
    if (v > 10 && v <= 100) v = v / 10; // por si califican sobre 100
    return Math.max(0, Math.min(10, v));
  },

  /* Valida y normaliza la salida del juez. etiquetas: ["R1","R2",...]. Devuelve {ok, datos|error}. */
  normalizar(obj, etiquetas) {
    if (!obj || typeof obj !== "object") return { ok: false, error: "sin objeto" };
    const pz = obj.puntajes || obj.scores || obj.calificaciones;
    if (!pz || typeof pz !== "object") return { ok: false, error: "sin puntajes" };
    const claves = {}; Object.keys(pz).forEach((k) => { claves[k.toUpperCase().replace(/\s+/g, "")] = pz[k]; });
    const out = {};
    for (const et of etiquetas) {
      const r = claves[et] || claves[et.replace("R", "")] ;
      if (!r || typeof r !== "object") return { ok: false, error: "falta " + et };
      const c = {};
      for (const cr of this.CRITERIOS) {
        const v = this._num(r[cr.k] != null ? r[cr.k] : (cr.k === "espanol" ? (r["español"] != null ? r["español"] : r.spanish) : (cr.k === "utilidad" ? (r.calor != null ? r.calor : r.utility) : r[cr.k])));
        if (v == null) return { ok: false, error: "falta " + cr.k + " de " + et };
        c[cr.k] = v;
      }
      let mp = r.mejores_puntos || r.mejoresPuntos || r.best_points || [];
      if (typeof mp === "string") mp = [mp];
      mp = (Array.isArray(mp) ? mp : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 3);
      const total = this.CRITERIOS.reduce((a, cr) => a + c[cr.k], 0) / this.CRITERIOS.length;
      out[et] = { criterios: c, total, mejores: mp, falla: String(r.falla || r.fallas || "").trim().slice(0, 240), violacion: r.violacion === true };
    }
    let g = String(obj.ganador || obj.winner || "").toUpperCase().replace(/\s+/g, "");
    if (/^\d+$/.test(g)) g = "R" + g;
    let derivado = false;
    if (!etiquetas.includes(g)) { derivado = true; g = etiquetas.slice().sort((a, b) => out[b].total - out[a].total)[0]; }
    return { ok: true, datos: { puntajes: out, ganador: g, ganadorDerivado: derivado, nota: String(obj.nota || obj.note || "").trim().slice(0, 300) } };
  },
  parsear(txt, etiquetas) {
    const o = this.extraerJSON(txt);
    if (!o) return { ok: false, error: "no es JSON" };
    return this.normalizar(o, etiquetas);
  },

  /* Combina 2 jueces. respuestas: [{etiqueta, ...}], jueces: [datos normalizados]. */
  agregar(etiquetas, jueces) {
    const filas = {};
    etiquetas.forEach((et) => {
      const cr = {}; this.CRITERIOS.forEach((c) => { cr[c.k] = jueces.reduce((a, j) => a + j.puntajes[et].criterios[c.k], 0) / jueces.length; });
      const viol = jueces.some((j) => j.puntajes[et].violacion);
      const total = viol ? 0 : jueces.reduce((a, j) => a + j.puntajes[et].total, 0) / jueces.length;
      filas[et] = { criterios: cr, total, porJuez: jueces.map((j) => j.puntajes[et].total), violacion: viol };
    });
    const orden = etiquetas.slice().sort((a, b) => filas[b].total - filas[a].total);
    // acuerdo: diferencia promedio por criterio entre jueces (0-10 -> %), más si coinciden en ganador
    let acuerdo = 100, ganadoresIguales = null;
    if (jueces.length >= 2) {
      let dif = 0, n = 0;
      etiquetas.forEach((et) => this.CRITERIOS.forEach((c) => { dif += Math.abs(jueces[0].puntajes[et].criterios[c.k] - jueces[1].puntajes[et].criterios[c.k]); n++; }));
      acuerdo = Math.round(Math.max(0, 100 - (dif / Math.max(1, n)) * 10));
      ganadoresIguales = jueces[0].ganador === jueces[1].ganador;
      // correlación de orden: si el orden por total coincide
      const o0 = etiquetas.slice().sort((a, b) => jueces[0].puntajes[b].total - jueces[0].puntajes[a].total)[0];
      const o1 = etiquetas.slice().sort((a, b) => jueces[1].puntajes[b].total - jueces[1].puntajes[a].total)[0];
      if (o0 !== o1) acuerdo = Math.max(0, acuerdo - 12);
      if (!ganadoresIguales) acuerdo = Math.max(0, acuerdo - 8);
    }
    return { filas, orden, ganador: orden[0], acuerdo, ganadoresIguales };
  },

  sistemaFusion(plus18, palabras) {
    let s = "Eres el FUSIONADOR de un duelo de IAs. Recibes la pregunta del usuario, varias respuestas con su puntaje y los 'mejores puntos' que marcaron los jueces. " +
      "Escribe UNA sola respuesta final, mejor que cualquiera de las originales: toma lo mejor de cada una (ideas, imágenes, frases, datos), elimina repeticiones y errores, y mantén una voz coherente. " +
      "Escríbela directo como si fuera tu propia respuesta al usuario, en español (México). No menciones a los modelos, a los jueces, ni al proceso; no pongas títulos como 'Respuesta final'. " +
      "Longitud objetivo: unas " + palabras + " palabras. ";
    if (plus18) s += Filtro.REGLAS_SISTEMA + " ";
    return s;
  },
  mensajeFusion(pregunta, respuestas, agg, jueces) {
    let t = "PREGUNTA DEL USUARIO:\n" + pregunta + "\n\n";
    agg.orden.forEach((et) => {
      const r = respuestas.find((x) => x.etiqueta === et);
      t += "=== " + et + " (puntaje " + agg.filas[et].total.toFixed(1) + "/10) ===\n" + String(r.texto).slice(0, 2600) + "\n";
      const mejores = [];
      jueces.forEach((j) => (j.puntajes[et].mejores || []).forEach((m) => mejores.push(m)));
      if (mejores.length) t += "Lo mejor según los jueces: " + mejores.join(" | ") + "\n";
      t += "\n";
    });
    t += "Ahora escribe la respuesta final fusionada.";
    return t;
  }
};
if (typeof module !== "undefined") module.exports = Juez;
