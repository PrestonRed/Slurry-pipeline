import { ConflictDuplicateError, NotFoundError, ValidationError } from '../../src/domain/errors'
import type { AdGroupMappingDto, AuthStateDto, UserDto, UserRole } from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'
import type { RbacGuard } from './rbacGuard'

export class AccessService {
  constructor(
    private readonly accessDao: AccessDao,
    private readonly rbac: RbacGuard,
    private readonly dbPath: string,
  ) {}

  public getState(): AuthStateDto {
    return {
      current_user: this.accessDao.getCurrentUser(),
      users: this.accessDao.listUsers(),
      ad_groups: this.accessDao.listAdGroups(),
      db_path: this.dbPath,
    }
  }

  public switchCurrentUser(userId: number): { current_user: UserDto } {
    const target = this.accessDao.findUserById(userId)
    if (!target) throw new NotFoundError('Пользователь не найден.')
    if (!target.is_active) throw new ValidationError('Нельзя переключиться на отключённую учётную запись.')
    const updated = this.accessDao.setCurrentUser(userId)
    return { current_user: updated }
  }

  public createLocalUser(input: {
    login: string
    full_name: string
    role: UserRole
  }): UserDto {
    const actor = this.rbac.requireAdmin()
    const cleanLogin = input.login.trim()
    const cleanName = input.full_name.trim()
    if (!cleanLogin || !cleanName) {
      throw new ValidationError('Укажите логин и ФИО пользователя.')
    }
    const existing = this.accessDao.listUsers().find((u) => u.login.toLowerCase() === cleanLogin.toLowerCase())
    if (existing) {
      throw new ConflictDuplicateError(`Пользователь с логином «${cleanLogin}» уже существует.`)
    }
    const created = this.accessDao.createLocalUser(cleanLogin, cleanName, input.role)
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'user_create',
      entity_type: 'user',
      entity_id: String(created.id),
      after_json: { login: created.login, role: created.role },
    })
    return created
  }

  public toggleLocalUser(userId: number, isActive: boolean): UserDto {
    const actor = this.rbac.requireAdmin()
    const target = this.accessDao.findUserById(userId)
    if (!target) throw new NotFoundError('Пользователь не найден.')
    if (target.is_current && !isActive) {
      throw new ValidationError('Нельзя отключить текущего активного пользователя.')
    }
    const updated = this.accessDao.toggleUserActive(userId, isActive)!
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'user_toggle',
      entity_type: 'user',
      entity_id: String(userId),
      after_json: { is_active: isActive },
    })
    return updated
  }

  public updateAdGroupMapping(id: number, role: UserRole): AdGroupMappingDto {
    const actor = this.rbac.requireAdmin()
    const updated = this.accessDao.updateAdGroupRole(id, role)
    if (!updated) throw new NotFoundError('Группа AD не найдена.')
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'ad_group_update',
      entity_type: 'ad_group_mapping',
      entity_id: String(id),
      after_json: { role },
    })
    return updated
  }
}
