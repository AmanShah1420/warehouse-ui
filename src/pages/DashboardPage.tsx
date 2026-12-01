import { Alert, Badge, Card, Group, Loader, ScrollArea, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { fmtDateTime, fmtDay } from '../components/format'
import type { HistoryResponse, Page, Pallet, Summary } from '../types'

const POLL = 5000

export default function DashboardPage() {
  const [search, setSearch] = useState('')
  const summary = useQuery({ queryKey: ['dashboard', 'summary'], queryFn: () => api<Summary>('/dashboard/summary/'), refetchInterval: POLL })
  const history = useQuery({ queryKey: ['dashboard', 'history'], queryFn: () => api<HistoryResponse>('/dashboard/history/?days=7'), refetchInterval: POLL })
  const pallets = useQuery({
    queryKey: ['pallets', search],
    queryFn: () => api<Page<Pallet>>(`/pallets/?status=in_stock&q=${encodeURIComponent(search)}`),
    refetchInterval: POLL,
  })

  const s = summary.data
  return (
    <Stack>
      <Title order={2}>Auditor dashboard</Title>
      {(summary.isError || history.isError) && <Alert color="red" role="alert">{(summary.error ?? history.error)?.message}</Alert>}
      {!s && summary.isLoading && <Loader />}
      {s && (
        <SimpleGrid cols={{ base: 2, sm: 4 }} data-testid="stats">
          <Stat label="Occupied" value={s.occupied} testid="stat-occupied" color="red" />
          <Stat label="Free" value={s.free} testid="stat-free" color="green" />
          <Stat label="Utilisation" value={`${s.utilisation_percent}%`} testid="stat-utilisation" />
          <Stat label="Units in stock" value={s.total_units.toLocaleString()} testid="stat-units" />
        </SimpleGrid>
      )}

      <Card withBorder radius="md">
        <Title order={4}>Occupancy, last 7 days</Title>
        {history.data && (
          <>
            <Text size="xs" c="dimmed" mb="sm" data-testid="history-definition">
              {history.data.definition} Free = 24 − occupied. Time zone: {history.data.time_zone}.
            </Text>
            <div style={{ width: '100%', height: 280 }} role="img" aria-label="Stacked bar chart of occupied and free storage locations for each of the last seven days" data-testid="history-chart">
              <ResponsiveContainer>
                <BarChart data={history.data.days.map((d) => ({ ...d, label: d.is_today ? 'Today' : fmtDay(d.date) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis allowDecimals={false} domain={[0, 24]} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="occupied" name="Occupied" stackId="a" fill="#c92a2a" />
                  <Bar dataKey="free" name="Free" stackId="a" fill="#2b8a3e" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ScrollArea>
              <Table fz="xs" mt="sm" aria-label="Occupancy history data" data-testid="history-table">
                <Table.Thead>
                  <Table.Tr><Table.Th>Day</Table.Th><Table.Th>Occupied</Table.Th><Table.Th>Free</Table.Th></Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {history.data.days.map((d) => (
                    <Table.Tr key={d.date}>
                      <Table.Td>{d.is_today ? `${fmtDay(d.date)} (today, live)` : fmtDay(d.date)}</Table.Td>
                      <Table.Td>{d.occupied}</Table.Td>
                      <Table.Td>{d.free}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </>
        )}
      </Card>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card withBorder radius="md">
          <Title order={4} mb="xs">Top products</Title>
          <ScrollArea>
            <Table fz="sm">
              <Table.Thead><Table.Tr><Table.Th>Product</Table.Th><Table.Th>Pallets</Table.Th><Table.Th>Units</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {s?.top_products.map((p) => (
                  <Table.Tr key={p.product_name}><Table.Td>{p.product_name}</Table.Td><Table.Td>{p.pallets}</Table.Td><Table.Td>{p.units}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
          {s?.oldest_pallet && (
            <Text size="sm" mt="sm">
              Oldest pallet: <b>{s.oldest_pallet.pallet_number}</b> at {s.oldest_pallet.location}, loaded {fmtDateTime(s.oldest_pallet.loaded_at)}
            </Text>
          )}
        </Card>
        <Card withBorder radius="md">
          <Title order={4} mb="xs">Recent movements</Title>
          <ScrollArea>
            <Table fz="sm" data-testid="recent-movements">
              <Table.Thead><Table.Tr><Table.Th>When</Table.Th><Table.Th>Type</Table.Th><Table.Th>Loc</Table.Th><Table.Th>Pallet</Table.Th><Table.Th>By</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {s?.recent_movements.map((m) => (
                  <Table.Tr key={m.id}>
                    <Table.Td>{fmtDateTime(m.at)}</Table.Td>
                    <Table.Td style={{ whiteSpace: "nowrap" }}><Badge color={m.type === 'load' ? 'blue' : 'orange'} variant="light">{m.type}</Badge></Table.Td>
                    <Table.Td>{m.location_code}</Table.Td>
                    <Table.Td>{m.pallet_number}</Table.Td>
                    <Table.Td>{m.user}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Card>
      </SimpleGrid>

      <Card withBorder radius="md">
        <Group justify="space-between" mb="xs">
          <Title order={4}>Pallets in stock {pallets.data ? `(${pallets.data.count})` : ''}</Title>
          <TextInput placeholder="Search pallet, barcode, product, location" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search pallets" w={{ base: '100%', sm: 320 }} />
        </Group>
        {pallets.isLoading && <Loader size="sm" aria-label="Loading pallets" />}
        {pallets.isError && <Alert color="red" role="alert">Could not load pallets. {pallets.error.message}</Alert>}
        {pallets.data?.results.length === 0 && (
          <Text c="dimmed" role="status" data-testid="pallet-empty">{search ? 'No pallets match your search.' : 'There are no pallets in stock.'}</Text>
        )}
        <ScrollArea>
          <Table fz="sm" data-testid="pallet-table">
            <Table.Thead>
              <Table.Tr><Table.Th>Location</Table.Th><Table.Th>Pallet</Table.Th><Table.Th>Barcode</Table.Th><Table.Th>Product</Table.Th><Table.Th>Qty</Table.Th><Table.Th>Loaded</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {pallets.data?.results.map((p) => (
                <Table.Tr key={p.id}>
                  <Table.Td>{p.location}</Table.Td><Table.Td>{p.pallet_number}</Table.Td><Table.Td>{p.barcode}</Table.Td>
                  <Table.Td>{p.product_name}</Table.Td><Table.Td>{p.quantity}</Table.Td><Table.Td>{fmtDateTime(p.loaded_at)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>
        {pallets.data && pallets.data.count > pallets.data.results.length && (
          <Text size="xs" c="dimmed" mt="xs">Showing the first {pallets.data.results.length}; refine the search to narrow down.</Text>
        )}
      </Card>
    </Stack>
  )
}

function Stat({ label, value, testid, color }: { label: string; value: string | number; testid: string; color?: string }) {
  return (
    <Card withBorder radius="md" padding="sm">
      <Text size="xs" c="dimmed" tt="uppercase">{label}</Text>
      <Text fw={700} fz={28} c={color} data-testid={testid}>{value}</Text>
    </Card>
  )
}
