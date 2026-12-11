"""Prueba rápida de las páginas internas SIN tocar los datos reales.

Simula las respuestas de Apps Script, entra con una contraseña cualquiera,
recorre todas las vistas de Turnos y del Panel en celular (390 px) y
escritorio (1440 px), y avisa si la página tira algún error de JavaScript.

Uso (desde la carpeta del repo):
    pip install playwright && python -m playwright install chromium   # una sola vez
    python .claude/pruebas/prueba-rapida.py

Las capturas quedan en .claude/pruebas/capturas/ (no se publican).
Los datos de ejemplo son inventados: nunca pongas clientes reales acá.
"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).resolve().parent / "capturas"
OUT.mkdir(exist_ok=True)


def turno(id, **k):
    d = dict(id=id, kind="turno", estado="asignado", tipo="SG", nombre="Cliente " + id,
             tecnico="Gabriel Tula", fecha="2026-12-14", ingreso="2026-12-10", telefono="381 555-1234",
             clienteId="c1", producto="LAV", marca="LG", zona="Yerba Buena", mod=1)
    d.update(k)
    return d


TURNOS = {"cfg": {"tecnicos": ["Gabriel Tula", "Marcelo", "Jorge"], "inactivos": []},
          "items": [{"id": "c1", "kind": "cliente", "nombre": "Cliente de prueba", "telefono": "381 555-1234"},
                    turno("t1"), turno("t2", estado="pendiente", tecnico="", fecha=""),
                    turno("t3", estado="hecho", sol="ok", fecha="2026-12-09"),
                    turno("f1", flete="retiro", tipo="FL", tecnico="Fletero", fleteMonto=15000)]}
PANEL = {"cfg": {}, "personal": [{"id": "p1", "nombre": "Gabriel Tula", "rol": "tecnico", "pctSin": 50, "pctCon": 50, "activo": True}],
         "trabajos": [], "fletes": [], "liquidaciones": [], "asistencias": []}

VISTAS_TURNOS = ["hoy", "inicio", "agenda", "confirmar", "presu", "repuesto", "fletes", "fuera",
                 "taller", "informe", "clientes", "ajustes"]


def simular(page, datos):
    def responder(route):
        body = json.loads(route.request.post_data or "{}")
        res = {"ok": True, "data": datos, "version": 5} if body.get("action") == "load" else {"ok": True, "version": 6}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(res))
    page.route("**/script.google.com/**", responder)


def probar(pw, pagina, datos, ancho):
    b = pw.chromium.launch()
    page = b.new_page(viewport={"width": ancho, "height": 900})
    errores = []
    page.on("pageerror", lambda e: errores.append(str(e)))
    simular(page, datos)
    page.goto((REPO / pagina / "index.html").as_uri())
    page.fill("#pw1", "prueba")
    page.click("#loginBtn")
    page.wait_for_timeout(1500)
    if pagina == "turnos":
        for v in VISTAS_TURNOS:
            page.evaluate(f"go('{v}')")
            page.wait_for_timeout(150)
            page.screenshot(path=str(OUT / f"turnos-{v}-{ancho}.png"))
    else:
        for tab in page.locator(".tab[data-v]").all():
            tab.click()
            page.wait_for_timeout(150)
            page.screenshot(path=str(OUT / f"panel-{tab.get_attribute('data-v')}-{ancho}.png"))
    b.close()
    return errores


with sync_playwright() as pw:
    fallas = 0
    for pagina, datos in (("turnos", TURNOS), ("panel", PANEL)):
        for ancho in (390, 1440):
            errores = probar(pw, pagina, datos, ancho)
            fallas += len(errores)
            print(f"{pagina} {ancho}px: {'OK' if not errores else 'ERRORES'}")
            for e in errores:
                print("   ", e)
    print(f"Capturas en {OUT}")
    sys.exit(1 if fallas else 0)
