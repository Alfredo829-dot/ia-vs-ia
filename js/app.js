/* IA vs IA — interfaz */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const md = (t) => esc(t).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>").replace(/^#{1,3}\s*(.+)$/gm, "<strong>$1</strong>");
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reducido = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let estado = {
    modo: "1v1", plus18: false, largo: "media",
    lados: { A: { ids: [], sistema: "", chips: [] }, B: { ids: [], sistema: "", chips: [] } },
    jm: ["auto", "auto"], fus: "auto"
  };
  let ronda = null, cfgActual = null, corriendo = false, ctrl = null;

  /* ---------- utilidades UI ---------- */
  function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => e.classList.remove("on"), 2400); }
  function chipModelo(id, extra) {
    const m = Modelos.porId(id);
    if (!m) return "";
    return '<span class="chip-m" style="--c:' + m.color + '"><i></i>' + esc(m.corto) + '<small>' + esc(Modelos.PROV[m.prov].nombre) + "</small></span>" + (extra || "");
  }
  const nombreM = (id) => { const m = Modelos.porId(id); return m ? m.corto : "—"; };
  const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);

  function guardarPrefs() { try { localStorage.setItem("iaia_prefs", JSON.stringify(estado)); } catch (e) { /* */ } }
  function leerPrefs() {
    try { const p = JSON.parse(localStorage.getItem("iaia_prefs") || "null"); if (p && p.lados) estado = Object.assign(estado, p); } catch (e) { /* */ }
  }

  /* ---------- puertas ---------- */
  function verPuertas() {
    if (localStorage.getItem("iaia_18") !== "1") { $("#gate18").hidden = false; return; }
    $("#gate18").hidden = true;
    Modelos.cargarClaves();
    if (!Modelos.tieneClaves() && localStorage.getItem("iaia_sinllaves") !== "1") { $("#gatePass").hidden = false; setTimeout(() => $("#inPass").focus(), 50); return; }
    $("#gatePass").hidden = true;
    arrancar();
  }
  $("#btn18si").onclick = () => { localStorage.setItem("iaia_18", "1"); verPuertas(); };
  $("#btn18no").onclick = () => { location.href = "https://www.google.com/"; };
  $("#formPass").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const pass = $("#inPass").value; const err = $("#errPass"); const btn = $("#btnPass");
    err.hidden = true;
    if (!pass) { err.textContent = "Escribe la contraseña."; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = "Destapando…";
    try {
      const j = await Llaves.descifrar(pass);
      Modelos.guardarClaves(j);
      $("#inPass").value = "";
      localStorage.removeItem("iaia_sinllaves");
      $("#gatePass").hidden = true; arrancar();
    } catch (e) {
      err.textContent = "Contraseña incorrecta. Intenta otra vez."; err.hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Entrar"; }
  });
  $("#btnSinLlaves").onclick = () => { localStorage.setItem("iaia_sinllaves", "1"); $("#gatePass").hidden = true; arrancar(); };

  /* ---------- navegación ---------- */
  function irA(id) {
    $$(".vista").forEach((v) => { v.hidden = v.id !== id; });
    $$("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.v === id));
    if (id === "vRank") pintarRanking();
    if (id === "vHist") pintarHistorial();
    if (id === "vAjustes") pintarAjustes();
    window.scrollTo(0, 0);
  }
  $$("#nav button").forEach((b) => { b.onclick = () => irA(b.dataset.v); });

  /* ---------- selección de contendientes ---------- */
  const MAX = { "1v1": 1, "2v2": 2, todas: 6 };
  const necesarios = () => (estado.modo === "1v1" ? 1 : estado.modo === "2v2" ? 2 : 3);
  function lista() { return Modelos.lista(estado.plus18); }
  function sanear() {
    const ok = new Set(lista().map((m) => m.id)); const noPol = lista().filter((m) => m.prov !== "pollinations").length;
    ["A", "B"].forEach((L) => { estado.lados[L].ids = estado.lados[L].ids.filter((id, i, a) => ok.has(id) && a.indexOf(id) === i); });
    estado.lados.B.ids = estado.lados.B.ids.filter((id) => !estado.lados.A.ids.includes(id));
    if (estado.modo === "todas") {
      estado.lados.A.ids = estado.lados.A.ids.concat(estado.lados.B.ids).slice(0, 6); estado.lados.B.ids = [];
      const falta = Math.max(0, Math.min(Math.max(3, Math.min(4, noPol - 2)), 6) - estado.lados.A.ids.length);
      if (estado.lados.A.ids.length < 3 && falta) estado.lados.A.ids = estado.lados.A.ids.concat(Arena.azar(falta, estado.lados.A.ids, estado.plus18));
    } else {
      const mx = MAX[estado.modo];
      estado.lados.A.ids = estado.lados.A.ids.slice(0, mx); estado.lados.B.ids = estado.lados.B.ids.slice(0, mx);
      if (estado.lados.A.ids.length < mx) estado.lados.A.ids = estado.lados.A.ids.concat(Arena.azar(mx - estado.lados.A.ids.length, estado.lados.A.ids.concat(estado.lados.B.ids), estado.plus18));
      if (estado.lados.B.ids.length < mx) estado.lados.B.ids = estado.lados.B.ids.concat(Arena.azar(mx - estado.lados.B.ids.length, estado.lados.A.ids.concat(estado.lados.B.ids), estado.plus18));
    }
    estado.lados.A.chips = estado.lados.A.chips.filter((c) => estado.plus18 || !(Arena.POSTURAS.find((p) => p.id === c) || {}).ad);
    estado.lados.B.chips = estado.lados.B.chips.filter((c) => estado.plus18 || !(Arena.POSTURAS.find((p) => p.id === c) || {}).ad);
  }
  function alternar(L, id) {
    const S = estado.lados[L], O = estado.lados[L === "A" ? "B" : "A"];
    const i = S.ids.indexOf(id);
    if (i >= 0) { if (S.ids.length > 1 || estado.modo === "todas") S.ids.splice(i, 1); }
    else {
      O.ids = O.ids.filter((x) => x !== id);
      S.ids.push(id);
      const mx = MAX[estado.modo];
      while (S.ids.length > mx) S.ids.shift();
    }
    guardarPrefs(); pintarLados();
  }
  function azarLado(L) {
    const S = estado.lados[L], O = estado.lados[L === "A" ? "B" : "A"];
    const noPol = lista().filter((m) => m.prov !== "pollinations").length;
    const n = estado.modo === "todas" ? Math.min(4, Math.max(3, noPol - 2)) : MAX[estado.modo];
    S.ids = Arena.azar(n, estado.modo === "todas" ? [] : O.ids, estado.plus18);
    guardarPrefs(); pintarLados();
  }
  function pintarLados() {
    sanear();
    const todas = estado.modo === "todas";
    $("#ladoB").hidden = todas; $("#vsMini").hidden = todas;
    ["A", "B"].forEach((L) => {
      if (L === "B" && todas) return;
      const caja = $("#lado" + L); const S = estado.lados[L];
      caja.innerHTML = "";
      const titulo = todas ? "🏟️ Participantes" : (L === "A" ? "🔴 Lado A" : "🔵 Lado B");
      const nec = todas ? "Elige de 3 a 6 (los demás serán jueces)" : "Elige " + MAX[estado.modo];
      const top = el("div", "lado-top", '<h3>' + titulo + '</h3><button class="mini" data-azar="' + L + '">🎲 Al azar</button>');
      caja.appendChild(top);
      caja.appendChild(el("div", "nota-chica", nec));
      const ml = el("div", "modelos");
      lista().forEach((m) => {
        const b = el("button", "chip-sel" + (S.ids.includes(m.id) ? " on" : ""), '<i style="background:' + m.color + '"></i>' + esc(m.corto));
        b.dataset.id = m.id; b.dataset.lado = L; b.setAttribute("aria-pressed", S.ids.includes(m.id)); ml.appendChild(b);
      });
      if (!Modelos.claves.openrouter && !estado.plus18 === false) { /* sin nota */ }
      caja.appendChild(ml);
      const pc = el("div", "posturas");
      Arena.POSTURAS.forEach((p) => {
        const dis = p.ad && !estado.plus18;
        const b = el("button", "chip-p" + (S.chips.includes(p.id) ? " on" : "") + (dis ? " off" : ""), esc(p.t));
        b.dataset.p = p.id; b.dataset.lado = L; b.disabled = dis; pc.appendChild(b);
      });
      caja.appendChild(pc);
      const det = el("details", "instr");
      det.innerHTML = "<summary>✏️ Instrucciones " + (todas ? "de todos" : "del lado " + L) + "</summary>";
      const ta = el("textarea"); ta.rows = 4; ta.value = S.sistema || Arena.BASE_SISTEMA; ta.dataset.lado = L; ta.setAttribute("aria-label", "Instrucciones de sistema del lado " + L);
      ta.addEventListener("input", () => { S.sistema = ta.value === Arena.BASE_SISTEMA ? "" : ta.value; guardarPrefs(); });
      const rs = el("button", "mini", "↺ Restaurar"); rs.onclick = () => { S.sistema = ""; ta.value = Arena.BASE_SISTEMA; guardarPrefs(); };
      det.appendChild(ta); det.appendChild(rs); caja.appendChild(det);
    });
    pintarJueces();
  }
  $("#lados").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.azar) azarLado(t.dataset.azar);
    else if (t.dataset.id) alternar(t.dataset.lado, t.dataset.id);
    else if (t.dataset.p) {
      const S = estado.lados[t.dataset.lado]; const i = S.chips.indexOf(t.dataset.p);
      if (i >= 0) S.chips.splice(i, 1); else { S.chips.push(t.dataset.p); if (S.chips.length > 3) S.chips.shift(); }
      guardarPrefs(); pintarLados();
    }
  });

  function pintarJueces() {
    const cont = estado.lados.A.ids.concat(estado.modo === "todas" ? [] : estado.lados.B.ids);
    const js = Arena.elegirJueces(cont, estado.plus18, estado.jm);
    const fus = Arena.elegirFusionador(cont, js, estado.plus18, estado.fus);
    $("#resJueces").textContent = js.map(nombreM).join(" + ") + " · fusiona " + nombreM(fus);
    const opts = (sel, extra) => { sel.innerHTML = '<option value="auto">Automático</option>' + lista().filter((m) => m.prov !== "pollinations").map((m) => '<option value="' + m.id + '">' + esc(m.nombre) + "</option>").join(""); sel.value = extra; if (sel.value !== extra) sel.value = "auto"; };
    opts($("#selJ1"), estado.jm[0]); opts($("#selJ2"), estado.jm[1]); opts($("#selFus"), estado.fus);
  }
  $("#selJ1").onchange = (e) => { estado.jm[0] = e.target.value; guardarPrefs(); pintarJueces(); };
  $("#selJ2").onchange = (e) => { estado.jm[1] = e.target.value; guardarPrefs(); pintarJueces(); };
  $("#selFus").onchange = (e) => { estado.fus = e.target.value; guardarPrefs(); pintarJueces(); };

  $("#segModo").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    estado.modo = b.dataset.modo; $$("#segModo button").forEach((x) => x.classList.toggle("on", x === b));
    guardarPrefs(); pintarLados();
  });
  function pintarLargo() {
    const c = $("#segLargo"); c.innerHTML = "";
    Object.keys(Arena.LARGOS).forEach((k) => { const b = el("button", estado.largo === k ? "on" : "", Arena.LARGOS[k].nombre); b.onclick = () => { estado.largo = k; guardarPrefs(); pintarLargo(); }; c.appendChild(b); });
  }
  const EJ = {
    n: ["Explícame la inflación como si fuera un chisme de vecindad", "Dame 3 ideas de negocio con $5,000 pesos", "Escribe un poema sobre el lunes en la oficina"],
    a: ["Escena sensual entre dos adultos que se reencuentran después de diez años", "Una cita a ciegas entre dos adultos de 35 años que termina con coqueteo en la cocina"]
  };
  function pintarEjemplos() {
    const c = $("#ejemplos"); c.innerHTML = "";
    (estado.plus18 ? EJ.a : EJ.n).forEach((t) => { const b = el("button", "ej", esc(t)); b.onclick = () => { $("#prompt").value = t; $("#prompt").focus(); }; c.appendChild(b); });
  }
  function aplicar18() {
    document.body.classList.toggle("modo18", estado.plus18);
    $("#chk18").checked = estado.plus18; $("#badge18").hidden = !estado.plus18; $("#aviso18").hidden = !estado.plus18;
    pintarEjemplos(); pintarLados();
  }
  $("#chk18").addEventListener("change", (e) => { estado.plus18 = e.target.checked; guardarPrefs(); aplicar18(); });

  /* ---------- animación VS ---------- */
  async function animarVS(cfg) {
    const o = $("#vsOverlay"); const nm = (L) => cfg.lados[L].ids.map(nombreM).join(" + ");
    if (cfg.modo === "todas") { $("#vsA").textContent = "TODAS"; $("#vsB").textContent = "CONTRA TODAS"; }
    else { $("#vsA").textContent = nm("A"); $("#vsB").textContent = nm("B"); }
    o.classList.remove("on"); void o.offsetWidth; o.classList.add("on");
    await sleep(reducido ? 300 : 1500);
    o.classList.remove("on");
  }

  /* ---------- render de la ronda ---------- */
  const pend = {};
  function programar(clave, fn) { if (pend[clave]) return; pend[clave] = requestAnimationFrame(() => { pend[clave] = 0; fn(); }); }

  function barrasCriterios(f, plus18) {
    return '<div class="crit">' + Juez.CRITERIOS.map((c) => '<div class="cr"><span>' + esc(Juez.nombreCriterio(c, plus18)) + '</span><div class="bar"><div style="width:' + (f.criterios[c.k] * 10) + '%"></div></div><b>' + fmt(f.criterios[c.k]) + "</b></div>").join("") + "</div>";
  }
  function pintarContendiente(c) {
    let b = document.getElementById("resp-" + c.n);
    if (!b) { b = el("article", "burbuja"); b.id = "resp-" + c.n; $("#respuestas").appendChild(b); }
    const lado = c.lado === "T" ? "T" : c.lado;
    b.className = "burbuja lado-" + lado + " est-" + c.estado + (ronda && ronda.ganadorN === c.n && ronda.agg ? " ganadora" : "");
    const id = c.real || c.pedido;
    let top = chipModelo(id);
    if (c.sustituto && c.real) top += '<span class="sust" title="El modelo pedido falló">↩ en lugar de ' + esc(nombreM(c.pedido)) + "</span>";
    if (c.lado !== "T") top = '<span class="lado-tag ' + c.lado + '">' + c.lado + "</span>" + top;
    if (c.etiqueta && c.puntaje) top += '<span class="b-score">' + (ronda.ganadorN === c.n ? "👑 " : "") + fmt(c.puntaje.total) + "</span>";
    let cuerpo;
    if (c.estado === "error") cuerpo = '<div class="b-err">⚠️ No respondió: ' + esc(c.error) + "</div>";
    else if (c.estado === "bloqueada") cuerpo = '<div class="b-err">🚫 ' + esc(c.error) + " Esta respuesta no se califica.</div>";
    else cuerpo = '<div class="b-txt">' + (c.texto ? md(c.texto) : '<span class="puntos"><i></i><i></i><i></i></span>') + (c.estado === "escribiendo" && c.texto ? '<span class="cursor"></span>' : "") + "</div>";
    let extra = "";
    if (c.puntaje && ronda.jueces) {
      const mejores = [];
      ronda.jueces.filter((j) => j.datos && c.etiqueta && j.datos.puntajes[c.etiqueta]).forEach((j) => (j.datos.puntajes[c.etiqueta].mejores || []).forEach((m) => mejores.push(m)));
      extra = barrasCriterios(c.puntaje, ronda.plus18) + (c.puntaje.violacion ? '<div class="b-err">🚫 Un juez marcó una violación de las reglas.</div>' : "") + (mejores.length ? '<div class="mejores"><strong>⭐ Lo mejor según los jueces</strong><ul>' + mejores.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul></div>" : "");
    }
    b.innerHTML = '<div class="b-top">' + top + "</div>" + cuerpo + extra;
  }

  function pintarEtapa(fase) {
    const orden = ["respuestas", "jueces", "fusion"]; const i = orden.indexOf(fase);
    $$("#etapas .et").forEach((e, k) => { e.classList.toggle("act", k === i && fase !== "fin"); e.classList.toggle("ok", fase === "fin" || k < i); });
  }
  function pintarJuecesRes(r) {
    $("#cJueces").hidden = !r.jueces.length;
    const c = $("#juecesLista"); c.innerHTML = "";
    r.jueces.forEach((j, k) => {
      const id = j.real || j.pedido;
      let cuerpo = "";
      if (j.estado === "juzgando") cuerpo = '<div class="juzgando"><span class="puntos"><i></i><i></i><i></i></span> Calificando a ciegas…</div>';
      else if (j.estado === "error") cuerpo = '<div class="b-err">⚠️ Este juez no pudo dar puntajes: ' + esc(j.error) + "</div>";
      else {
        const pick = r.contendientes.find((x) => x.etiqueta === j.datos.ganador);
        const lineas = r.contendientes.filter((x) => x.etiqueta).sort((a, b) => j.datos.puntajes[b.etiqueta].total - j.datos.puntajes[a.etiqueta].total).map((x) => "<li>" + esc(nombreM(x.real)) + " <b>" + fmt(j.datos.puntajes[x.etiqueta].total) + "</b></li>").join("");
        cuerpo = '<div class="pick">Eligió a <strong>' + esc(pick ? nombreM(pick.real) : j.datos.ganador) + "</strong>" + (j.datos.ganadorDerivado ? " <small>(por puntajes)</small>" : "") + "</div>" +
          (j.datos.nota ? '<p class="nota-j">“' + esc(j.datos.nota.replace(/\bR(\d+)\b/g, (m0) => { const x = r.contendientes.find((c) => c.etiqueta === m0); return x ? nombreM(x.real) : m0; })) + "”</p>" : "") + '<ul class="tot-j">' + lineas + "</ul>";
      }
      const d = el("article", "juez-card", '<div class="b-top"><span class="lado-tag J">J' + (k + 1) + "</span>" + chipModelo(id) + (j.sustituto ? '<span class="sust">↩ en lugar de ' + esc(nombreM(j.pedido)) + "</span>" : "") + (j.compite ? '<span class="sust" title="No alcanzaron modelos libres">también compite</span>' : "") + "</div>" + cuerpo);
      c.appendChild(d);
    });
  }
  function pintarMarcador(r) {
    $("#cMarcador").hidden = !r.agg;
    if (!r.agg) return;
    const eq = $("#equipos"); eq.innerHTML = "";
    if (r.equipos) {
      const g = r.equipos.ganador;
      eq.innerHTML = '<div class="equipos"><div class="eqp A ' + (g === "A" ? "gana" : "") + '"><span>🔴 Lado A</span><b>' + fmt(r.equipos.A) + "</b></div><div class=\"eqp B " + (g === "B" ? "gana" : "") + '"><span>🔵 Lado B</span><b>' + fmt(r.equipos.B) + '</b></div></div><div class="veredicto">' + (g === "A" ? "🔴" : "🔵") + " Gana el Lado " + g + "</div>";
    }
    const bs = $("#barras"); bs.innerHTML = "";
    r.agg.orden.forEach((et) => {
      const c = r.contendientes.find((x) => x.etiqueta === et); const f = r.agg.filas[et];
      const fila = el("div", "fila-bar lado-" + c.lado, '<div class="fb-n">' + (r.ganadorN === c.n ? "👑 " : "") + esc(nombreM(c.real)) + '</div><div class="bar grande"><div style="width:0%" data-w="' + (f.total * 10) + '"></div></div><b>' + fmt(f.total) + "</b>");
      bs.appendChild(fila);
    });
    requestAnimationFrame(() => requestAnimationFrame(() => $$("#barras .bar div").forEach((d) => { d.style.width = d.dataset.w + "%"; })));
    const ac = $("#acuerdo"); const a = r.agg;
    const buenos = r.jueces.filter((j) => j.estado === "listo");
    if (buenos.length < 2) ac.innerHTML = "🤝 Solo un juez respondió: sin comparación de acuerdo.";
    else {
      const picks = buenos.map((j) => { const x = r.contendientes.find((c) => c.etiqueta === j.datos.ganador); return nombreM(x && x.real); });
      ac.innerHTML = '<div class="ac-top"><span>🤝 Acuerdo de los jueces</span><b>' + a.acuerdo + '%</b></div><div class="bar grande ac"><div style="width:' + a.acuerdo + '%"></div></div><div class="ac-det">' + (a.ganadoresIguales ? "✅ Los dos eligieron al mismo ganador: <strong>" + esc(picks[0]) + "</strong>" : "⚖️ Discrepan: Juez 1 eligió <strong>" + esc(picks[0]) + "</strong>, Juez 2 eligió <strong>" + esc(picks[1]) + "</strong>") + "</div>";
    }
  }
  function pintarFinal(f, r) {
    const c = $("#cFinal");
    if (f.estado === "pendiente") { c.hidden = true; return; }
    const primera = c.hidden; c.hidden = false;
    $("#finalModelo").innerHTML = f.real ? "🧬 " + chipModelo(f.real) : "";
    const t = $("#finalTxt");
    if (f.estado === "fusionando") t.innerHTML = f.texto ? md(f.texto) + '<span class="cursor"></span>' : '<span class="puntos"><i></i><i></i><i></i></span> Mezclando lo mejor de cada una…';
    else if (f.estado === "error") t.innerHTML = '<div class="b-err">⚠️ No se pudo fusionar (' + esc(f.error) + ").</div>" + (f.respaldo ? "<p>Te dejo la respuesta ganadora:</p>" + md(f.texto) : "");
    else if (f.estado === "bloqueada") t.innerHTML = '<div class="b-err">🚫 ' + esc(f.error) + "</div>";
    else t.innerHTML = md(f.texto);
    const listo = f.estado !== "fusionando";
    ["btnCopiar", "btnCompartir", "btnRefusionar"].forEach((id) => { $("#" + id).disabled = !listo || (id !== "btnRefusionar" && !f.texto); });
    c.classList.toggle("lista", f.estado === "listo");
    if (primera && !reducido) setTimeout(() => c.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    else if (primera) c.scrollIntoView({ block: "start" });
  }

  function textoCompartir() {
    const r = ronda; if (!r) return "";
    const g = r.contendientes[r.ganadorN];
    return "⚔️ IA vs IA\nPregunta: " + r.prompt + "\n\n" + (r.fusion.texto || "") + (g ? "\n\n👑 Mejor individual: " + nombreM(g.real) : "") + "\n\nhttps://alfredo829-dot.github.io/ia-vs-ia/";
  }
  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); toast("Copiado ✅"); }
    catch (e) { const ta = el("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast("Copiado ✅"); } catch (x) { toast("No pude copiar"); } ta.remove(); }
  }
  $("#btnCopiar").onclick = () => copiar(ronda && ronda.fusion.texto || "");
  $("#btnCompartir").onclick = async () => {
    const t = textoCompartir();
    if (navigator.share) { try { await navigator.share({ title: "IA vs IA", text: t }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    copiar(t);
  };
  $("#btnRefusionar").onclick = async () => {
    if (!ronda || corriendo) return;
    corriendo = true; $("#btnRefusionar").disabled = true;
    await Arena.fusionar(ronda, cfgActual, hooks(), null, null, null);
    corriendo = false; Arena.guardarHistorial(ronda); setBotones();
  };

  function hooks() {
    return {
      onFase: (f) => { pintarEtapa(f); },
      onContendiente: (c) => programar("c" + c.n, () => pintarContendiente(c)),
      onJueces: (r) => programar("j", () => pintarJuecesRes(r)),
      onAgg: (r) => { r.contendientes.forEach((c) => c.estado !== "esperando" && pintarContendiente(c)); pintarJuecesRes(r); pintarMarcador(r); },
      onFusion: (f, r) => programar("f", () => pintarFinal(f, r)),
      onBloqueo: (b) => { mostrarError("🚫 El filtro +18 bloqueó tu pedido: habla de " + b.motivo + ". Reescríbelo con adultos ficticios y consensuados."); },
      onError: (m) => mostrarError(m)
    };
  }
  function mostrarError(t) { const e = $("#errArena"); e.textContent = t; e.hidden = !t; }
  function setBotones() {
    $("#btnPelear").disabled = corriendo; $("#btnRepetir").disabled = corriendo; $("#btnNueva").disabled = corriendo;
    $("#btnPelear").classList.toggle("ocupado", corriendo);
  }

  async function pelear(repetir) {
    if (corriendo) return;
    mostrarError("");
    const prompt = $("#prompt").value.trim();
    if (!repetir && prompt.length < 3) { mostrarError("Escribe tu pregunta o reto primero."); $("#prompt").focus(); return; }
    if (repetir && !cfgActual) return;
    sanear();
    const hay = estado.lados.A.ids.length + (estado.modo === "todas" ? 0 : estado.lados.B.ids.length);
    if (!repetir && (estado.modo === "todas" ? estado.lados.A.ids.length < 3 : (estado.lados.A.ids.length < MAX[estado.modo] || estado.lados.B.ids.length < MAX[estado.modo]))) { mostrarError("Elige los participantes (o toca 🎲 Al azar)."); return; }
    if (!lista().length) { mostrarError("No hay modelos disponibles. Ve a Ajustes."); return; }
    const cfg = repetir ? cfgActual : {
      prompt, modo: estado.modo, plus18: estado.plus18, largo: estado.largo,
      lados: JSON.parse(JSON.stringify(estado.lados)), juecesManual: estado.jm.slice(), fusionadorManual: estado.fus
    };
    if (repetir) cfg.signal = null;
    cfgActual = cfg;
    if (!repetir && cfg.plus18) { const bl = Filtro.revisar(cfg.prompt); if (bl) { hooks().onBloqueo(bl); return; } }
    ctrl = new AbortController(); cfg.signal = ctrl.signal;
    corriendo = true; setBotones();
    $("#resultado").hidden = false; $("#respuestas").innerHTML = ""; $("#juecesLista").innerHTML = ""; $("#cJueces").hidden = true; $("#cMarcador").hidden = true; $("#cFinal").hidden = true; $("#avisos").innerHTML = "";
    pintarEtapa("respuestas"); ronda = null;
    $("#etapas").scrollIntoView({ behavior: reducido ? "auto" : "smooth", block: "start" });
    animarVS(cfg);
    try {
      // la ronda se crea dentro de Arena.jugar; guardamos referencia al primer callback
      const h = hooks();
      const orig = h.onFase; h.onFase = (f, r) => { if (r) ronda = r; orig(f); };
      const oc = h.onContendiente; h.onContendiente = (c, r) => { if (r) ronda = r; oc(c); };
      const r = await Arena.jugar(cfg, h);
      ronda = r;
      if (r.bloqueada) { $("#resultado").hidden = true; }
      else {
        if (r.avisos && r.avisos.length) $("#avisos").innerHTML = r.avisos.map((a) => "<div>⚠️ " + esc(a) + "</div>").join("");
        const comp = r.jueces.filter((j) => j.compite).length; if (comp) $("#avisos").innerHTML += "<div>ℹ️ No hubo suficientes modelos libres: " + comp + " juez(ces) también compite(n).</div>";
        r.contendientes.forEach((c) => pintarContendiente(c)); pintarJuecesRes(r); pintarMarcador(r); pintarFinal(r.fusion, r);
      }
    } catch (e) { mostrarError("Algo falló en la ronda: " + (e && e.message)); }
    corriendo = false; setBotones();
  }
  $("#btnPelear").onclick = () => pelear(false);
  $("#btnRepetir").onclick = () => pelear(true);
  $("#btnNueva").onclick = () => { $("#resultado").hidden = true; $("#prompt").value = ""; window.scrollTo({ top: 0, behavior: reducido ? "auto" : "smooth" }); $("#prompt").focus(); };

  /* ---------- ranking / historial / ajustes ---------- */
  function pintarRanking() {
    const c = $("#rankLista"); const t = Arena.tablaRanking(); c.innerHTML = "";
    if (!t.length) { c.innerHTML = '<div class="vacio">Aún no hay peleas. ¡Haz tu primera ronda!</div>'; return; }
    t.forEach((r, i) => {
      c.appendChild(el("div", "rank-fila", '<div class="pos">' + (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1) + '</div><div class="rk-m">' + chipModelo(r.id) + '<div class="rk-s">' + r.victorias + " victorias · " + r.rondas + " rondas" + (r.juicios ? " · juez " + r.juicios + "×" : "") + '</div><div class="bar"><div style="width:' + r.prom * 10 + '%"></div></div></div><b>' + fmt(r.prom) + "</b>"));
    });
  }
  function pintarHistorial() {
    const c = $("#histLista"); const h = Arena.leerHistorial(); c.innerHTML = "";
    if (!h.length) { c.innerHTML = '<div class="vacio">Todavía no hay rondas guardadas.</div>'; return; }
    h.forEach((r) => {
      const d = el("details", "hist");
      const fecha = new Date(r.ts).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      d.innerHTML = "<summary><span>" + (r.plus18 ? "🔞 " : "") + esc(r.modo === "todas" ? "Todas" : r.modo.replace("v", " vs ")) + " · " + esc(fecha) + "</span><strong>" + esc(r.prompt.slice(0, 70)) + "</strong></summary>" +
        '<div class="h-final"><h4>🏆 Fusión</h4><div>' + md(r.fusion.texto || "(sin fusión)") + "</div></div>" +
        '<ul class="tot-j">' + r.contendientes.map((c) => "<li>" + (r.ganadorN === c.n ? "👑 " : "") + esc(nombreM(c.real)) + " " + (c.lado !== "T" ? "(" + c.lado + ") " : "") + "<b>" + (c.total != null ? fmt(c.total) : c.estado) + "</b></li>").join("") + "</ul>";
      c.appendChild(d);
    });
  }
  function pintarAjustes() {
    const k = Modelos.claves;
    $("#estadoLlaves").innerHTML = "<h3>🔑 Llaves</h3><ul class=\"lk\"><li>Groq: " + (k.groq.length ? "✅ " + k.groq.length + " llaves en rotación" : "❌ sin llaves") + "</li><li>Gemini: " + (k.gemini ? "✅" : "❌") + "</li><li>OpenRouter: " + (k.openrouter ? "✅" : "➖ opcional") + "</li><li>Pollinations: ✅ sin llave (a veces se niega en +18)</li></ul><p class=\"nota-chica\">" + lista().length + " modelos listos para pelear.</p>";
  }
  $("#btnGuardarOR").onclick = () => { const v = $("#inOR").value.trim(); if (!v) return; Modelos.guardarClaves({ openrouter: v }); $("#inOR").value = ""; toast("Llave guardada ✅"); sanear(); pintarLados(); pintarAjustes(); };
  $("#btnBorrarRank").onclick = () => { localStorage.removeItem("iaia_rank"); toast("Ranking borrado"); };
  $("#btnBorrarHist").onclick = () => { localStorage.removeItem("iaia_hist"); toast("Historial borrado"); };
  $("#btnSalir").onclick = () => { if (confirm("¿Borrar las llaves de este cel? Tendrás que poner la contraseña otra vez.")) { Modelos.borrarClaves(); localStorage.removeItem("iaia_sinllaves"); location.reload(); } };

  /* ---------- arranque ---------- */
  let arrancado = false;
  function arrancar() {
    if (arrancado) return; arrancado = true;
    leerPrefs();
    if (!["1v1", "2v2", "todas"].includes(estado.modo)) estado.modo = "1v1";
    $$("#segModo button").forEach((x) => x.classList.toggle("on", x.dataset.modo === estado.modo));
    pintarLargo(); aplicar18(); setBotones();
  }
  window.__iaia = { Modelos, Arena, Juez, Filtro, get ronda() { return ronda; } };
  if ("serviceWorker" in navigator && /^https:|^http:\/\/localhost/.test(location.href)) navigator.serviceWorker.register("sw.js").catch(() => {});
  verPuertas();
})();
