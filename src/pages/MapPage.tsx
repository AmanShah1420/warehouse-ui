import { Alert, Button, Group, Loader, Paper, Stack, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { CellDetails } from '../components/CellDetails'
import { LoadModal } from '../components/LoadModal'
import { WarehouseGrid } from '../components/WarehouseGrid'
import type { Cell, LocationsResponse } from '../types'

export const POLL_MS = 3000

export default function MapPage() {
  const { can } = useAuth()
  const mobile = useMediaQuery('(max-width: 576px)')
  const [selected, setSelected] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [loadAt, setLoadAt] = useState<string | undefined>()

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
          <Button leftSection={<IconPlus size={16} />} onClick={() => openLoad()} data-testid="open-load">
            Load pallet
          </Button>
        )}
      </Group>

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
      ) : (
        <Paper withBorder p="sm" radius="md" style={{ overflowX: 'auto' }}>
          <WarehouseGrid cells={cells} onSelect={(c) => setSelected(c.code)} />
        </Paper>
      )}

      <CellDetails
        cell={selectedCell}
        canOperate={can.operate}
        fullScreen={!!mobile}
        onClose={() => setSelected(null)}
        onLoadHere={openLoad}
      />
      <LoadModal
        opened={loadOpen}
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
