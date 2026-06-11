# Exposoma laboral · Panel interactivo (Europa)

Panel web **estático e interactivo** para que la dirección de prevención explore los
datos del exposoma laboral: cómo afectan los distintos riesgos a cada ocupación,
**cómo se combinan varios riesgos**, su **evolución temporal (2011–2021)** y la
**comparativa entre países**, con foco en el **mercado español**.

Construido solo con **HTML, CSS y JavaScript** (sin frameworks ni backend) y una
única librería de gráficos (Chart.js, incluida localmente). Pensado para alojarse
en **GitHub Pages**.

## Contenido

| Archivo | Descripción |
|---|---|
| `index.html` | Estructura del panel |
| `styles.css` | Estilos (tema oscuro, responsive) |
| `app.js` | Lógica, filtros y gráficos |
| `data.json` | Datos precalculados (≈3,4 MB) que consume el panel |
| `vendor/chart.umd.min.js` | Chart.js 4 (local, sin CDN externo) |
| `build_data.py` | Script que convierte el CSV original a `data.json` |
| `exposoma-europa.csv` | Datos de origen (exportados del Excel original) |

## Cómo usarlo en local

El panel carga `data.json` mediante `fetch`, por lo que necesita servirse vía HTTP
(abrir `index.html` con doble clic **no** funciona por las restricciones del navegador).

```bash
python -m http.server 5510
# Abrir http://127.0.0.1:5510/index.html
```

## Publicar en GitHub Pages

1. Sube todos los archivos al repositorio (rama `main`).
2. En el repositorio: **Settings → Pages**.
3. En *Build and deployment*, selecciona **Deploy from a branch**.
4. Elige la rama `main` y la carpeta `/ (root)`. Guarda.
5. En unos minutos estará disponible en `https://<usuario>.github.io/<repo>/`.

> El archivo `.nojekyll` evita que GitHub procese el sitio con Jekyll.
> Para un despliegue más ligero basta con subir `index.html`, `styles.css`,
> `app.js`, `data.json` y la carpeta `vendor/` (el CSV y el script Python son opcionales).

## Regenerar los datos

Si cambia el CSV de origen, vuelve a generar `data.json`:

```bash
python build_data.py
```

## Sobre los datos

Matriz empleo-exposición (JEM) europea con:

- **Países:** Alemania, España, Francia, Italia, Reino Unido (el archivo de
  origen solo contiene estos 5 países; `build_data.py` integra automáticamente
  cualquier país adicional que aparezca si se aporta una fuente ampliada)
- **Años:** 2011–2021 (2022 **no existe** en el origen; 2023 se excluye, ver notas abajo)
- **Sexo:** hombres / mujeres
- **289 ocupaciones** (clasificación ISCO-88, 4 dígitos), con nombres traducidos al español
- **13 agentes** en 4 dominios: químico/mineral, físico, ergonómico y psicosocial
- **Nivel de intensidad:** bajo / medio / alto (los factores psicosociales se registran sin nivel)

**Prevalencia** = trabajadores expuestos ÷ población de referencia del país (la
columna `total_pop` del origen, ~población total, no la población ocupada).
Las vistas por ocupación usan el número absoluto de trabajadores expuestos
(no se dispone del tamaño exacto de cada ocupación, por lo que no se calculan
prevalencias por ocupación).

### Nota de calidad de datos: año 2023 excluido

El archivo de origen incluye un bloque de 2023 con la población en una escala
~450× mayor (miles de millones, físicamente imposible) y prevalencias superiores
al 99 %. Esos valores son claramente erróneos y distorsionan la serie temporal,
por lo que `build_data.py` **excluye 2023** (variable `SKIP_YEARS`). Si en el
futuro se corrige el origen, basta con vaciar ese conjunto y regenerar.

### Nota sobre 2022

El año **2022 no figura en absoluto** en el archivo de origen: no es una
exclusión del panel, sino una ausencia en los datos de partida. Por eso la serie
temporal salta de 2021 a (el excluido) 2023.

## Atribución y aviso legal

**Fuente de datos:** EuroJEM (European Job-Exposure Matrix), desarrollada en el marco
del proyecto **EPHOR — Exposome Project for Health and Occupational Research**
(Karolinska Institutet). Proyecto financiado por el programa **Horizonte 2020 de la
Unión Europea**, en virtud del acuerdo de subvención n.º **874703**.

Los datos están codificados según **ISCO-88(COM)** y son **estimaciones modelizadas**,
con una cobertura concentrada en **Europa Occidental y del Norte** (este export incluye
solo Alemania, España, Francia, Italia y Reino Unido). El año **2023 se ha excluido**
por presentar valores anómalos en el archivo de origen.

Este panel es una **visualización independiente** con fines informativos y educativos,
**sin afiliación ni respaldo oficial** de EPHOR, EuroJEM ni el Karolinska Institutet, y
no representa opiniones oficiales de la Comisión Europea. Los datos se ofrecen «tal cual»,
sin garantía de exactitud, exhaustividad o adecuación a un fin concreto, y no deben
emplearse como única base para decisiones clínicas, regulatorias o de prevención de
riesgos laborales.

> El uso de los datos de EuroJEM puede estar sujeto a sus condiciones
> (solicitudes: <eurojem@ki.se>). Más información del proyecto:
> <https://www.ephor-project.eu/>
