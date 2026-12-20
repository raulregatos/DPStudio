# Cómo se trabaja en DPStudio

Con [GitHub Flow](https://docs.github.com/es/get-started/using-github/github-flow): `main` es lo publicado y cada cambio entra por un pull request. **Unir a `main` es publicar para clientes reales.**

```
issue ─► rama corta ─► commits ─► pull request ─► pruebas ─► squash a main ─► Render publica
```

## El ciclo de un cambio

1. **Issue:** qué se quiere y por qué. Un arreglo de una línea puede ir sin él.
2. **Rama** desde `main` al día:
   ```bash
   git switch main
   git pull
   git switch -c fix/aviso-duplicado
   ```
3. **Commits** según las reglas de abajo.
4. **Pull request** hacia `main`, con `Closes #n` en la descripción:
   ```bash
   git push -u origin HEAD
   gh pr create
   ```
5. **Pruebas:** `pruebas` y `titulo` tienen que salir en verde. La rama debe estar al día con `main`.
6. **Revisión:** nadie más aprueba, así que se relee el cambio entero antes de unir (`/code-review` en Claude Code, y `/security-review` si toca accesos o datos).
7. **Unir con squash.** En `main` queda un commit con el título del pull request, y la rama se borra sola. En local:
   ```bash
   git switch main
   git pull
   git branch -D fix/aviso-duplicado
   ```

Cada pull request hace **una sola cosa** y es pequeño: se revisa y se deshace mejor. Una rama vive días, no semanas.

## Ramas y commits

Ramas: `tipo/descripcion-corta`, en minúsculas y sin tildes. Por ejemplo, `feat/borrar-artista`.

Commits y títulos de pull request: [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/), con la descripción en español y 72 caracteres como máximo. El porqué va en la descripción del pull request.

```
fix: el freno por conexión solo se fía de la IP de Cloudflare
feat(beats): los beats se filtran por tag
```

| Tipo | Para qué |
|---|---|
| `feat` | Algo nuevo para quien usa la web |
| `fix` | Un fallo arreglado |
| `docs` | Solo documentación |
| `refactor` | Ordenar el código sin cambiar lo que hace |
| `test` | Solo pruebas |
| `perf` | Más rápido o más ligero |
| `ci` | GitHub Actions |
| `build` | Dependencias y compilación |
| `chore` | Lo demás |
| `revert` | Deshacer un cambio |

Si el pull request no cambia la web (documentación, por ejemplo), su título termina en `[skip render]` y Render no publica. La marca va solo en el título del pull request.

## Versiones

`vX.Y.Z`: un arreglo sube `Z` y una función nueva sube `Y`. `v1.0.0` es la primera release.

1. Un pull request `chore: versión X.Y.Z` cambia `version` en `package.json`.
2. Con ese commit ya en `main`:
   ```bash
   git switch main
   git pull
   git tag -a vX.Y.Z -m "vX.Y.Z"
   git push origin vX.Y.Z
   gh release create vX.Y.Z --generate-notes
   ```

## Si algo sale mal

1. En Render, **Events > Rollback**: vuelve la versión anterior. Después, comprueba que **Auto-Deploy** sigue activado.
2. En GitHub, se arregla por el mismo camino: un pull request `fix:` o `revert:` (`git revert <commit>` en una rama). El título que proponen GitHub y Git, `Revert "..."`, no pasa la comprobación: cámbialo a `revert: ...`.

Si el cambio tocaba los datos, además hay que recuperar la copia ([docs/beta.md](docs/beta.md)). Una migración ya publicada no se borra: se corrige con otra.

## La excepción: `release-1`

La beta está congelada hasta el 31 de enero de 2027 y unir a `main` publica. Lo de la release 1 se junta mientras tanto en `release-1`, una rama temporal:

- Se crea desde `main` al empezar el primer cambio de la release, y recibe pull requests pequeños, con las mismas pruebas.
- Cada arreglo de `main` se trae con `git merge origin/main`, no copiándolo a mano.
- Al acabar la beta se une a `main` con un **merge normal**, no con squash, y se borra.

## Lo que nunca se sube

El repositorio es público, y lo que entra se queda en el historial aunque después se borre: ni claves, ni `.env*`, ni copias, ni enlaces de Drive de los productores, ni datos reales de clientes. En pruebas y ejemplos, dominios `.test`. Tampoco en issues ni pull requests.
