import { AppShell, Badge, Burger, Button, Group, Loader, NavLink, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconBuildingWarehouse, IconChartBar, IconRobot, IconUsers } from '@tabler/icons-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import LoginPage from './pages/LoginPage'
import MapPage from './pages/MapPage'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ShuttlePage = lazy(() => import('./pages/ShuttlePage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))

function Guard({ allow, children }: { allow: boolean; children: ReactNode }) {
  return allow ? <>{children}</> : <Navigate to="/" replace />
}

export default function App() {
  const { user, loading, can, logout } = useAuth()
  const [opened, { toggle, close }] = useDisclosure()
  const nav = useNavigate()
  const { pathname } = useLocation()

  if (loading) return <Loader m="xl" />
  if (!user) return <LoginPage />

  const links = [
    { to: '/', label: 'Warehouse map', icon: IconBuildingWarehouse, show: true },
    { to: '/shuttle', label: 'Shuttle', icon: IconRobot, show: true },
    { to: '/dashboard', label: 'Auditor dashboard', icon: IconChartBar, show: can.dashboard },
    { to: '/users', label: 'Users', icon: IconUsers, show: can.admin },
  ]

  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 230, breakpoint: 'sm', collapsed: { mobile: !opened } }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <Text fw={700}>Warehouse</Text>
          </Group>
          <Group wrap="nowrap" gap="xs">
            <Text size="sm" visibleFrom="xs" data-testid="current-user">{user.username}</Text>
            <Badge variant="light" data-testid="current-role">{user.role}</Badge>
            <Button size="xs" variant="default" onClick={logout} data-testid="logout">Sign out</Button>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="xs" aria-label="Main navigation">
        {links.filter((l) => l.show).map((l) => (
          <NavLink key={l.to} label={l.label} leftSection={<l.icon size={18} />} active={pathname === l.to} onClick={() => { nav(l.to); close() }} />
        ))}
      </AppShell.Navbar>
      <AppShell.Main>
        <Suspense fallback={<Loader aria-label="Loading page" />}>
          <Routes>
            <Route path="/" element={<MapPage />} />
            <Route path="/shuttle" element={<ShuttlePage />} />
            <Route path="/dashboard" element={<Guard allow={can.dashboard}><DashboardPage /></Guard>} />
            <Route path="/users" element={<Guard allow={can.admin}><UsersPage /></Guard>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell.Main>
    </AppShell>
  )
}
