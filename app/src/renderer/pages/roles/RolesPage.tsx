import React, { useState } from 'react'
import { Button, Divider, InlineMessage, Input, Selector, Table, Tag, Typography } from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { PlusIconM } from 'svs-react-ui/icons'
import { USER_ROLE, type AdGroupMappingDto, type AuthStateDto, type UserDto, type UserRole } from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'
import { roleLabelRu } from '@/shared/lib/format'

interface RolesPageProps {
  authState: AuthStateDto
  onRefreshAuth: () => Promise<void>
}

export const RolesPage: React.FC<RolesPageProps> = ({ authState, onRefreshAuth }) => {
  const isAdmin = authState.current_user.role === USER_ROLE.ADMIN
  const [newLogin, setNewLogin] = useState('')
  const [newFullName, setNewFullName] = useState('')
  const [newRole, setNewRole] = useState<UserRole>(USER_ROLE.EDITOR)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const handleSwitch = async (userId: number) => {
    setError('')
    try {
      await slurryClient.switchCurrentUser(userId)
      await onRefreshAuth()
      setNotice('Активный профиль пользователя переключён.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка переключения пользователя.')
    }
  }

  const handleCreate = async () => {
    setError('')
    setNotice('')
    try {
      await slurryClient.createLocalUser({
        login: newLogin.trim(),
        full_name: newFullName.trim(),
        role: newRole,
      })
      setNewLogin('')
      setNewFullName('')
      setNotice('Локальная учётная запись создана.')
      await onRefreshAuth()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания пользователя.')
    }
  }

  const userCols: TableColProps<UserDto>[] = [
    { name: 'login', title: 'Логин', width: 150 },
    { name: 'full_name', title: 'ФИО пользователя', width: 250 },
    {
      name: 'role',
      title: 'Роль',
      width: 175,
      render: (v) => (
        <Tag.StatusTag status={v === 'admin' ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
          {roleLabelRu(String(v) as UserRole)}
        </Tag.StatusTag>
      ),
    },
    {
      name: 'is_current',
      title: 'Сессия',
      width: 130,
      render: (v, r) =>
        v ? (
          <Tag.StatusTag status="success" variant="outline" size="s" closable={false}>
            Активен сейчас
          </Tag.StatusTag>
        ) : (
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            disabled={!r.is_active}
            onClick={() => void handleSwitch(r.id)}
          >
            Выбрать
          </Button>
        ),
    },
    {
      name: 'is_active',
      title: 'Статус',
      width: 135,
      render: (v, r) =>
        isAdmin && !r.is_current ? (
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            onClick={async () => {
              await slurryClient.toggleLocalUser(r.id, !r.is_active)
              await onRefreshAuth()
            }}
          >
            {v ? 'Отключить' : 'Включить'}
          </Button>
        ) : (
          <Tag.StatusTag status={v ? 'success' : 'error'} variant="outline" size="s" closable={false}>
            {v ? 'Активна' : 'Отключена'}
          </Tag.StatusTag>
        ),
    },
  ]

  const adCols: TableColProps<AdGroupMappingDto>[] = [
    { name: 'ad_group_dn', title: 'Корпоративная группа AD / LDAP', width: 360 },
    {
      name: 'role',
      title: 'Сопоставленная роль',
      width: 210,
      render: (v, r) =>
        isAdmin ? (
          <Selector
            size="s"
            width={190}
            value={String(v)}
            items={[
              { label: 'Администратор', value: 'admin' },
              { label: 'Редактор', value: 'editor' },
              { label: 'Просмотр', value: 'viewer' },
            ]}
            onChange={async (next) => {
              await slurryClient.updateAdGroupMapping(r.id, String(next) as UserRole)
              await onRefreshAuth()
            }}
          />
        ) : (
          roleLabelRu(String(v) as UserRole)
        ),
    },
    { name: 'members_count', title: 'Сотрудников', width: 120 },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      {notice ? <InlineMessage status="success" type="colorful" closable={false} text={notice} /> : null}

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Локальные профили и активный пользователь
            </Typography>
            <Typography styleType="caption-1">
              Портативная версия открывается сразу под выбранным профилем · Локальная БД: {authState.db_path}
            </Typography>
          </div>
          <Tag.StatusTag status="success" variant="outline" size="m" closable={false}>
            {authState.current_user.full_name} ({roleLabelRu(authState.current_user.role)})
          </Tag.StatusTag>
        </div>

        <div className="table-scroll-x">
          <Table<UserDto>
            cols={userCols}
            data={authState.users}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>

        {isAdmin ? (
          <>
            <Divider />
            <div className="toolbar-group">
              <div style={{ width: 180 }}>
                <Input
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={newLogin}
                  placeholder="Логин"
                  onChange={(e) => setNewLogin(e.target.value)}
                />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <Input
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={newFullName}
                  placeholder="ФИО пользователя"
                  onChange={(e) => setNewFullName(e.target.value)}
                />
              </div>
              <Selector
                size="m"
                width={175}
                value={newRole}
                items={[
                  { label: 'Редактор', value: 'editor' },
                  { label: 'Просмотр', value: 'viewer' },
                  { label: 'Администратор', value: 'admin' },
                ]}
                onChange={(v) => setNewRole(String(v) as UserRole)}
              />
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                beforeContent={<PlusIconM />}
                disabled={!newLogin.trim() || !newFullName.trim()}
                onClick={() => void handleCreate()}
              >
                Создать запись
              </Button>
            </div>
          </>
        ) : (
          <InlineMessage
            status="info"
            type="default"
            closable={false}
            text="Создание и отключение учётных записей доступно только роли «Администратор»."
          />
        )}
      </div>

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <Typography styleType="subtitle-1" weight="bold">
          Сопоставление групп AD / LDAP (задел для серверного развёртывания)
        </Typography>
        <div className="table-scroll-x">
          <Table<AdGroupMappingDto>
            cols={adCols}
            data={authState.ad_groups}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>
      </div>
    </div>
  )
}
