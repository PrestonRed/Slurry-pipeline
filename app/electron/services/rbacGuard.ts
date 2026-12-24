import { ForbiddenRoleError } from '../../src/domain/errors'
import { USER_ROLE, type UserDto, type UserRole } from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'

export class RbacGuard {
  constructor(private readonly accessDao: AccessDao) {}

  public getCurrentUser(): UserDto {
    return this.accessDao.getCurrentUser()
  }

  public requireRole(allowed: readonly UserRole[]): UserDto {
    const user = this.accessDao.getCurrentUser()
    if (!allowed.includes(user.role)) {
      throw new ForbiddenRoleError(
        `Операция недоступна для роли «${user.role === USER_ROLE.VIEWER ? 'Просмотр' : 'Редактор'}».`,
      )
    }
    return user
  }

  public requireEditor(): UserDto {
    return this.requireRole([USER_ROLE.ADMIN, USER_ROLE.EDITOR])
  }

  public requireAdmin(): UserDto {
    return this.requireRole([USER_ROLE.ADMIN])
  }
}
