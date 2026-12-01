import { Alert, Button, Group, Loader, Paper, Stack, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { WarehouseGrid } from '../components/WarehouseGrid'
import type { Cell, LocationsResponse } from '../types'

export const POLL_MS = 3000
const LoadModal = lazy(() => import('../components/LoadModal').then((m) => ({ default: m.LoadModal })))
const CellDetails = lazy(() => import('../components/CellDetails').then((m) => ({ default: m.CellDetails })))

export default function MapPage() {
  const { can } = useAuth()
  const mobile = useMediaQuery('(max-width: 576px)')
  const [selected, setSelected] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [loadAt, setLoadAt] = useState<string | undefined>()

  useEffect(() => {
    if (!can.operate) setLoadOpen(false)
  }, [can.operate])

  // Polling keeps other sessions' changes visible within ~3s; paused automatically while the tab is hidden.
  const q = useQuery({
    queryKey: ['locations'],
    queryFn: () => api<LocationsResponse>('/locations/'),
    refetchInterval: POLL_MS,
  })
  const cells = q.data?.locations ?? []
  const selectedCell: Cell | null = cells.find((c) => c.code === selected) ?? null
  const freeCells = cells.filter((c) => c.state === 'free')

  const openLoad = (code?: string) => {
    setLoadAt(code)
    setSelected(null)
    setLoadOpen(true)
  }

  return (
    <Stack>
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Warehouse map</Title>
          <Text c="dimmed" size="sm" data-testid="occupancy-summary">
            {q.data ? `${q.data.occupied} occupied · ${q.data.free} free of 24 storage locations` : 'Loading…'}
          </Text>
        </div>
        {can.operate && (
          <Button leftSection={<IconPlus size={16} />} onClick={() => openLoad()} disabled={!q.data || freeCells.length === 0} data-testid="open-load">
            Load pallet
          </Button>
        )}
      </Group>

      {q.data && (
        <Group justify="space-between" gap="xs">
          <Text size="xs" c="dimmed" data-testid="map-refreshed">
            Last refreshed {new Date(q.data.server_time).toLocaleTimeString()}. Updates every 3 seconds.
          </Text>
          <Button size="xs" variant="subtle" onClick={() => void q.refetch()} loading={q.isFetching}>Refresh map</Button>
        </Group>
      )}
      {q.data && freeCells.length === 0 && (
        <Alert color="yellow" role="status">Warehouse full: all 24 storage locations are occupied. Unload a pallet to free space.</Alert>
      )}

      <Group gap="md" aria-label="Legend" data-testid="legend">
        <LegendItem cls="wh-free" label="Free storage" />
        <LegendItem cls="wh-occupied" label="Occupied storage" />
        <LegendItem cls="wh-transfer" label="A1 transfer point" />
      </Group>

      {q.isError && !q.data && (
        <Alert color="red" role="alert">
          Could not load the warehouse map. {q.error.message}
        </Alert>
      )}
      {q.isError && q.data && (
        <Alert color="yellow" role="status">
          Connection problem: showing the last known state. Retrying…
        </Alert>
      )}
      {q.isLoading ? (
        <Loader />
      ) : q.data ? (
        <Paper withBorder p="sm" radius="md" style={{ overflowX: 'auto' }}>
          <WarehouseGrid cells={cells} onSelect={(c) => setSelected(c.code)} />
        </Paper>
      ) : null}

      {selectedCell && (
        <Suspense fallback={<Loader aria-label="Loading pallet details" />}>
          <CellDetails
            cell={selectedCell}
            canOperate={can.operate}
            fullScreen={!!mobile}
            onClose={() => setSelected(null)}
            onLoadHere={openLoad}
          />
        </Suspense>
      )}
      {loadOpen && can.operate && (
        <Suspense fallback={<Loader aria-label="Loading load form" />}>
          <LoadModal
            opened={loadOpen && can.operate}
            onClose={() => setLoadOpen(false)}
            freeCells={freeCells}
            initialLocation={loadAt}
            onLoaded={(p) => {
              setLoadOpen(false)
              setSelected(p.location)
              notifications.show({
                color: 'green',
                title: 'Pallet loaded',
                message: `Pallet ${p.pallet_number} (${p.product_name} × ${p.quantity}) is stored at ${p.location}.`,
              })
            }}
          />
        </Suspense>
      )}
    </Stack>
  )
}

function LegendItem({ cls, label }: { cls: string; label: string }) {
  return (
    <Group gap={6}>
      <span className={`wh-cell ${cls}`} style={{ width: 22, height: 22, minHeight: 0, padding: 0, cursor: 'default' }} aria-hidden />
      <Text size="sm">{label}</Text>
    </Group>
  )
}
