# Menú semanal FODMAP

App web (sin servidor, sin dependencias) para:

- **Menú semanal**: parte del menú del documento o genera uno variado; cada plato se puede **cambiar** (lista filtrada por momento del día o buscador) o sustituir **al azar**. Se puede añadir un acompañamiento y navegar entre semanas.
- **Lista de la compra** de la semana, agrupada por sección del súper, con tres estados por producto: **En la nevera / Comprar / Comprado**. Lo marcado "En la nevera" se mantiene en las semanas siguientes. Permite elegir el número de personas y copiar lo pendiente.
- **Portada** al abrir la app, con el botón ☰ (arriba a la izquierda) que despliega el menú de módulos.
- **Ayuda visual de 75 g de verdura**: las 9 fotos del mosaico de la página 5 del documento, una a una y tituladas, con visor para pasar de una a otra (botones o flechas del teclado).
- **Recetas** (36, con foto o ilustración, ingredientes y preparación) y **Alimentos** (permitidos, con límite, precaución y a evitar).

## Probarla en local

Abre `index.html` con doble clic. Los cambios se guardan en el navegador (localStorage): no se sincronizan entre dispositivos.

## Subirla a GitHub y publicarla

1. Crea un repositorio y sube **todo el contenido de esta carpeta** (incluidas `img/` y `data/`).
2. En el repositorio: **Settings → Pages → Build and deployment → Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En un par de minutos estará en `https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/`.

## Contenido

| Ruta | Qué es |
| --- | --- |
| `index.html`, `css/`, `js/` | La app. `js/logic.js` (menú y compra) no toca el DOM; `js/app.js` es la interfaz. |
| `data/menu_fodmap.xlsx` | Copia de la hoja de cálculo (Recetas, Ingredientes, Menú base, Alimentos, Compra). |
| `data/data.json`, `data/data.js` | Los datos que lee la app (`data.js` es el mismo contenido para poder abrir la app sin servidor). |
| `img/R01.jpg … R36.jpg` | Una imagen por receta, todas 480×320 (3:2). |
| `img/verduras/` | Las 9 fotos de la ayuda visual de 75 g de verdura (480×384). |
| `tools/xlsx_a_datos.py` | Regenera `data/data.json` y `data/data.js` desde la hoja. |

## Actualizar los datos desde la hoja

1. Descarga la hoja como `.xlsx` y guárdala como `data/menu_fodmap.xlsx`.
2. `pip install openpyxl` y, desde la raíz del repositorio: `python tools/xlsx_a_datos.py data/menu_fodmap.xlsx`.
3. Sube los cambios. El script lee las columnas por el nombre de su cabecera y avisa si una receta referenciada no existe.

La columna **Imagen** de la hoja guarda la ruta del archivo (`img/R01.jpg`); si cambias una imagen, sustituye ese archivo manteniendo el nombre y la proporción 3:2.

## Imágenes

- 14 recetas usan la **foto del documento** (la columna "Origen de la imagen" indica la página). La foto de las albóndigas en salsa de tomate (p. 11) se usa en R26 y R34. Las fotos se han recortado a 3:2 y se ha quitado la marca de agua de un blog en la de la mermelada.
- 22 recetas sin foto en el documento tienen una **ilustración generada**.
- Las fotos del documento son de terceros: si el repositorio va a ser público, conviene sustituirlas por fotos propias o ilustraciones.

## Avisos

- Las cantidades marcadas como **Estimada** en la hoja no vienen del documento. Revísalas.
- Es una herramienta de organización basada en el plan de tu dietista-nutricionista; no lo sustituye.
