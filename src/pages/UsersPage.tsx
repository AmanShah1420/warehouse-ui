import { Alert, Badge, Button, Card, Group, Modal, NativeSelect, PasswordInput, ScrollArea, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'
import { fmtDateTime } from '../components/format'
import type { User } from '../types'

const ROLE_OPTIONS = [
  { value: 'technician', label: 'Technician' },
  { value: 'auditor', label: 'Auditor' },
]

export default function UsersPage() {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users/'), refetchInterval: 5000 })
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] })
  const [resetFor, setResetFor] = useState<User | null>(null)

  const patch = useMutation<User, ApiError, { id: number; body: Partial<Pick<User, 'role' | 'is_active'>> }>({
    mutationFn: ({ id, body }) => api<User>(`/users/${id}/`, { method: 'PATCH', body }),
    onSuccess: refresh,
    onError: (e) => notifications.show({ color: 'red', title: 'Could not update user', message: e.message }),
  })

  return (
    <Stack>
      <Title order={2}>User administration</Title>
      <CreateUser onCreated={refresh} />
      <Card withBorder radius="md">
        <Title order={4} mb="xs">Users</Title>
        {users.isError && <Alert color="red" role="alert">{users.error.message}</Alert>}
        <ScrollArea>
          <Table data-testid="users-table">
            <Table.Thead>
              <Table.Tr><Table.Th>Username</Table.Th><Table.Th>Role</Table.Th><Table.Th>Access</Table.Th><Table.Th>Last login</Table.Th><Table.Th>Actions</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {users.data?.map((u) => (
                <Table.Tr key={u.id} data-testid={`user-row-${u.username}`}>
                  <Table.Td>{u.username}{u.id === me?.id && <Text span size="xs" c="dimmed"> (you)</Text>}</Table.Td>
                  <Table.Td>
                    {u.role === 'admin' ? (
                      <Badge>Admin</Badge>
                    ) : (
                      <NativeSelect aria-label={`Role for ${u.username}`} data={ROLE_OPTIONS} value={u.role} disabled={patch.isPending} onChange={(e) => patch.mutate({ id: u.id, body: { role: e.target.value as User['role'] } })} />
                    )}
                  </Table.Td>
                  <Table.Td><Badge color={u.is_active ? 'green' : 'gray'} variant="light">{u.is_active ? 'Active' : 'Removed'}</Badge></Table.Td>
                  <Table.Td>{fmtDateTime(u.last_login)}</Table.Td>
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      {u.role !== 'admin' && (
                        <Button size="xs" variant="light" disabled={patch.isPending} color={u.is_active ? 'red' : 'green'} onClick={() => patch.mutate({ id: u.id, body: { is_active: !u.is_active } })}>
                          {u.is_active ? 'Remove access' : 'Restore access'}
                        </Button>
                      )}
                      {(u.role !== 'admin' || u.id === me?.id) && (
                        <Button size="xs" variant="default" onClick={() => setResetFor(u)}>Set password</Button>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Card>
      {resetFor && <ResetPassword key={resetFor.id} user={resetFor} onClose={() => setResetFor(null)} />}
    </Stack>
  )
}

function CreateUser({ onCreated }: { onCreated: () => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('technician')
  const m = useMutation<User, ApiError>({
    mutationFn: () => api<User>('/users/', { method: 'POST', body: { username, password, role } }),
    onSuccess: (u) => {
      notifications.show({ color: 'green', title: 'User created', message: `${u.username} can now sign in as ${u.role}.` })
      setUsername('')
      setPassword('')
      onCreated()
    },
  })
  const f = (n: string) => m.error?.fields?.[n]?.[0]
  const general = m.error && !Object.keys(m.error.fields).length ? m.error.message : null
  return (
    <Card withBorder radius="md">
      <Title order={4} mb="xs">Create user</Title>
      <form onSubmit={(e) => { e.preventDefault(); m.mutate() }} data-testid="create-user-form">
        <Stack gap="sm">
          {general && <Alert color="red" role="alert">{general}</Alert>}
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput label="Username" value={username} onChange={(e) => setUsername(e.target.value)} error={f('username')} required />
            <PasswordInput label="Initial password" value={password} onChange={(e) => setPassword(e.target.value)} error={f('password')} required />
            <NativeSelect label="Role" data={ROLE_OPTIONS} value={role} onChange={(e) => setRole(e.target.value)} error={f('role')} />
          </SimpleGrid>
          <Group><Button type="submit" loading={m.isPending}>Create user</Button></Group>
        </Stack>
      </form>
    </Card>
  )
}

function ResetPassword({ user, onClose }: { user: User; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const m = useMutation<void, ApiError>({
    mutationFn: () => api<void>(`/users/${user!.id}/reset-password/`, { method: 'POST', body: { password } }),
    onSuccess: () => {
      notifications.show({ color: 'green', title: 'Password updated', message: `${user!.username} has been signed out everywhere.` })
      setPassword('')
      onClose()
    },
  })
  return (
    <Modal opened={!!user} onClose={onClose} title={`Set password for ${user?.username ?? ''}`} centered>
      <form onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
        <Stack>
          {m.error && <Alert color="red" role="alert">{m.error.fields.password?.[0] ?? m.error.message}</Alert>}
          <PasswordInput label="New password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Group justify="flex-end"><Button variant="default" onClick={onClose} type="button">Cancel</Button><Button type="submit" loading={m.isPending}>Set password</Button></Group>
        </Stack>
      </form>
    </Modal>
  )
}
