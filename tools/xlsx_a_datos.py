# -*- coding: utf-8 -*-
"""Regenera data/data.json y data/data.js (los datos de la app) a partir de la hoja de cálculo.

Uso:  python tools/xlsx_a_datos.py data/menu_fodmap.xlsx
Requiere: pip install openpyxl
Las pestañas y columnas se leen por el NOMBRE de su cabecera, así que se pueden reordenar columnas.
"""
import json
import os
import sys

from openpyxl import load_workbook

CATALOGOS = {
    "momentos": ["Desayuno", "Media mañana", "Almuerzo", "Merienda", "Cena"],
    "dias": ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
    "estadosCompra": ["En la nevera", "Por comprar", "Comprado"],
    "categoriasSuper": ["Carnes y aves", "Pescados y mariscos", "Huevos y lácteos", "Verduras y hortalizas", "Frutas",
                        "Cereales, pan y pasta", "Conservas y legumbres", "Frutos secos y semillas",
                        "Aceites y salsas", "Especias y hierbas", "Bebidas", "Otros"],
}


def filas(ws):
    it = ws.iter_rows(values_only=True)
    cab = [str(c).strip() if c is not None else "" for c in next(it)]
    for fila in it:
        if all(v is None or str(v).strip() == "" for v in fila):
            continue
        yield {cab[i]: v for i, v in enumerate(fila) if i < len(cab) and cab[i]}


def txt(v):
    return "" if v is None else str(v).strip()


def numero(v):
    if v is None or str(v).strip() == "":
        return None
    return float(str(v).replace(",", "."))


def main(ruta):
    wb = load_workbook(ruta, data_only=True)
    recetas, nombres = [], {}
    for f in filas(wb["Recetas"]):
        rid = txt(f["ID"])
        nombres[rid] = txt(f["Receta"])
        recetas.append({
            "id": rid, "nombre": nombres[rid],
            "momentos": [m.strip() for m in txt(f["Momento del día"]).split(";") if m.strip()],
            "tipo": txt(f["Tipo de plato"]), "raciones": int(numero(f["Raciones"]) or 1),
            "tiempo": int(numero(f["Tiempo aprox. (min)"]) or 0), "proteina": txt(f["Proteína principal"]),
            "semillas": txt(f["Semillas (apoyo estreñimiento)"]) == "Sí",
            "preparacion": txt(f["Preparación (resumen)"]), "fodmap": txt(f["Notas FODMAP"]),
            "fuente": txt(f["Fuente"]), "imagen": txt(f["Imagen"]), "imagen_origen": txt(f["Origen de la imagen"]),
        })
    ingredientes = []
    for f in filas(wb["Ingredientes"]):
        rid = txt(f["ID receta"])
        if rid not in nombres:
            raise SystemExit("Ingredientes: la receta %r no existe en la pestaña Recetas" % rid)
        ingredientes.append({
            "receta_id": rid, "receta": nombres[rid], "ingrediente": txt(f["Ingrediente"]),
            "cantidad": numero(f["Cantidad"]), "unidad": txt(f["Unidad"]), "opcional": txt(f["Opcional"]) == "Sí",
            "categoria": txt(f["Categoría súper"]), "origen": txt(f["Origen cantidad"]), "nota": txt(f["Nota"]),
        })
    for r in recetas:
        r["ingredientes"] = [i["ingrediente"] for i in ingredientes if i["receta_id"] == r["id"]]
    menu = []
    for f in filas(wb["Menú base"]):
        pid, cid = txt(f["ID plato"]), txt(f["ID complemento"])
        for x in (pid, cid):
            if x and x not in nombres:
                raise SystemExit("Menú base: la receta %r no existe" % x)
        menu.append({"dia": txt(f["Día"]), "momento": txt(f["Momento"]), "opcion": txt(f["Opción"]), "id": pid,
                     "plato": nombres[pid], "comp_id": cid, "complemento": nombres.get(cid, ""), "nota": txt(f["Nota"])})
    alimentos = [{"categoria": txt(f["Categoría"]), "alimento": txt(f["Alimento"]), "estado": txt(f["Estado"]),
                  "limite": txt(f["Límite por toma"]), "nota": txt(f["Nota"])} for f in filas(wb["Alimentos"])]

    datos = {"recetas": recetas, "ingredientes": ingredientes, "menuBase": menu, "alimentos": alimentos, "catalogos": CATALOGOS}
    carpeta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
    with open(os.path.join(carpeta, "data.json"), "w", encoding="utf-8") as fh:
        json.dump(datos, fh, ensure_ascii=False, indent=1)
    with open(os.path.join(carpeta, "data.js"), "w", encoding="utf-8") as fh:
        fh.write("// Generado a partir de data.json. No editar a mano: edita la hoja y ejecuta tools/xlsx_a_datos.py\n")
        fh.write("window.FODMAP_DATA = ")
        json.dump(datos, fh, ensure_ascii=False, indent=1)
        fh.write(";\n")
    print("OK: %d recetas, %d ingredientes, %d platos en el menú base, %d alimentos"
          % (len(recetas), len(ingredientes), len(menu), len(alimentos)))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
