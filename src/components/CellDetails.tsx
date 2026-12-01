import { Alert, Badge, Button, Divider, Group, Modal, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import type { Cell, Pallet } from '../types'
import { fmtDateTime } from './format'

interface Props {
  cell: Cell | null
  canOperate: boolean
  fullScreen: boolean
  onClose: () => void
  onLoadHere: (code: string) => void
}

export function CellDetails({ cell, canOperate, fullScreen, onClose, onLoadHere }: Props) {
  const qc = useQueryClient()
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const code = cell?.code
  const pallet = cell?.pallet ?? null

  useEffect(() => setConfirmId(null), [code, pallet?.id])

  const unload = useMutation<Pallet, ApiError, number>({
    mutationFn: (palletId) => api<Pallet>(`/locations/${code}/unload/`, { method: 'POST', body: { pallet_id: palletId } }),
    onSuccess: (p) => {
      notifications.show({ color: 'green', title: 'Unloaded', message: `Pallet ${p.pallet_number} returned to A1 and left stock. ${code} is now free.` })
      onClose()
    },
    onSettled: () => {
      setConfirmId(null)
      qc.invalidateQueries({ queryKey: ['locations'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['pallets'] })
    },
  })

  useEffect(() => unload.reset(), [code]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal opened={!!cell} onClose={onClose} fullScreen={fullScreen} centered title={cell ? `Location ${cell.code}` : ''}>
      {cell && (
        <Stack data-testid="cell-details">
          {cell.state === 'transfer' && (
            <Text>A1 is the transfer point: pallets enter and leave the warehouse here. It never stores a pallet.</Text>
          )}
          {cell.state === 'free' && (
            <>
              <Badge color="green" size="lg" variant="light">
                Free
              </Badge>
              <Text>This storage location is empty.</Text>
              {canOperate && (
                <Button onClick={() => onLoadHere(cell.code)} data-testid="load-here">
                  Load a pallet here
                </Button>
              )}
            </>
          )}
          {cell.state === 'occupied' && pallet && (
            <>
              <Badge color="red" size="lg" variant="light">
                Occupied
              </Badge>
              <PalletFacts pallet={pallet} />
              {unload.error && (
                <Alert color="red" role="alert" data-testid="unload-error">
                  {unload.error.message}
                </Alert>
              )}
              {canOperate && (
                <>
                  <Divider />
                  {confirmId === pallet.id ? (
                    <Group>
                      <Button color="red" loading={unload.isPending} onClick={() => unload.mutate(pallet.id)} data-testid="unload-confirm">
                        Confirm unload of {pallet.pallet_number}
                      </Button>
                      <Button variant="default" onClick={() => setConfirmId(null)}>
                        Keep
                      </Button>
                    </Group>
                  ) : (
                    <Button color="red" variant="light" onClick={() => setConfirmId(pallet.id)} data-testid="unload-button">
                      Unload
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </Stack>
      )}
    </Modal>
  )
}

export function PalletFacts({ pallet }: { pallet: Pallet }) {
  const rows: [string, string][] = [
    ['Pallet number', pallet.pallet_number],
    ['Barcode', pallet.barcode],
    ['Item / product', pallet.product_name],
    ['Quantity', String(pallet.quantity)],
    ['Loaded at', fmtDateTime(pallet.loaded_at)],
    ['Loaded by', pallet.loaded_by ?? '—'],
  ]
  return (
    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px' }} data-testid="pallet-facts">
      {rows.map(([k, val]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt style={{ color: 'var(--mantine-color-dimmed)' }}>{k}</dt>
          <dd style={{ margin: 0, fontWeight: 500, wordBreak: 'break-word' }}>{val}</dd>
        </div>
      ))}
    </dl>
  )
}
