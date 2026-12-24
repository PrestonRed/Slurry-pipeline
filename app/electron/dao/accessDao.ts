import type { AdGroupMappingDto, UserDto, UserRole } from '../../src/domain/types'
import type { PortableDatabase } from './database'

interface UserRow extends Record<string, unknown> {
  id: number
  login: string
  full_name: string
  role: UserRole
  account_type: 'local' | 'ad_preview'
  is_active: number
  is_current: number
}

interface AdGroupRow extends Record<string, unknown> {
  id: number
  ad_group_dn: string
  role: UserRole
  members_count: number
}

function mapUser(r: UserRow): UserDto {
  return {
    id: Number(r.id),
    login: String(r.login),
    full_name: String(r.full_name),
    role: r.role,
    account_type: r.account_type,
    is_active: Boolean(r.is_active),
    is_current: Boolean(r.is_current),
  }
}

export class AccessDao {
  constructor(private readonly db: PortableDatabase) {}

  public getCurrentUser(): UserDto {
    const current = this.db.get<UserRow>(
      'SELECT * FROM users WHERE is_current = 1 AND is_active = 1 LIMIT 1',
    )
    if (current) return mapUser(current)
    const fallback = this.db.get<UserRow>('SELECT * FROM users WHERE is_active = 1 ORDER BY id LIMIT 1')
    if (!fallback) {
      throw new Error('No active local users seeded in database.')
    }
    this.db.run('UPDATE users SET is_current = 1 WHERE id = ?', [fallback.id])
    return mapUser({ ...fallback, is_current: 1 })
  }

  public listUsers(): UserDto[] {
    return this.db.all<UserRow>('SELECT * FROM users ORDER BY id').map(mapUser)
  }

  public findUserById(userId: number): UserDto | null {
    const row = this.db.get<UserRow>('SELECT * FROM users WHERE id = ?', [userId])
    return row ? mapUser(row) : null
  }

  public setCurrentUser(userId: number): UserDto {
    return this.db.transaction(() => {
      this.db.run('UPDATE users SET is_current = 0')
      this.db.run('UPDATE users SET is_current = 1 WHERE id = ?', [userId])
      return this.getCurrentUser()
    })
  }

  public createLocalUser(login: string, fullName: string, role: UserRole): UserDto {
    const res = this.db.run(
      'INSERT INTO users (login, full_name, role, account_type, is_active, is_current) VALUES (?, ?, ?, ?, 1, 0)',
      [login, fullName, role, 'local'],
    )
    return this.findUserById(res.lastInsertRowid)!
  }

  public toggleUserActive(userId: number, isActive: boolean): UserDto | null {
    this.db.run('UPDATE users SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, userId])
    return this.findUserById(userId)
  }

  public listAdGroups(): AdGroupMappingDto[] {
    return this.db
      .all<AdGroupRow>('SELECT * FROM ad_group_mappings ORDER BY id')
      .map((r) => ({
        id: Number(r.id),
        ad_group_dn: String(r.ad_group_dn),
        role: r.role,
        members_count: Number(r.members_count),
      }))
  }

  public updateAdGroupRole(id: number, role: UserRole): AdGroupMappingDto | null {
    this.db.run('UPDATE ad_group_mappings SET role = ? WHERE id = ?', [role, id])
    const r = this.db.get<AdGroupRow>('SELECT * FROM ad_group_mappings WHERE id = ?', [id])
    return r
      ? {
          id: Number(r.id),
          ad_group_dn: String(r.ad_group_dn),
          role: r.role,
          members_count: Number(r.members_count),
        }
      : null
  }

  public insertAudit(entry: {
    actor_login: string
    action_type: string
    entity_type: string
    entity_id: string
    before_json?: unknown
    after_json?: unknown
    reason?: string | null
  }): void {
    this.db.run(
      `INSERT INTO audit_records
        (actor_login, action_type, entity_type, entity_id, before_json, after_json, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.actor_login,
        entry.action_type,
        entry.entity_type,
        entry.entity_id,
        entry.before_json !== undefined ? JSON.stringify(entry.before_json) : null,
        entry.after_json !== undefined ? JSON.stringify(entry.after_json) : null,
        entry.reason ?? null,
        new Date().toISOString(),
      ],
    )
  }
}
