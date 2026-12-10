# 10. Contenido

El contenido es el producto. Este documento define qué lleva cada ficha y qué contenido necesita el piloto de Cali. Las listas son un **borrador por validar**: la selección final, sobre todo la de lugares poco conocidos, la define el dueño del proyecto.

## Ficha de lugar

Cada campo existe en español e inglés, salvo los marcados como comunes. Los obligatorios lo son en los dos idiomas: esta tabla es la regla de publicación que aplica la API (D-036).

| Campo | Obligatorio para publicar | Guía |
| --- | --- | --- |
| Nombre | Sí | El nombre con que la gente lo conoce |
| Resumen | Sí | Máximo 160 caracteres. Sirve de descripción en Google |
| Por qué ir | Sí | Dos o tres frases. Qué lo hace valer la visita |
| Cómo llegar | Sí | MIO, carro y a pie, lo que aplique |
| Horario | No | Texto libre. Si no se sabe, se deja vacío |
| Costo | No | "Gratis" o un valor aproximado |
| Mejor momento | No | Hora o día recomendado |
| Tip de seguridad | No | Concreto y útil, sin alarmar |
| Categoría (común) | Sí | Del catálogo global |
| Zona (común) | No | Centro, oeste, sur |
| Ubicación (común) | Sí | Pin en el mapa |
| Tiempo de visita (común) | No | En minutos |
| Es icónico (común) | Sí | Define si sale en el primer bloque del inicio |
| Fotos (común) | Sí: la portada debe ser una foto real | Con crédito, licencia y texto alternativo en los dos idiomas. JPG, PNG o WebP de hasta 10 MB |

### Voz

Informal, caleña y directa, como le contarías el plan a un amigo. Frases cortas. Sin exagerar: si un lugar es sencillo, se dice. En inglés, claro y natural, sin traducir los dichos al pie de la letra.

## Ficha de escapada

Es una ficha de lugar más ligera, con dos campos propios. Además de lo que dice esta tabla, para publicar exige nombre y resumen en los dos idiomas, categoría, ubicación y una portada que sea foto real (D-052).

| Campo | Obligatorio para publicar | Guía |
| --- | --- | --- |
| Tiempo desde la ciudad (común) | Sí | En minutos, en carro |
| Qué hacer | Sí | Lista corta de planes |
| Cómo llegar | Sí | Carro y transporte público |
| Mejor momento | No | Mejor día o temporada |
| Costo | No | Aproximado del plan |

## Ficha de parada

Una parada que solo existe dentro de una ruta (`kind = 'stop'`), como una panadería de la Ruta del Pandebono. Tiene ficha pública, más corta. Para publicar exige nombre y resumen en los dos idiomas, categoría y ubicación; la foto es opcional (D-052).

## Ficha de ruta

| Campo | Obligatorio para publicar | Guía |
| --- | --- | --- |
| Nombre y resumen | Sí, en los dos idiomas | |
| Descripción | Sí, en los dos idiomas | De qué va la ruta y para quién es |
| Modo | Sí | A pie, en carro o mixto |
| Duración y distancia | No | Aproximadas |
| Paradas | Sí | Mínimo tres, en orden, todas publicadas, cada una con una nota en los dos idiomas: qué pedir o qué mirar |
| Portada | No | Puede ser ilustración |

## Ficha de evento

| Campo | Guía |
| --- | --- |
| Título | En dos idiomas |
| Fecha y hora | Inicio y fin, o todo el día |
| Lugar | Un lugar de la guía, o nombre y dirección |
| Precio | Gratis o texto con el valor |
| Categoría | Del catálogo |
| Descripción | Corta |
| Fuente | Enlace al anuncio original. Obligatorio |

## Contenido del piloto de Cali

### Catálogo inicial

Aprobado en el sprint 0. Lo carga el seed de desarrollo (`packages/db/seeds/data/catalog.ts`); en producción se carga el mismo catálogo desde el panel de plataforma.

**Categorías de lugares** (`kind = 'place'`)

| slug | es | en |
| --- | --- | --- |
| `viewpoint` | Miradores | Viewpoints |
| `nature` | Parques y naturaleza | Parks & nature |
| `museum` | Museos | Museums |
| `heritage` | Patrimonio y arquitectura | Heritage & architecture |
| `neighborhood` | Barrios | Neighborhoods |
| `street-art` | Arte urbano y esculturas | Street art & sculptures |
| `food` | Comida típica | Local food |
| `bakery-cafe` | Panaderías y cafés | Bakeries & cafés |
| `market` | Plazas de mercado | Markets |
| `salsa-nightlife` | Salsa y vida nocturna | Salsa & nightlife |
| `river` | Ríos y charcos | Rivers & swimming holes |

**Categorías de eventos** (`kind = 'event'`)

| slug | es | en |
| --- | --- | --- |
| `music` | Conciertos | Concerts |
| `salsa-dance` | Salsa y baile | Salsa & dance |
| `theater` | Teatro | Theater |
| `exhibition` | Exposiciones | Exhibitions |
| `film` | Cine | Film |
| `festival` | Festivales y ferias | Festivals & fairs |
| `food-event` | Gastronomía | Food & drink |
| `outdoors` | Deporte y aire libre | Sports & outdoors |
| `family` | Plan familiar | Family |
| `workshop` | Charlas y talleres | Talks & workshops |

**Zonas de Cali**

| slug | es | en |
| --- | --- | --- |
| `north` | Norte | North |
| `downtown` | Centro | Downtown |
| `west` | Oeste | West |
| `south` | Sur | South |
| `east` | Oriente | East |
| `rural` | Zona rural (Pance, La Buitrera, kilómetro 18) | Rural area |

Las escapadas no llevan zona.

**Contenido de ejemplo del seed** (solo desarrollo): los lugares Cristo Rey (`viewpoint`, oeste), Museo La Tertulia (`museum`, oeste), La Ermita (`heritage`, centro), San Antonio (`neighborhood`, oeste) y Galería Alameda (`market`, centro); las escapadas Lago Calima y La Cumbre, y la ruta "Cali en un día" con tres paradas. Las fotos son imágenes de prueba de la nube pública `demo` de Cloudinary: el crédito empieza por "Imagen de prueba" y el texto alternativo lo dice (D-070). Correr `pnpm db:seed` sobre una base que ya tiene Cali agrega lo que falte y cambia solo las fotos de prueba viejas; no toca lo editado.

### 30 lugares (borrador)

Mitad icónicos, mitad poco conocidos.

**Icónicos:** Cristo Rey, Sebastián de Belalcázar, Museo La Tertulia, El Gato del Río, Bulevar del Río, La Ermita, San Antonio, Cerro de las Tres Cruces, Plaza de Cayzedo, Teatro Municipal, La Merced, Zoológico de Cali, Loma de la Cruz, Plazoleta Jairo Varela, Galería Alameda.

**Poco conocidos (candidatos):** Museo Caliwood, Museo del Oro Calima, Museo Arqueológico La Merced, Jardín Botánico, Ecoparque Lago de las Garzas, Ecoparque Río Pance, Mariposario Andoke, bosque de niebla del kilómetro 18, Hacienda Cañasgordas, Barrio Obrero, Torre Mudéjar, Parque de los Poetas, Cerro de la Bandera, Museo Popular de Siloé, La Vorágine en Pance.

### 3 rutas y una en reserva

| Ruta | Idea | Paradas |
| --- | --- | --- |
| Cali en un día | Lo icónico del centro y el oeste, a pie | La Ermita, Bulevar del Río, La Merced, El Gato del Río, La Tertulia, San Antonio y atardecer en Belalcázar |
| Ruta del Pandebono | Sabores caleños: pandebono, cholado, lulada, champús, empanadas, aborrajado | 5 o 6 panaderías y puestos tradicionales, por definir |
| Ruta del Chontaduro | La Cali popular y del Pacífico | Galería Alameda, platoneras de chontaduro, cocina del Pacífico y Barrio Obrero |
| Ruta de Miradores (reserva) | Cali desde arriba | Cristo Rey, Tres Cruces, Belalcázar, Loma de la Cruz |

Las paradas de las rutas gastronómicas son negocios. En el piloto se eligen con criterio editorial y sin cobro.

### 5 escapadas

La Cumbre, Santa Elena y Lago Calima, más dos candidatas: Dapa con el kilómetro 18, y Buga.

## Fotos

Ningún lugar se publica sin al menos una foto real. Una guía que muestra recreaciones pierde credibilidad, y la gente llega esperando lo que vio.

| Fuente | Uso | Regla |
| --- | --- | --- |
| Fotos propias | La base del contenido | Se levantan por zona para aprovechar cada salida |
| Fotos con licencia libre | Cubrir los icónicos desde el primer día | Siempre con crédito, licencia y enlace a la fuente |
| Ilustraciones con IA | Portadas de rutas y estilo de marca | Generadas desde cero y marcadas como ilustración. Nunca como foto de un lugar |

Editar con IA una foto ajena no resuelve sus derechos. El sistema obliga a registrar crédito y licencia en cada imagen.

## Agenda cultural

No hay un feed oficial que se pueda leer automáticamente. La programación se publica sobre todo en redes sociales, así que la agenda es semiautomática: la IA hace el trabajo pesado y una persona aprueba.

| Paso | Qué pasa | Quién |
| --- | --- | --- |
| 1. Fuentes | Lista fija: Secretaría de Cultura, teatros, museos, bibliotecas, centros culturales, universidades, boleterías y cuentas que curan la agenda | Admin |
| 2. Captura | Las páginas públicas se leen solas. Lo de redes sociales se pega a mano, como texto o imagen del flyer | Editor |
| 3. Extracción | Cada pieza se convierte en un evento con título, fecha, hora, lugar, precio, categoría y fuente | Sistema |
| 4. Revisión | Se aprueba, corrige o descarta con un clic | Editor |
| 5. Formulario | Los organizadores envían sus eventos, que entran a la misma cola | Público |

Reglas:

- Nada se publica sin revisión humana.
- Todo evento enlaza a su fuente.
- No se hace extracción automática de redes sociales: va contra sus términos y se rompe seguido.
- Día fijo de revisión semanal. Los eventos vencidos se ocultan solos.

## Avance del contenido

El contenido corre en paralelo al código, desde el sprint 2.

| Sprints | Meta de contenido |
| --- | --- |
| 2 y 3 | 10 lugares icónicos con fotos libres o propias, cargados en el admin real |
| 4 y 5 | Otros 10 lugares y la ruta "Cali en un día" |
| 6 | Últimos 10 lugares, las otras dos rutas y la lista de fuentes de agenda |
| 7 | 5 escapadas, revisión de textos en inglés y repaso general |

Si el tiempo aprieta, se lanza con 20 lugares y se suman 3 por semana.
