# AndaVibe

Guía bilingüe de parches, rutas, escapadas y agenda cultural por ciudad. Cali es la ciudad piloto: AndaVibe Cali.

## Estado

Repo nuevo. El plano está completo en `docs/`; el código arranca en el sprint 0.

## Cómo empezar

1. Lee `CLAUDE.md`. Aplica igual para personas y agentes.
2. Abre `prompts/PROMPTS.md` y usa el prompt de arranque.
3. Sigue los sprints de `docs/09-backlog.md` en orden.

## Qué hay aquí

| Carpeta | Contenido |
| --- | --- |
| `apps/web` | Sitio público |
| `apps/admin` | Panel de administración |
| `apps/api` | API REST |
| `packages/db` | Esquema, migraciones y seeds |
| `packages/shared` | Validaciones y tipos compartidos |
| `packages/ui` | Tokens de diseño y componentes base |
| `docs` | El plano del proyecto |
| `prompts` | Prompts para trabajar cada sprint |

Las carpetas `apps/` y `packages/` se crean en el sprint 0.

## Requisitos

- Node (versión fijada en `.nvmrc` durante el sprint 0)
- pnpm
- Docker Desktop
