# 00. Visión y alcance

## Qué es AndaVibe

Una guía bilingüe de parches, rutas, escapadas y agenda cultural por ciudad. Primero gana tráfico con contenido útil; después cobra a los negocios por visibilidad.

- **Marca:** AndaVibe, con la ciudad de apellido. El piloto es AndaVibe Cali.
- **Dirección:** un solo dominio y la ciudad en la ruta: `andavibe.com/es/cali`.
- **Promesa:** los parches que no conocías de tu ciudad y qué hay para hacer esta semana, en un solo lugar.

## Para quién

| Público | Qué busca | Por dónde llega | Qué lo hace volver |
| --- | --- | --- | --- |
| Habitante de la ciudad (principal) | Planes nuevos para el fin de semana | Instagram, TikTok, WhatsApp | La agenda semanal y los parches nuevos |
| Visitante nacional o extranjero | Lo imperdible y cómo moverse | Google, en español o inglés | Rutas y escapadas durante su viaje |

## Alcance del piloto

El piloto es solo informativo. No vende ni reserva nada.

| Entra | No entra todavía | Por qué espera |
| --- | --- | --- |
| 30 lugares con ficha completa | Reseñas y fotos de usuarios | Exigen moderación diaria |
| 3 rutas temáticas | Geofencing y notificaciones push | Necesitan app nativa |
| 5 escapadas a pueblos cercanos | Directorio de guías | Es parte del SaaS |
| Agenda cultural semanal con cola de revisión | Perfiles de restaurantes, hoteles y hostales | Se venden cuando haya tráfico |
| Mapa y "cerca de mí" con la ubicación del navegador | Reservas y pagos | Fase de cobro |
| Español e inglés | Segunda ciudad | Primero validar Cali |
| Cuenta opcional con favoritos y "ya fui" | App móvil en Flutter | Web primero |
| Panel de administración propio | | |
| SEO, analítica e instalable como PWA | | |

Aunque la segunda ciudad no entra en el piloto, **el sistema nace con tenants**. Abrir otra ciudad debe ser crear un registro y cargar contenido, sin tocar código.

## Qué significa "panel de administración propio"

El panel donde se editan lugares, rutas y eventos lo construimos nosotros, dentro de este repo, como `apps/admin`. No se usa un gestor de contenido ya hecho (como Strapi). Así hay una sola fuente de datos, un solo sistema de permisos y un solo lugar donde vive la lógica.

## Fases

| Fase | Qué pasa | Puerta para pasar a la siguiente |
| --- | --- | --- |
| 0. Base | Repo, herramientas, base de datos con tenants | El sprint 0 cumple sus criterios |
| 1. Piloto web | Sprints 1 a 7: API, admin, web, agenda, lanzamiento | 30 lugares publicados, lista de seguridad en verde y prueba de carga superada |
| 2. Tráfico | Contenido, redes, alianzas | 5.000 usuarios al mes para abrir a negocios |
| 3. SaaS piloto | Negocios fundadores, fichas, estadísticas, app Flutter | 10.000 usuarios al mes para empezar a cobrar |
| 4. Expansión | Planes pagos, más nichos, segunda ciudad | |

Este repo cubre las fases 0 y 1. Las tablas y roles de la fase 3 están previstos en el modelo, pero **no se construyen** hasta que llegue su fase.

## Metas de producto que afectan el código

- La mayoría de las visitas se responde desde caché, sin tocar la base de datos.
- El sitio aguanta 500 usuarios simultáneos sin errores antes de lanzar.
- Mantener la agenda cuesta menos de una hora a la semana.
- Un editor que no programa puede crear y publicar un lugar completo en ambos idiomas.
- Se mide por ficha: vistas, clics en "cómo llegar", guardados. Esos números son lo que luego se le muestra a un negocio.
