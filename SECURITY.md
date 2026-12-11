# Política de seguridad

_English below._

## Versiones con soporte

AndaVibe está en desarrollo activo y todavía no tiene versiones publicadas. Solo la rama `main` recibe correcciones de seguridad.

## Cómo reportar una vulnerabilidad

**No abras un issue público ni un PR.** Repórtala en privado por GitHub:

1. Entra a la pestaña [**Security**](https://github.com/kedacorsa/andavibe/security) del repositorio.
2. Pulsa **Report a vulnerability** y llena el formulario.

Incluye, si puedes:

- Qué componente afecta (`apps/api`, `apps/web`, `apps/admin`, `packages/db`, CI).
- Pasos para reproducirla y el impacto que esperas: por ejemplo, ver datos de otra ciudad, saltarse un permiso o el doble factor, inyección o XSS.
- Una prueba de concepto mínima, sin datos de terceros.

## Qué puedes esperar

- Confirmación de recibido en un máximo de 5 días hábiles.
- Una primera evaluación y un plan en un máximo de 15 días hábiles.
- Te avisamos cuando la corrección esté en `main` y, si quieres, te damos crédito en el aviso y en `CHANGELOG.md`.

## Alcance

Dentro: el código de este repositorio, sus migraciones y políticas RLS, y la configuración del CI.

Fuera: los valores de los archivos `.env.example`, `docker-compose.yml` y `packages/db/docker`, que son de desarrollo y solo sirven contra `localhost` (están en el repo a propósito); ataques de denegación de servicio por volumen; ingeniería social; y vulnerabilidades de dependencias que ya tienen aviso público y que Dependabot está actualizando.

Si pruebas contra una instalación, que sea una tuya en local. No pruebes contra sitios de terceros que usen AndaVibe sin su permiso.

Los controles de seguridad del proyecto están descritos en [`docs/07-seguridad.md`](docs/07-seguridad.md).

---

## Security policy (English)

AndaVibe has no releases yet; only `main` receives security fixes.

**Do not open a public issue or pull request.** Report privately through GitHub: open the [**Security**](https://github.com/kedacorsa/andavibe/security) tab and click **Report a vulnerability**. Include the affected component, reproduction steps, expected impact (for example cross-city data access, permission or 2FA bypass, injection, XSS) and a minimal proof of concept without third-party data.

We acknowledge within 5 business days and share an assessment and plan within 15 business days. We'll tell you when the fix lands on `main` and credit you if you wish.

Out of scope: values in `.env.example`, `docker-compose.yml` and `packages/db/docker` (development-only, `localhost`-only, intentionally public); volumetric denial of service; social engineering; and dependency advisories already public and being updated by Dependabot. Only test against your own local instance.
