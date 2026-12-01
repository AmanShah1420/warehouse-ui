import { Alert, Button, Group, Modal, NativeSelect, NumberInput, Stack, TextInput } from '@mantine/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import type { Cell, Pallet } from '../types'

interface Props {
  opened: boolean
  onClose: () => void
  freeCells: Cell[]
  initialLocation?: string
  onLoaded: (p: Pallet) => void
}

const empty = { pallet_number: '', barcode: '', product_name: '', quantity: '' as number | string, location: '' }

export function LoadModal({ opened, onClose, freeCells, initialLocation, onLoaded }: Props) {
  const qc = useQueryClient()
  const [v, setV] = useState(empty)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (opened) {
      setV({ ...empty, location: initialLocation ?? '' })
      setClientErrors({})
      mutation.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, initialLocation])

  const mutation = useMutation<Pallet, ApiError, typeof v>({
    mutationFn: (body) =>
      api<Pallet>('/pallets/load/', {
        method: 'POST',
        body: { ...body, quantity: Number(body.quantity) },
      }),
    onSuccess: (pallet) => {
      qc.invalidateQueries({ queryKey: ['locations'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['pallets'] })
      onLoaded(pallet)
    },
    onError: () => qc.invalidateQueries({ queryKey: ['locations'] }), // a conflict means our map was stale
  })

  const serverField = (name: string) => mutation.error?.fields?.[name]?.[0]
  const err = (name: keyof typeof v) => clientErrors[name] ?? serverField(name)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!v.pallet_number.trim()) errs.pallet_number = 'Enter the pallet number.'
    if (v.barcode.trim().length < 3) errs.barcode = 'Enter the barcode (at least 3 characters).'
    if (!v.product_name.trim()) errs.product_name = 'Enter the item / product name.'
    const q = Number(v.quantity)
    if (v.quantity === '' || !Number.isInteger(q) || q < 1 || q > 100000) errs.quantity = 'Quantity must be a whole number from 1 to 100000.'
    if (!v.location) errs.location = 'Choose a destination location.'
    setClientErrors(errs)
    if (Object.keys(errs).length === 0) mutation.mutate(v)
  }

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV({ ...v, [k]: e.target.value })
    setClientErrors(({ [k]: _dropped, ...rest }) => rest)
  }

  const options = [{ value: '', label: 'Select a free location…' }, ...freeCells.map((c) => ({ value: c.code, label: c.code }))]
  // Keep a preselected-but-now-taken location visible so the server's conflict message makes sense.
  if (v.location && !freeCells.some((c) => c.code === v.location)) options.push({ value: v.location, label: `${v.location} (no longer free)` })

  const formError = mutation.error && Object.keys(mutation.error.fields ?? {}).length === 0 ? mutation.error.message : null

  return (
    <Modal opened={opened} onClose={onClose} title="Load pallet" centered>
      <form onSubmit={submit} noValidate data-testid="load-form">
        <Stack>
          {freeCells.length === 0 && <Alert color="yellow" role="status">Warehouse full. Unload a pallet before loading another.</Alert>}
          {formError && (
            <Alert color="red" role="alert" data-testid="load-error">
              {formError}
            </Alert>
          )}
          <TextInput label="Pallet number" value={v.pallet_number} onChange={set('pallet_number')} error={err('pallet_number')} data-autofocus required />
          <TextInput label="Barcode" value={v.barcode} onChange={set('barcode')} error={err('barcode')} required />
          <TextInput label="Item / product name" value={v.product_name} onChange={set('product_name')} error={err('product_name')} required />
          <NumberInput
            label="Quantity"
            value={v.quantity}
            onChange={(val) => {
              setV({ ...v, quantity: val })
              setClientErrors(({ quantity: _q, ...rest }) => rest)
            }}
            error={err('quantity')}
            min={1}
            max={100000}
            allowDecimal={false}
            allowNegative={false}
            required
          />
          <NativeSelect label="Destination location" data={options} value={v.location} onChange={set('location')} error={err('location')} required />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={freeCells.length === 0} data-testid="load-submit">
              Load pallet
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  )
}
