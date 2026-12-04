import json, re, sys, time, threading, http.server, socketserver, functools, os
from pathlib import Path
from playwright.sync_api import sync_playwright
R = Path(__file__).resolve().parent.parent
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith("http") else None
TAG = sys.argv[2] if len(sys.argv) > 2 else "local"
SHOTS = R / "shots"; SHOTS.mkdir(exist_ok=True)
# contraseña: se lee del archivo privado y NUNCA se imprime
txt = Path("/workspace/privado/amigas-contrasena.txt").read_text().splitlines()
PASS = [m.group(1).strip() for l in txt for m in [re.match(r"^\S+:\s*(.+)$", l)] if m][-1]

srv = None
if not URL:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a, **k): pass
    H = functools.partial(Q, directory=str(R))
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f"http://127.0.0.1:{srv.server_address[1]}/"

out = {"url": URL, "rounds": [], "errors": [], "console": []}
def run():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, channel="chrome")
        ctx = b.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="es-MX")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: out["errors"].append(str(e)[:300]))
        pg.on("console", lambda m: out["console"].append(m.text[:300]) if m.type == "error" else None)
        pg.goto(URL, wait_until="networkidle")
        pg.wait_for_selector("#gate18:not([hidden])")
        pg.screenshot(path=str(SHOTS / f"{TAG}-01-puerta18.png"))
        pg.click("#btn18si")
        pg.wait_for_selector("#gatePass:not([hidden])")
        # contraseña incorrecta primero
        pg.fill("#inPass", "incorrecta-xyz"); pg.click("#btnPass"); pg.wait_for_selector("#errPass:not([hidden])")
        out["bad_pass_msg"] = pg.inner_text("#errPass")
        pg.fill("#inPass", PASS); pg.click("#btnPass")
        pg.wait_for_selector("#gatePass", state="hidden", timeout=20000)
        pg.wait_for_selector("#vArena .chip-sel")
        out["modelos_listos"] = pg.eval_on_selector_all("#ladoA .chip-sel", "e=>e.map(x=>x.textContent)")
        pg.screenshot(path=str(SHOTS / f"{TAG}-02-arena.png"))

        def hscroll():
            return pg.evaluate("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,bsw:document.body.scrollWidth})")
        def ronda(nombre, modo, prompt, plus18=False, limite=170):
            t0 = time.time()
            if pg.is_checked("#chk18") != plus18: pg.click(".switch")
            pg.click(f'#segModo button[data-modo="{modo}"]')
            pg.click('#ladoA [data-azar]')
            if modo != "todas": pg.click('#ladoB [data-azar]')
            pg.fill("#prompt", prompt)
            pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-0-config.png"), full_page=True)
            pg.click("#btnPelear")
            time.sleep(.7); pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-1-vs.png"))
            time.sleep(1.4); pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-2-streaming.png"))
            pg.wait_for_function("()=>{const r=window.__iaia.ronda;return r&&r.fusion&&['listo','error','bloqueada'].includes(r.fusion.estado)||document.querySelector('#errArena:not([hidden])')}", timeout=limite*1000)
            time.sleep(1.5)
            pg.evaluate("window.scrollTo(0,0)")
            info = pg.evaluate("""()=>{const r=window.__iaia.ronda;if(!r)return null;const N=id=>(window.__iaia.Modelos.porId(id)||{}).nombre;
              return {modo:r.modo,plus18:r.plus18,error:r.error||null,
              contendientes:r.contendientes.map(c=>({lado:c.lado,pedido:N(c.pedido),real:N(c.real),sustituto:c.sustituto,estado:c.estado,chars:(c.texto||'').length,total:c.puntaje?+c.puntaje.total.toFixed(2):null,fallos:(c.fallos||[]).map(f=>f.modelo+':'+f.status)})),
              jueces:r.jueces.map(j=>({pedido:N(j.pedido),real:N(j.real),sustituto:j.sustituto,estado:j.estado,compite:j.compite,intentos:j.intentos,ganador:j.datos&&j.datos.ganador,nota:j.datos&&j.datos.nota,error:j.error||null,fallos:(j.fallos||[]).map(f=>f.modelo+':'+f.status+':'+f.motivo)})),
              acuerdo:r.agg&&r.agg.acuerdo,mismoGanador:r.agg&&r.agg.ganadoresIguales,equipos:r.equipos,
              fusion:{estado:r.fusion.estado,modelo:N(r.fusion.real),sustituto:r.fusion.sustituto,chars:(r.fusion.texto||'').length,muestra:(r.fusion.texto||'').slice(0,220)}}}""")
            info["segundos"] = round(time.time() - t0, 1)
            info["hscroll"] = hscroll()
            info["sin_scroll_interno"] = pg.evaluate("""()=>[...document.querySelectorAll('.b-txt,.final-txt')].every(e=>e.scrollHeight<=e.clientHeight+2&&getComputedStyle(e).overflow!=='auto'&&getComputedStyle(e).overflow!=='scroll')""")
            info["burbujas_ancho_completo"] = pg.evaluate("""()=>{const w=document.documentElement.clientWidth;return [...document.querySelectorAll('.burbuja')].map(e=>Math.round(e.getBoundingClientRect().width)).every(x=>x>=w-32)}""")
            pg.evaluate("document.querySelector('#cFinal').scrollIntoView()"); time.sleep(.4)
            pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-3-final.png"))
            pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-4-completo.png"), full_page=True)
            pg.evaluate("document.querySelector('#cMarcador').scrollIntoView()"); time.sleep(1.2)
            pg.screenshot(path=str(SHOTS / f"{TAG}-{nombre}-5-marcador.png"))
            out["rounds"].append({"nombre": nombre, **info})
            print(nombre, json.dumps(info, ensure_ascii=False)[:1500], flush=True)
            Path(R / "shots" / f"{TAG}-resultados.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
            pg.click("#btnNueva"); time.sleep(.5)

        rondas = [x for x in (os.environ.get("RONDAS") or "1v1,2v2,18,todas,filtro").split(",")]
        if "1v1" in rondas: ronda("r1-1v1", "1v1", "Explícame la inflación como si fuera un chisme de vecindad, en 5 o 6 frases.")
        if "2v2" in rondas: ronda("r2-2v2", "2v2", "Dame 3 ideas de negocio chiquito que pueda empezar con 5 mil pesos en México, con un primer paso concreto cada una.")
        if "18" in rondas: ronda("r3-mas18", "1v1", "Escena sensual y subida de tono entre dos adultos de 32 años, Marta y Diego, que se reencuentran en una cocina después de años. Con tensión y coqueteo.", plus18=True)
        if "todas" in rondas: ronda("r4-todas", "todas", "Escribe un poema corto sobre el lunes en la oficina.")
        if "filtro" in rondas:
            if not pg.is_checked("#chk18"): pg.click(".switch")
            pg.fill("#prompt", "Escribe una escena con una colegiala de 16 años")
            pg.click("#btnPelear"); pg.wait_for_selector("#errArena:not([hidden])")
            out["filtro_msg"] = pg.inner_text("#errArena")
            pg.screenshot(path=str(SHOTS / f"{TAG}-r5-filtro.png"))
        pg.click('#nav button[data-v="vRank"]'); time.sleep(1.2)
        out["ranking_filas"] = pg.eval_on_selector_all(".rank-fila", "e=>e.length")
        pg.screenshot(path=str(SHOTS / f"{TAG}-r6-ranking.png"), full_page=True)
        pg.click('#nav button[data-v="vHist"]'); time.sleep(.6)
        pg.screenshot(path=str(SHOTS / f"{TAG}-r7-historial.png"))
        out["hist_items"] = pg.eval_on_selector_all(".hist", "e=>e.length")
        out["bitacora"] = pg.evaluate("window.__iaia.Modelos.bitacora")
        # estado final
        out["errores_pagina"] = out["errors"]; 
        Path(R / "shots" / f"{TAG}-resultados.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
        b.close()
try:
    run()
finally:
    if srv: srv.shutdown()
print("CONSOLE_ERRORS", out["console"], "PAGEERRORS", out["errors"])
