-- Criticality groups (K-1, K-2, K-3)
INSERT OR IGNORE INTO criticality_groups (code, description, replace_thickness_mm, turn_thickness_mm, alert_horizon_months, non_measurable_period_months) VALUES
  ('К-1', 'Высокое давление / участок от ПНС (Ду 1220: ориентир 6/6 мм)', 5.0, 6.0, 6, 60),
  ('К-2', 'Среднее давление / магистраль (Ду 1220: ориентир 5/6 мм)', 4.0, 5.0, 6, 72),
  ('К-3', 'Низкое давление / карты намыва (Ду 1220: ориентир 4 мм)', 4.0, 4.5, 6, 84);

-- Criticality levels
INSERT OR IGNORE INTO criticality_levels (code, name, color_token, sort_order, action_label, margin_upper_bound_mm) VALUES
  ('replace', 'Требуется замена трубы', 'error', 1, 'Заменить трубу', 0.0),
  ('turn', 'Требуется разворот трубы', 'warning', 2, 'Перевернуть трубу', 1.0),
  ('operate', 'Продолжить эксплуатацию', 'success', 3, 'Мониторинг по плану', NULL),
  ('nodata', 'Нет данных замера', 'neutral', 4, 'Провести толщинометрию', NULL);

-- Global wear settings & defaults (4.5 mm/year, half-step angle, uniform sectors, historical enabled)
INSERT OR IGNORE INTO wear_settings (id, angular_offset_mode, custom_offset_deg, historical_enabled, min_consecutive_years, anomaly_rate_threshold_mm_year, deviation_threshold_mm, deviation_threshold_pct)
VALUES (1, 'half_step', 22.5, 1, 3, 15.0, 1.5, 30.0);

INSERT OR IGNORE INTO wear_rate_overrides (scope_level, scope_id, rate_mm_per_year, updated_at)
VALUES ('global', 0, 4.5, '2026-12-10T00:00:00.000Z');

INSERT OR IGNORE INTO wear_sector_profiles (id, name, start_deg, end_deg, factor, sort_order) VALUES
  (1, 'Верхний сектор (12ч)', 315, 45, 1.0, 1),
  (2, 'Правый боковой (3ч)', 45, 135, 1.0, 2),
  (3, 'Нижний сектор (6ч)', 135, 225, 1.0, 3),
  (4, 'Левый боковой (9ч)', 225, 315, 1.0, 4);

INSERT OR IGNORE INTO feature_wear_factors (feature_key, label, factor) VALUES
  ('is_corner', 'Угловая труба', 1.0),
  ('is_crossing', 'Переезд', 1.0);

-- 25 official pipelines from Appendix 1 of Regulation УПКиО
INSERT OR IGNORE INTO pipelines (name, normalized_name, diameter_mm, section_description, default_group_code, is_auto_created, created_at) VALUES
  ('ПВ 1', 'пв1', 1220, 'Магистральный от ПНС-1', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 2 распределительный', 'пв2распределительный', 1220, 'Распределительный участок дамбы', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 3', 'пв3', 1220, 'Северная магистраль', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 4', 'пв4', 1220, 'Северная магистраль', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 5', 'пв5', 1220, 'Центральный участок', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 6', 'пв6', 1220, 'Центральный участок', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 7', 'пв7', 1220, 'Южная магистраль', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 8', 'пв8', 1220, 'Южная магистраль', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 9', 'пв9', 1220, 'Резервная ветка №1', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 10', 'пв10', 1220, 'Резервная ветка №2', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 11', 'пв11', 1220, 'Отвод к карте намыва 1', 'К-3', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 12', 'пв12', 1220, 'Отвод к карте намыва 2', 'К-3', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 13', 'пв13', 1220, 'Восточный коллектор', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 14', 'пв14', 1220, 'Восточный коллектор', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 15', 'пв15', 1220, 'Западный участок', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 16', 'пв16', 1220, 'Западный участок', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 17', 'пв17', 325, 'Вспомогательный выпуск №1', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 18', 'пв18', 325, 'Вспомогательный выпуск №2', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 19', 'пв19', 325, 'Обвязка ПНС-2', 'К-1', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 20', 'пв20', 325, 'Сбросной участок', 'К-3', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 21', 'пв21', 273, 'Дренажный контур Север', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 22', 'пв22', 273, 'Дренажный контур Юг', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 325 Север левый', 'пв325северлевый', 325, 'Намыв северной дамбы', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 325 Север правый', 'пв325северправый', 325, 'Намыв северной дамбы', 'К-2', 0, '2026-12-10T00:00:00.000Z'),
  ('ПВ 325 Юг правый', 'пв325югправый', 325, 'Намыв южной дамбы', 'К-2', 0, '2026-12-10T00:00:00.000Z');

-- Default local users (passwordless portable launch opens as local_admin)
INSERT OR IGNORE INTO users (login, full_name, role, account_type, is_active, is_current) VALUES
  ('local_admin', 'Иванов Алексей Сергеевич', 'admin', 'local', 1, 1),
  ('engineer_uzt', 'Петров Дмитрий Викторович', 'editor', 'local', 1, 0),
  ('viewer_dep', 'Сидоров Михаил Иванович', 'viewer', 'local', 1, 0);

-- Reference AD/LDAP group mappings
INSERT OR IGNORE INTO ad_group_mappings (ad_group_dn, role, members_count) VALUES
  ('CN=PV-Admins,OU=Groups', 'admin', 3),
  ('CN=PV-Editors,OU=Groups', 'editor', 14),
  ('CN=PV-Viewers,OU=Groups', 'viewer', 48);
