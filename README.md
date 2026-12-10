# Система контроля и прогнозирования износа пульпопроводов

Веб-система для контроля технического состояния пульпопроводов, прогнозирования износа стенок труб и планирования работ по ТОиР (замена, разворот, продолжение эксплуатации).

## Подход к разработке (SDD / Spec Kit)

Проект разрабатывается по методологии **Spec-Driven Development** с использованием **GitHub Spec Kit**:

- Конституция проекта и архитектурные ограничения: `.specify/memory/constitution.md`
- Скиллы Spec Kit для Antigravity: `.agents/skills/speckit-*`
- Пайплайн фичи: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`

## Стек

- **Backend:** Python, Litestar, Pydantic v2, dishka, SQLAlchemy 2 (async), Alembic, loguru, uv, openpyxl, PyJWT, ldap3
- **Frontend:** React, TypeScript (strict), Vite, `svs-react-ui`, ECharts, FSD v2.1 (pages first)
- **БД и инфраструктура:** PostgreSQL 15+, Docker Compose

## Локальное подключение SVS UI Kit MCP

1. Убедитесь, что локальная копия UI Kit MCP (`reactuikit-mcp-master`) развёрнута и собрана.
2. Скопируйте `.agents/plugins/svs-ui-kit/mcp_config.example.json` в `.agents/plugins/svs-ui-kit/mcp_config.json` и укажите абсолютный путь к корню рабочего каталога.
3. Файл `.agents/plugins/svs-ui-kit/mcp_config.json` исключён из Git через `.gitignore`.
