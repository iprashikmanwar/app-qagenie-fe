// API client for user management and role/permission lookups.
import { http } from './http'
import type { PermissionMatrixRow, User } from '@/types'

// Fields required to invite a new user.
export interface InvitePayload {
  name: string
  email: string
  role: string
}

export const usersService = {
  // List all users.
  list: (opts?: { signal?: AbortSignal }) =>
    http.get<User[]>('/users', { signal: opts?.signal }),

  // Send an invite, creating a pending user.
  invite: (body: InvitePayload) => http.post<User>('/users/invite', body),

  // Change a user's role.
  updateRole: (id: number, role: string) =>
    http.put<User>(`/users/${id}/role`, { role }),

  // Remove a user by id.
  remove: (id: number) => http.del<void>(`/users/${id}`),

  // Fetch the role-vs-permission matrix for the permissions screen.
  rolePermissions: (opts?: { signal?: AbortSignal }) =>
    http.get<PermissionMatrixRow[]>('/roles/permissions', { signal: opts?.signal }),
}
