"""
Agrega el CSV crudo de la matriz empleo-exposición (JEM) europea
en un JSON compacto para el dashboard interactivo.
"""
import csv
import json
from collections import defaultdict

SRC = "exposoma-europa.csv"
OUT = "data.json"

# Años a excluir por datos anómalos en el archivo de origen.
# 2023 trae la población activa en una escala ~450x mayor (miles de millones,
# físicamente imposible) y prevalencias >99%, lo que corrompe la serie temporal.
SKIP_YEARS = {"2023"}

# Etiquetas legibles
COUNTRY_NAMES = {
    "DE": "Alemania",
    "ES": "España",
    "FR": "Francia",
    "IT": "Italia",
    "UK": "Reino Unido",
}
SEX_NAMES = {"1": "Hombres", "2": "Mujeres"}

# Sustancias clasificadas por dominio
DOMAIN = {
    "Crystalline silica": "Químico/Mineral",
    "Diesel engine exhaust": "Químico/Mineral",
    "Nickel": "Químico/Mineral",
    "Wood dust": "Químico/Mineral",
    "Ultraviolet radiation": "Físico",
    "Noise": "Físico",
    "Heavy lifting": "Ergonómico",
    "Forward bent posture": "Ergonómico",
    "Hand above shoulder": "Ergonómico",
    "Kneeling and squatting": "Ergonómico",
    "Fast breathing": "Ergonómico",
    "Decision authority": "Psicosocial",
    "Job Demand": "Psicosocial",
}
SUBSTANCE_ES = {
    "Crystalline silica": "Sílice cristalina",
    "Diesel engine exhaust": "Gases de motor diésel",
    "Nickel": "Níquel",
    "Wood dust": "Polvo de madera",
    "Ultraviolet radiation": "Radiación ultravioleta",
    "Noise": "Ruido",
    "Heavy lifting": "Cargas pesadas",
    "Forward bent posture": "Postura inclinada",
    "Hand above shoulder": "Brazos por encima del hombro",
    "Kneeling and squatting": "Arrodillarse / agacharse",
    "Fast breathing": "Respiración acelerada",
    "Decision authority": "Autonomía de decisión",
    "Job Demand": "Exigencia laboral",
}

# Traducción de ocupaciones ISCO-88 (CIUO-88) al español
ISCO_ES = {
    "100": "Fuerzas armadas",
    "1110": "Legisladores y altos cargos de la Administración pública",
    "1141": "Altos cargos de organizaciones de partidos políticos",
    "1142": "Altos cargos de organizaciones empresariales, sindicales y de intereses económicos",
    "1143": "Altos cargos de organizaciones humanitarias y de intereses específicos",
    "1210": "Directores y gerentes generales",
    "1221": "Directores de producción y operaciones en agricultura, caza, silvicultura y pesca",
    "1222": "Directores de producción y operaciones en manufactura",
    "1223": "Directores de producción y operaciones en construcción",
    "1226": "Directores de producción y operaciones en transporte, almacenamiento y comunicaciones",
    "1227": "Directores de producción y operaciones en empresas de servicios",
    "1229": "Directores de producción y operaciones no clasificados bajo otros epígrafes",
    "1231": "Directores de finanzas y administración",
    "1232": "Directores de personal y relaciones laborales",
    "1233": "Directores de ventas y marketing",
    "1234": "Directores de publicidad y relaciones públicas",
    "1237": "Directores de investigación y desarrollo",
    "1311": "Gerentes de pequeñas empresas en agricultura, caza, silvicultura y pesca",
    "1314": "Gerentes de pequeñas empresas de comercio al por mayor y al por menor",
    "1315": "Gerentes de pequeñas empresas de restauración y hostelería",
    "1317": "Gerentes de pequeñas empresas de servicios a empresas",
    "1319": "Gerentes de pequeñas empresas no clasificados bajo otros epígrafes",
    "2111": "Físicos y astrónomos",
    "2112": "Meteorólogos",
    "2113": "Químicos",
    "2114": "Geólogos y geofísicos",
    "2122": "Estadísticos",
    "2131": "Diseñadores, analistas y programadores de sistemas informáticos",
    "2139": "Profesionales de la informática no clasificados bajo otros epígrafes",
    "2141": "Arquitectos y urbanistas",
    "2142": "Ingenieros civiles",
    "2143": "Ingenieros eléctricos",
    "2144": "Ingenieros en electrónica y telecomunicaciones",
    "2145": "Ingenieros mecánicos",
    "2146": "Ingenieros químicos",
    "2147": "Ingenieros de minas y metalúrgicos",
    "2148": "Cartógrafos y topógrafos",
    "2149": "Arquitectos, ingenieros y afines no clasificados bajo otros epígrafes",
    "2211": "Biólogos, botánicos, zoólogos y afines",
    "2212": "Farmacólogos, patólogos y afines",
    "2213": "Agrónomos y afines",
    "2221": "Médicos",
    "2222": "Dentistas",
    "2223": "Veterinarios",
    "2224": "Farmacéuticos",
    "2230": "Profesionales de enfermería y partería",
    "2310": "Profesores de universidad y enseñanza superior",
    "2320": "Profesores de enseñanza secundaria",
    "2332": "Profesores de educación infantil",
    "2340": "Profesores de educación especial",
    "2351": "Especialistas en métodos pedagógicos",
    "2359": "Otros profesionales de la enseñanza no clasificados bajo otros epígrafes",
    "2411": "Contables",
    "2412": "Profesionales de recursos humanos y orientación laboral",
    "2419": "Profesionales de organización de empresas no clasificados bajo otros epígrafes",
    "2421": "Abogados",
    "2422": "Jueces",
    "2429": "Profesionales del derecho no clasificados bajo otros epígrafes",
    "2431": "Archiveros y conservadores",
    "2432": "Bibliotecarios y documentalistas",
    "2441": "Economistas",
    "2442": "Sociólogos, antropólogos y afines",
    "2443": "Filósofos, historiadores y politólogos",
    "2444": "Filólogos, traductores e intérpretes",
    "2445": "Psicólogos",
    "2446": "Profesionales del trabajo social",
    "2451": "Escritores, periodistas y otros autores",
    "2452": "Escultores, pintores y artistas afines",
    "2453": "Compositores, músicos y cantantes",
    "2454": "Coreógrafos y bailarines",
    "2455": "Actores y directores de cine, teatro y afines",
    "2460": "Profesionales religiosos",
    "3111": "Técnicos en ciencias físicas y químicas",
    "3112": "Técnicos en ingeniería civil",
    "3113": "Técnicos en ingeniería eléctrica",
    "3114": "Técnicos en electrónica y telecomunicaciones",
    "3115": "Técnicos en ingeniería mecánica",
    "3116": "Técnicos en ingeniería química",
    "3117": "Técnicos en minería y metalurgia",
    "3118": "Delineantes",
    "3119": "Técnicos en ciencias físicas e ingeniería no clasificados bajo otros epígrafes",
    "3121": "Asistentes informáticos",
    "3122": "Operadores de equipos informáticos",
    "3123": "Controladores de robots industriales",
    "3131": "Fotógrafos y operadores de equipos de grabación de imagen y sonido",
    "3132": "Operadores de equipos de radiodifusión y telecomunicaciones",
    "3133": "Operadores de equipos médicos",
    "3141": "Maquinistas navales",
    "3142": "Oficiales de cubierta y prácticos",
    "3143": "Pilotos de aviación y afines",
    "3144": "Controladores de tráfico aéreo",
    "3145": "Técnicos de seguridad del tráfico aéreo",
    "3151": "Inspectores de edificación e incendios",
    "3152": "Inspectores de seguridad, salud y calidad",
    "3211": "Técnicos en ciencias biológicas",
    "3212": "Técnicos agrónomos y forestales",
    "3221": "Asistentes médicos",
    "3223": "Dietistas y nutricionistas",
    "3224": "Optometristas y ópticos",
    "3225": "Auxiliares de odontología",
    "3226": "Fisioterapeutas y afines",
    "3227": "Auxiliares de veterinaria",
    "3228": "Auxiliares de farmacia",
    "3229": "Técnicos sanitarios (excepto enfermería) no clasificados bajo otros epígrafes",
    "3231": "Técnicos en enfermería",
    "3232": "Técnicos en partería",
    "3310": "Maestros de enseñanza primaria",
    "3340": "Otros técnicos de la enseñanza",
    "3411": "Agentes de bolsa y corredores de finanzas",
    "3412": "Agentes de seguros",
    "3413": "Agentes inmobiliarios",
    "3415": "Representantes comerciales y técnicos de ventas",
    "3416": "Compradores",
    "3417": "Tasadores y subastadores",
    "3419": "Técnicos de finanzas y ventas no clasificados bajo otros epígrafes",
    "3421": "Corredores de comercio",
    "3422": "Agentes de aduanas y transitarios",
    "3423": "Agentes de empleo y contratistas de mano de obra",
    "3431": "Secretarios administrativos y afines",
    "3432": "Técnicos jurídicos y afines",
    "3433": "Tenedores de libros",
    "3434": "Técnicos en estadística y matemáticas",
    "3441": "Inspectores de aduanas y fronteras",
    "3442": "Funcionarios de tributos e impuestos",
    "3443": "Funcionarios de prestaciones sociales",
    "3444": "Funcionarios de licencias y permisos",
    "3449": "Técnicos de la Administración pública no clasificados bajo otros epígrafes",
    "3450": "Inspectores de policía y detectives",
    "3460": "Técnicos en trabajo social",
    "3471": "Decoradores y diseñadores comerciales",
    "3472": "Locutores de radio, televisión y afines",
    "3474": "Payasos, magos, acróbatas y afines",
    "3475": "Deportistas y profesionales del deporte",
    "3480": "Auxiliares del culto religioso",
    "4111": "Taquígrafos y mecanógrafos",
    "4113": "Operadores de introducción de datos",
    "4115": "Secretarios",
    "4121": "Empleados de contabilidad",
    "4122": "Empleados de servicios estadísticos y financieros",
    "4131": "Empleados de almacén y existencias",
    "4132": "Empleados de control de producción",
    "4133": "Empleados de servicios de transporte",
    "4141": "Empleados de biblioteca y archivo",
    "4142": "Carteros y clasificadores de correo",
    "4143": "Empleados de codificación y corrección de pruebas",
    "4190": "Otros empleados de oficina",
    "4211": "Cajeros y taquilleros",
    "4212": "Cajeros de banca y otros empleados de ventanilla",
    "4213": "Corredores de apuestas y crupieres",
    "4215": "Cobradores y afines",
    "4221": "Empleados de agencias de viajes",
    "4222": "Recepcionistas y empleados de información",
    "4223": "Telefonistas",
    "5111": "Auxiliares de viaje y azafatas",
    "5112": "Revisores de transporte",
    "5113": "Guías de turismo",
    "5121": "Gobernantas y mayordomos",
    "5122": "Cocineros",
    "5123": "Camareros y barman",
    "5131": "Cuidadores de niños",
    "5132": "Cuidadores en instituciones",
    "5133": "Cuidadores a domicilio",
    "5139": "Trabajadores de cuidados personales no clasificados bajo otros epígrafes",
    "5141": "Peluqueros, barberos y esteticistas",
    "5142": "Acompañantes y ayudas de cámara",
    "5143": "Empleados de funerarias y embalsamadores",
    "5149": "Otros trabajadores de servicios personales",
    "5161": "Bomberos",
    "5162": "Agentes de policía",
    "5163": "Funcionarios de prisiones",
    "5169": "Trabajadores de servicios de protección no clasificados bajo otros epígrafes",
    "5210": "Modelos de moda y publicidad",
    "5220": "Vendedores de comercios, puestos y mercados",
    "6111": "Agricultores de cultivos extensivos y hortalizas",
    "6112": "Jardineros y horticultores de vivero",
    "6121": "Ganaderos de leche y otros productores pecuarios",
    "6122": "Avicultores",
    "6129": "Productores de animales no clasificados bajo otros epígrafes",
    "6130": "Productores agrícolas y ganaderos",
    "6141": "Trabajadores forestales y leñadores",
    "6151": "Trabajadores de acuicultura",
    "6152": "Pescadores de aguas interiores y costeras",
    "6153": "Pescadores de altura",
    "6154": "Cazadores y tramperos",
    "7111": "Mineros y canteros",
    "7112": "Artilleros y dinamiteros",
    "7122": "Albañiles y mamposteros",
    "7123": "Encofradores y operarios de hormigón",
    "7124": "Carpinteros de obra y de taller",
    "7129": "Oficiales de estructuras de edificación no clasificados bajo otros epígrafes",
    "7131": "Techadores",
    "7132": "Soladores y alicatadores",
    "7133": "Yeseros y escayolistas",
    "7134": "Instaladores de material aislante",
    "7135": "Cristaleros (instaladores de vidrio)",
    "7136": "Fontaneros e instaladores de tuberías",
    "7137": "Electricistas de obra y afines",
    "7141": "Pintores y afines",
    "7143": "Limpiadores de fachadas y estructuras",
    "7211": "Moldeadores y macheros de metal",
    "7212": "Soldadores y oxicortadores",
    "7213": "Chapistas y caldereros",
    "7214": "Montadores de estructuras metálicas",
    "7215": "Aparejadores y empalmadores de cables",
    "7216": "Buzos y trabajadores submarinos",
    "7221": "Herreros y forjadores",
    "7222": "Matriceros y afines",
    "7224": "Pulidores y afiladores de metal",
    "7231": "Mecánicos de vehículos de motor",
    "7232": "Mecánicos de motores de aeronaves",
    "7233": "Mecánicos de maquinaria agrícola e industrial",
    "7241": "Mecánicos e instaladores eléctricos",
    "7242": "Mecánicos e instaladores electrónicos",
    "7245": "Instaladores y reparadores de líneas eléctricas",
    "7311": "Fabricantes de instrumentos de precisión",
    "7312": "Fabricantes y afinadores de instrumentos musicales",
    "7313": "Joyeros y orfebres",
    "7321": "Alfareros y afines",
    "7322": "Sopladores y cortadores de vidrio",
    "7324": "Pintores decoradores de vidrio y cerámica",
    "7331": "Artesanos de la madera y materiales afines",
    "7341": "Cajistas y componedores",
    "7344": "Trabajadores de laboratorio fotográfico",
    "7345": "Encuadernadores",
    "7411": "Carniceros, pescaderos y preparadores de alimentos",
    "7412": "Panaderos, pasteleros y confiteros",
    "7413": "Trabajadores de productos lácteos",
    "7414": "Conserveros de frutas y hortalizas",
    "7415": "Catadores y clasificadores de alimentos y bebidas",
    "7416": "Preparadores de tabaco y elaboradores de productos del tabaco",
    "7421": "Tratadores de madera",
    "7422": "Ebanistas y afines",
    "7424": "Cesteros, cepilleros y afines",
    "7432": "Tejedores y afines",
    "7433": "Sastres, modistas y sombrereros",
    "7435": "Patronistas y cortadores de tela y cuero",
    "7436": "Costureros, bordadores y afines",
    "7437": "Tapiceros y afines",
    "7441": "Curtidores y peleteros",
    "7442": "Zapateros y afines",
    "8111": "Operadores de instalaciones mineras",
    "8112": "Operadores de plantas de tratamiento de minerales y piedra",
    "8113": "Sondistas y perforadores de pozos",
    "8122": "Operadores de hornos de fundición y laminado de metal",
    "8131": "Operadores de hornos de vidrio y cerámica",
    "8141": "Operadores de plantas de procesamiento de madera",
    "8143": "Operadores de plantas de fabricación de papel",
    "8151": "Operadores de máquinas de trituración, molienda y mezcla química",
    "8152": "Operadores de plantas de tratamiento térmico químico",
    "8155": "Operadores de refinerías de petróleo y gas natural",
    "8161": "Operadores de centrales de producción de energía",
    "8162": "Operadores de máquinas de vapor y calderas",
    "8163": "Operadores de incineradoras y plantas de tratamiento de agua",
    "8211": "Operadores de máquinas herramienta",
    "8212": "Operadores de máquinas de cemento y productos minerales",
    "8223": "Operadores de máquinas de acabado y recubrimiento de metal",
    "8231": "Operadores de máquinas de productos de caucho",
    "8232": "Operadores de máquinas de productos de plástico",
    "8240": "Operadores de máquinas de productos de madera",
    "8253": "Operadores de máquinas de productos de papel",
    "8261": "Operadores de máquinas de preparación de fibras e hilado",
    "8262": "Operadores de telares y máquinas de tejer",
    "8263": "Operadores de máquinas de coser",
    "8264": "Operadores de máquinas de blanqueo y tintura",
    "8265": "Operadores de máquinas de preparación de pieles y cuero",
    "8266": "Operadores de máquinas de calzado",
    "8269": "Operadores de máquinas textiles y del cuero no clasificados bajo otros epígrafes",
    "8278": "Operadores de máquinas de elaboración de cerveza, vino y bebidas",
    "8281": "Montadores de maquinaria mecánica",
    "8282": "Montadores de equipos eléctricos",
    "8290": "Otros operadores de máquinas no clasificados bajo otros epígrafes",
    "8311": "Maquinistas de locomotora",
    "8312": "Guardafrenos, señalistas y agujeros ferroviarios",
    "8321": "Conductores de motocicletas",
    "8322": "Conductores de automóviles, taxis y furgonetas",
    "8323": "Conductores de autobús y tranvía",
    "8324": "Conductores de camiones pesados",
    "8331": "Operadores de maquinaria agrícola y forestal motorizada",
    "8332": "Operadores de maquinaria de movimiento de tierras",
    "8333": "Operadores de grúas y montacargas",
    "8334": "Operadores de carretillas elevadoras",
    "8340": "Marineros de cubierta y afines",
    "9111": "Vendedores ambulantes",
    "9113": "Vendedores a domicilio y por teléfono",
    "9120": "Limpiabotas y otros servicios callejeros",
    "9131": "Empleados domésticos y de limpieza",
    "9132": "Personal de limpieza de oficinas, hoteles y otros establecimientos",
    "9133": "Lavanderos y planchadores a mano",
    "9141": "Conserjes de edificios",
    "9142": "Limpiadores de vehículos, ventanas y afines",
    "9151": "Mensajeros, mozos de equipaje y repartidores",
    "9152": "Porteros, vigilantes y afines",
    "9153": "Recaudadores de máquinas expendedoras y lectores de contadores",
    "9161": "Recogedores de basura",
    "9162": "Barrenderos y afines",
    "9211": "Peones agrícolas",
    "9212": "Peones forestales",
    "9213": "Peones de pesca y caza",
    "9312": "Peones de obras públicas: carreteras, presas y similares",
    "9313": "Peones de la construcción de edificios",
    "9320": "Peones de la industria manufacturera",
    "9330": "Peones del transporte y manipuladores de carga",
}

# Agregaciones
# 1) por [country,year,sex,substance,level] -> n_exposed (sumado sobre ocupaciones)
by_level = defaultdict(int)
# 2) total_pop por [country,year,sex]
total_pop = {}
# 3) por [country,year,sex,substance,level][isco] -> n_exposed
by_occ = defaultdict(lambda: defaultdict(int))
# mapa isco -> descripcion
isco_desc = {}

countries, years, sexes, substances, levels = set(), set(), set(), set(), set()

with open(SRC, encoding="utf-8") as f:
    r = csv.DictReader(f)
    for row in r:
        c, y, s = row["country"], row["year"], row["sex"]
        if y in SKIP_YEARS:
            continue
        sub, lvl = row["substance"], row["level"]
        isco = row["isco88com_4d"]
        desc = ISCO_ES.get(isco, row["isco88com_desc"])
        try:
            n = int(row["n_exposed"])
        except ValueError:
            n = 0
        try:
            tp = int(row["total_pop"])
        except ValueError:
            tp = 0
        countries.add(c); years.add(y); sexes.add(s)
        substances.add(sub); levels.add(lvl)
        isco_desc[isco] = desc
        total_pop[(c, y, s)] = tp
        by_level[(c, y, s, sub, lvl)] += n
        by_occ[(c, y, s, sub, lvl)][isco] += n

# Serializar de forma compacta
by_level_list = [
    {"c": c, "y": int(y), "x": s, "s": sub, "l": lvl, "n": n}
    for (c, y, s, sub, lvl), n in by_level.items()
]

total_pop_list = [
    {"c": c, "y": int(y), "x": s, "n": n}
    for (c, y, s), n in total_pop.items()
]

# by_occ: clave string "c|y|x|sub|level" -> {isco: n}
by_occ_obj = {}
for (c, y, s, sub, lvl), d in by_occ.items():
    by_occ_obj[f"{c}|{y}|{s}|{sub}|{lvl}"] = d

data = {
    "meta": {
        "countries": sorted(countries),
        "countryNames": COUNTRY_NAMES,
        "years": sorted(int(y) for y in years),
        "sexes": sorted(sexes),
        "sexNames": SEX_NAMES,
        "substances": sorted(substances),
        "substanceEs": SUBSTANCE_ES,
        "domains": DOMAIN,
        "levels": ["Low", "Medium", "High", "N/A"],
        "isco": isco_desc,
    },
    "byLevel": by_level_list,
    "totalPop": total_pop_list,
    "byOcc": by_occ_obj,
}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

import os
print("byLevel rows:", len(by_level_list))
print("totalPop rows:", len(total_pop_list))
print("byOcc keys:", len(by_occ_obj))
print("isco codes:", len(isco_desc))
print("Tamaño data.json:", round(os.path.getsize(OUT) / 1024 / 1024, 2), "MB")
