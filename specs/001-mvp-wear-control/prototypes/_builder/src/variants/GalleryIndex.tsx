import React from 'react'
import {
  Button,
  DefaultThemeProvider,
  InlineMessage,
  NavigationBar,
  Tag,
  Typography,
} from 'svs-react-ui'

const VARIANTS = [
  {
    num: 'Вариант 1',
    badge: 'DEFAULT_THEME Light',
    title: 'Классическая древовидная матрица + Drawer',
    desc: 'Реальные компоненты svs-react-ui: SideMenu, NavigationBar, Breadcrumbs, Tabs, Table с нативным деревом _children, Tag.StatusTag, Drawer паспорта, Modal загрузки Excel и правки CR-3, Skeleton и EmptyContent.',
    href: 'variant-1-classic-matrix-drawer.html',
    pros: 'Максимально привычный корпоративный стандарт SVS; видна вся таблица целиком, легко расширяется на V1/V2.',
  },
  {
    num: 'Вариант 2',
    badge: 'Splitter + TreeMenu',
    title: 'Инженерный Split-View (Дерево слева + Паспорт справа)',
    desc: 'Верхний NavigationBar + реальный двухпанельный Splitter: слева TreeMenu с поиском и Tag.CheckableTag, справа — постоянно открытый паспорт трубы и встроенная правка точек CR-3 без модальных окон.',
    href: 'variant-2-master-detail-splitter.html',
    pros: 'Мгновенный последовательный просмотр десятков труб подряд без открытия и закрытия шторки.',
  },
  {
    num: 'Вариант 3',
    badge: 'ICK_THEME',
    title: 'Визуальная трасса пикетов + инспектор',
    desc: 'Встроенная тема ICK_THEME (шрифт Golos Text), SideMenu, линейная схема участка ПК 0 → ПК 6 с сегментами труб и ProgressBar, синхронизированная таблица пикета и клик-правка точек CR-3.',
    href: 'variant-3-picket-track-visual.html',
    pros: 'Наглядно показывает пространственное расположение критических зон на трассе для пилота ПВ 1 (ПК 0–6).',
  },
  {
    num: 'Вариант 4',
    badge: 'DEFAULT_THEME Dark',
    title: 'Диспетчерский пульт (Тёмная тема SVS + фильтры)',
    desc: 'Нативный тёмный режим ThemeProvider dark={true} (с живым Switch на Light), левый рельс многофакторных Checkbox-фильтров, плотная таблица Table size="s" striped и нижний быстрый инспектор.',
    href: 'variant-4-operator-dark-console.html',
    pros: 'Максимальная информационная плотность для больших диспетчерских мониторов и быстрая фильтрация.',
  },
  {
    num: 'Вариант 5',
    badge: '4 модуля MVP',
    title: 'Модульный рабочий стол ТОиР на верхних вкладках',
    desc: 'Единый рабочий стол на Tabs: (1) матрица с ProgressBar и полноэкранным паспортом, (2) загрузка Excel со Steps и Upload, (3) интерактивные справочники CR-2/CR-5/CR-6/FR-5 с валидацией, (4) роли AD/LDAP.',
    href: 'variant-5-workspace-hub-tabs.html',
    pros: 'Показывает в деле все 4 контура MVP, включая настройку секторного профиля износа и порогов.',
  },
]

export const GalleryIndex: React.FC = () => {
  return (
    <DefaultThemeProvider>
      <div className="app-root">
        <div className="nav-bar-wrap">
          <div className="app-content--centered">
            <NavigationBar
              items={[{ title: 'Пульповоды' }, { title: 'UI-прототипы MVP (SVS UI Kit)' }]}
              caption="Спецификация 001-mvp-wear-control · Реальный пакет svs-react-ui@13.5.0"
              title="Целевой прототип и 5 исходных вариантов — Контроль износа пульповодов"
            />
          </div>
        </div>

        <main className="app-content app-content--centered">
          <section className="surface-panel field-stack" style={{ gap: 12, borderLeft: '4px solid #0041a0' }}>
            <div className="toolbar-row">
              <div className="toolbar-group">
                <Tag.StatusTag status="success" variant="outline" size="m" closable={false}>
                  ЦЕЛЕВОЙ ВАРИАНТ
                </Tag.StatusTag>
                <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                  Light / Dark · Сворачиваемый SideMenu · CRUD иерархии · Все справочники
                </Tag.StatusTag>
              </div>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                onClick={() => {
                  window.location.href = 'target-mvp-prototype.html'
                }}
              >
                Открыть целевой прототип →
              </Button>
            </div>
            <Typography styleType="title-3" weight="bold">
              Целевой прототип MVP — «Система контроля износа пульповодов»
            </Typography>
            <Typography styleType="body-2">
              Объединяет лучшие решения из всех вариантов с учётом замечаний: брендированная левая панель с контрастными иконками и рабочим сворачиванием/разворачиванием, кнопка переключения Светлой и Тёмной темы, обновлённые визуальные KPI-карточки, добавление/редактирование/перенос/защита удаления 4-уровневой иерархии, полностью рабочие справочники (Оборудование с 25 ПВ из Регламента, Износ и профили CR-1/2/5/6, Критические толщины и уровни FR-3/5, Загрузка Excel, Роли AD/LDAP) и терминология «пульповод».
            </Typography>
          </section>

          <InlineMessage
            status="info"
            type="colorful"
            closable={false}
            text="Ниже сохранены 5 исходных сравнительных вариантов на реальном пакете svs-react-ui@13.5.0."
          />

          <div className="kpi-grid-3">
            {VARIANTS.map((v) => (
              <article key={v.num} className="surface-panel field-stack" style={{ gap: 10 }}>
                <div className="toolbar-row">
                  <Tag.StatusTag status="edited" variant="outline" size="m" closable={false}>
                    {v.num}
                  </Tag.StatusTag>
                  <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
                    {v.badge}
                  </Tag.StatusTag>
                </div>
                <Typography styleType="title-3" weight="bold">
                  {v.title}
                </Typography>
                <Typography styleType="body-2">{v.desc}</Typography>
                <Typography styleType="caption-1">
                  <b>Плюсы:</b> {v.pros}
                </Typography>
                <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                  <Button
                    htmlType="button"
                    styleType="primary"
                    size="m"
                    width="100%"
                    onClick={() => {
                      window.location.href = v.href
                    }}
                  >
                    Открыть {v.num} →
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </main>
      </div>
    </DefaultThemeProvider>
  )
}
