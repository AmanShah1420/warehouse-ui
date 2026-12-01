import { Alert, Badge, Card, Group, Loader, Progress, Stack, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { fmtDateTime } from '../components/format'
import type { Shuttle } from '../types'

const COLORS: Record<string, string> = { idle: 'gray', moving: 'blue', charging: 'yellow', fault: 'red' }

export default function ShuttlePage() {
  const q = useQuery({ queryKey: ['shuttle'], queryFn: () => api<Shuttle>('/shuttle/'), refetchInterval: 10000 })
  return (
    <Stack>
      <Title order={2}>Shuttle status</Title>
      {q.isLoading && <Loader />}
      {q.isError && <Alert color="red" role="alert">{q.error.message}</Alert>}
      {q.data && (
        <Card withBorder radius="md" maw={420} data-testid="shuttle-card">
          <Stack gap="sm">
            <Group justify="space-between">
              <div>
                <Text size="xs" c="dimmed">Identifier</Text>
                <Text fw={700} data-testid="shuttle-id">{q.data.identifier}</Text>
              </div>
              <Badge size="lg" color={COLORS[q.data.status] ?? 'gray'} data-testid="shuttle-status">
                {q.data.status}
              </Badge>
            </Group>
            <div>
              <Group justify="space-between">
                <Text size="xs" c="dimmed">Battery</Text>
                <Text fw={600} data-testid="shuttle-battery">{q.data.battery_percent}%</Text>
              </Group>
              <Progress value={q.data.battery_percent} color={q.data.battery_percent < 20 ? 'red' : 'green'} aria-label={`Battery ${q.data.battery_percent} percent`} />
            </div>
            <Text size="xs" c="dimmed">Last updated {fmtDateTime(q.data.updated_at)}</Text>
          </Stack>
        </Card>
      )}
    </Stack>
  )
}
