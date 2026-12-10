# SVS UI Kit MCP

Для экранов и компонентов на `svs-react-ui` используй SVS UI Kit MCP (`svs-ui-kit`).

1. Вызови `get_context_for_task` с задачей пользователя.
2. Прочитай returned route: `generated/llm.txt`, релевантные handbook files, recipes, component cards и `overlays/` проекта (если есть).
3. Самостоятельно выбери план реализации: `selectedRecipe`, `plannedComponents`, `requiredStates` и визуальные ограничения.
4. Вызови `get_reading_route` с планом реализации и прочитай точные карточки выбранных компонентов. Не придумывай props — сверяйся с `get_component`, `get_component_props` и `search_docs`.
5. Используй только публичные импорты из `svs-react-ui`. Не импортируй из `svs-react-ui/dist/src` и не завязывайся на внутреннюю DOM-структуру.
6. Не стилизуй private `.svs-*` selectors без зафиксированного расхождения в `overlays/`.
7. Для сложных экранов вызови `get_visual_qa_checklist`, проверь страницу в браузере (desktop/tablet/mobile screenshots и DOM audit, а также состояния `loading`, `empty`, `noResults`, `error`).
8. Запусти `review_ui_kit_usage` с `sourceRoot`/`sourceFiles` и исправь замечания `high`/`medium` (либо зафиксируй согласованное расхождение в `overlays/`).
9. Если MCP server недоступен в текущей сессии, используй локальный CLI fallback:
   `node "reactuikit-mcp-master/reactuikit-mcp-master/.dist/cli.js" <command>`
   (например, `context`, `search`, `props`, `visual-qa`, `review-ui`) и отметь использование fallback в отчёте.
