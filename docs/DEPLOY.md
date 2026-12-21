# Развёртывание Surface Kinetics Studio (Docker и CI/CD)

Документ описывает контейнерный образ, хранение данных, сборку в GitHub Actions и выкладку на произвольный сервер.

## Архитектура

```mermaid
flowchart TB
  subgraph repos [Репозитории GitHub]
    SA[surface-atoms]
    SKS[surface-kinetics-studio]
  end

  subgraph ci [GitHub Actions]
    T1[go test в surface-atoms]
    RD[repository_dispatch surface-atoms-updated]
    DK[workflow docker.yml]
    DP[workflow deploy.yml]
  end

  subgraph registry [GHCR]
    IMG["ghcr.io/kizerfifas/surface-kinetics-studio:tags"]
  end

  subgraph host [Сервер]
    DC[docker compose]
    VOL[(volume: config, schemes, results)]
    APP[Studio :3847]
  end

  SA -->|push dev| T1
  T1 --> RD
  RD --> DK
  SKS -->|push dev / dispatch| DK
  DK --> IMG
  DK -->|workflow_run success| DP
  DP -->|SSH optional| DC
  IMG --> DC
  DC --> APP
  APP --> VOL
```

**Studio** — Node/Express (`server/`) + статика Vite (`client/dist`). Симуляции запускаются в каталоге **surface-atoms** (`SURFACE_ATOMS_PATH`): при наличии бинарника `surface-atoms` он используется, иначе `go run . <T> <time>`.

В образе:

- собранный фронтенд и сервер Studio;
- исходники и бинарник surface-atoms (ref задаётся при сборке);
- при старте контейнера **entrypoint** наполняет том данными или обновляет код симулятора, не трогая `config.yaml`, `configs/` и папки `result *`.

## Образ и тома

| Путь в контейнере | Назначение |
|-------------------|------------|
| `/data/surface-atoms` | Том: `config.yaml`, `configs/*.yaml`, каталоги `result …` |
| `/app/data` | Том Studio: `run-locations.json`, sweeps, settings |
| `/usr/share/surface-atoms-seed` | Снимок surface-atoms из образа (только чтение) |

Переменные:

| Переменная | По умолчанию | Смысл |
|------------|--------------|--------|
| `SURFACE_ATOMS_PATH` | `/data/surface-atoms` | Рабочий каталог Go-симулятора |
| `PORT` | `3847` | HTTP API и UI |
| `STUDIO_IMAGE` | `ghcr.io/...:dev` | Тег в `docker-compose.yml` |

## Локальный запуск (Windows / WSL / Linux)

1. Установите [Docker Desktop](https://www.docker.com/products/docker-desktop/) (на Windows удобнее через **WSL2**).
2. Клонируйте репозиторий studio, перейдите в корень.
3. Скопируйте примеры:
   ```bash
   cp .env.example .env
   cp docker-compose.override.example.yml docker-compose.override.yml
   ```
4. Соберите и запустите:
   ```bash
   docker compose build
   docker compose up -d
   ```
5. Откройте `http://localhost:3847` — проверка: `curl -fsS http://localhost:3847/api/health`.

Без override используется готовый образ с GHCR (после первой успешной сборки в CI):

```bash
cp .env.example .env
docker compose pull && docker compose up -d
```

## CI: сборка образа (`docker.yml`)

Триггеры:

- push в ветку `dev` репозитория studio;
- `workflow_dispatch` (опционально ref surface-atoms);
- `repository_dispatch` с типом `surface-atoms-updated` (payload `sha`).

Шаги: тесты (как в `ci.yml`) → сборка multi-stage Dockerfile → push в **GHCR**:

- `ghcr.io/kizerfifas/surface-kinetics-studio:dev`
- `ghcr.io/kizerfifas/surface-kinetics-studio:sha-<короткий sha studio>`
- `ghcr.io/kizerfifas/surface-kinetics-studio:surface-atoms-<короткий sha atoms>`

Метки OCI: `io.surface-kinetics.surface-atoms.sha`, `io.surface-kinetics.surface-atoms.ref`.

Коммит surface-atoms для сборки определяется через `git ls-remote` по ref (`dev` или sha из dispatch).

### Связка с surface-atoms

В репозитории **surface-atoms** workflow `.github/workflows/notify-studio.yml` (ветка `dev`):

1. `go test ./...`
2. `repository_dispatch` в `Kizerfifas/surface-kinetics-studio` с событием `surface-atoms-updated` и полем `sha`.

Если секрет `STUDIO_DISPATCH_TOKEN` не задан, шаг пропускается с сообщением в логе.

Готовый файл для PR в **surface-atoms** (если push недоступен с вашей CI-учётки):

`.github/workflows/notify-studio.yml`:

```yaml
name: Notify Studio

on:
  push:
    branches: [dev]

jobs:
  test-and-notify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-go@v5
        with:
          go-version: '1.23'

      - name: go test
        run: go test ./...

      - name: repository_dispatch to surface-kinetics-studio
        env:
          TOKEN: ${{ secrets.STUDIO_DISPATCH_TOKEN }}
        run: |
          if [ -z "$TOKEN" ]; then
            echo "STUDIO_DISPATCH_TOKEN not set — skipping repository_dispatch to surface-kinetics-studio."
            exit 0
          fi
          curl -fsS -X POST \
            -H "Accept: application/vnd.github+json" \
            -H "Authorization: Bearer ${TOKEN}" \
            https://api.github.com/repos/Kizerfifas/surface-kinetics-studio/dispatches \
            -d "{\"event_type\":\"surface-atoms-updated\",\"client_payload\":{\"sha\":\"${GITHUB_SHA}\"}}"
```

## CI: выкладка (`deploy.yml`)

Запуск:

- после **успешного** завершения workflow **Docker** на `dev` (`workflow_run`);
- вручную (`workflow_dispatch`, ввод тега образа).

Если **не** заданы секреты `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` — job пишет в лог, что деплой пропущен (no-op).

При наличии секретов по SSH:

1. в каталоге на сервере (`DEPLOY_PATH` или `/opt/surface-kinetics-studio`) обновляется `STUDIO_IMAGE` в `.env`;
2. `docker compose pull && docker compose up -d`;
3. проверка `GET /api/health`;
4. при ошибке — откат на предыдущий тег из `.deploy-prev-image`.

На сервере должны лежать `docker-compose.yml` и `.env` (можно скопировать из репозитория).

### Альтернатива: Watchtower (pull-based)

Без SSH можно настроить [Watchtower](https://containrrr.dev/watchtower/) на том же хосте: он периодически делает `docker compose pull` и перезапускает сервисы при новом теге `dev`. Откат — вручную сменить `STUDIO_IMAGE` на `sha-…` или `surface-atoms-…` и перезапустить compose. Healthcheck и политика `restart: unless-stopped` в `docker-compose.yml` остаются полезными.

## Секреты GitHub

### Репозиторий `surface-kinetics-studio`

| Секрет | Обязательность | Назначение |
|--------|----------------|------------|
| `GITHUB_TOKEN` | встроенный | Push в GHCR (packages: write в workflow) |
| `DEPLOY_HOST` | для SSH-деплоя | Хост сервера |
| `DEPLOY_USER` | для SSH-деплоя | SSH-пользователь |
| `DEPLOY_SSH_KEY` | для SSH-деплоя | Приватный ключ (PEM) |
| `DEPLOY_PATH` | опционально | Каталог с `docker-compose.yml` (по умолчанию `/opt/surface-kinetics-studio`) |

Для публикации пакета в GHCR первый раз может потребоваться связать репозиторий с пакетом в настройках GitHub Packages.

### Репозиторий `surface-atoms`

| Секрет | Назначение |
|--------|------------|
| `STUDIO_DISPATCH_TOKEN` | Fine-grained PAT: доступ к репозиторию **surface-kinetics-studio** — **Actions: Read and write**, **Contents: Read** (для `repository_dispatch`) |

Создание PAT: GitHub → Settings → Developer settings → Fine-grained tokens → выбрать repo studio → разрешить Actions (write).

## Выкладка на сервер (чеклист)

1. Установить Docker Engine и Compose plugin.
2. Создать каталог, положить `docker-compose.yml`, `.env` (`STUDIO_IMAGE=ghcr.io/kizerfifas/surface-kinetics-studio:dev`).
3. Авторизоваться в GHCR на сервере (`docker login ghcr.io` с PAT `read:packages`) если образ приватный.
4. `docker compose pull && docker compose up -d`.
5. Настроить секреты деплоя в studio **или** Watchtower.

## Откат версии

1. Выберите тег в GHCR: `dev`, `sha-<studio>`, `surface-atoms-<commit>` или сохранённый `.deploy-prev-image` на сервере.
2. В `.env`: `STUDIO_IMAGE=ghcr.io/kizerfifas/surface-kinetics-studio:<тег>`.
3. `docker compose pull && docker compose up -d`.

Данные в томах `surface-atoms-data` и `studio-app-data` сохраняются.

## Сборка аргументов Dockerfile

| Build-arg | По умолчанию |
|-----------|----------------|
| `SURFACE_ATOMS_REPO` | `https://github.com/Kizerfifas/surface-atoms.git` |
| `SURFACE_ATOMS_REF` | `dev` |

Пример:

```bash
docker build \
  --build-arg SURFACE_ATOMS_REF=dev \
  -t surface-kinetics-studio:local .
```