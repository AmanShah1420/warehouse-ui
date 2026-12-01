import { IconCheck, IconPackage, IconTransfer } from '@tabler/icons-react'
import type { Cell } from '../types'

const COLS = ['A', 'B', 'C', 'D', 'E']
const ROWS = [1, 2, 3, 4, 5]

const LABEL = { free: 'Free', occupied: 'Occupied', transfer: 'Transfer point' } as const

export function WarehouseGrid({ cells, onSelect }: { cells: Cell[]; onSelect: (c: Cell) => void }) {
  const byCode = new Map(cells.map((c) => [c.code, c]))
  return (
    <div className="wh-grid" role="group" aria-label="Warehouse floor, 5 by 5 grid" data-testid="warehouse-grid">
      <div />
      {COLS.map((c) => (
        <div key={c} className="wh-axis" aria-hidden>
          {c}
        </div>
      ))}
      {ROWS.map((r) => (
        <Row key={r} row={r} byCode={byCode} onSelect={onSelect} />
      ))}
    </div>
  )
}

function Row({ row, byCode, onSelect }: { row: number; byCode: Map<string, Cell>; onSelect: (c: Cell) => void }) {
  return (
    <>
      <div className="wh-axis" aria-hidden>
        {row}
      </div>
      {COLS.map((col) => {
        const cell = byCode.get(`${col}${row}`)
        if (!cell) return <div key={col} />
        const Icon = cell.state === 'free' ? IconCheck : cell.state === 'occupied' ? IconPackage : IconTransfer
        const label =
          cell.state === 'occupied' && cell.pallet
            ? `${cell.code}, occupied by pallet ${cell.pallet.pallet_number}, ${cell.pallet.product_name}`
            : `${cell.code}, ${LABEL[cell.state].toLowerCase()}`
        return (
          <button
            key={col}
            type="button"
            className={`wh-cell wh-${cell.state}`}
            data-testid={`cell-${cell.code}`}
            data-state={cell.state}
            aria-label={label}
            onClick={() => onSelect(cell)}
          >
            <span className="code">{cell.code}</span>
            <span className="state">
              <Icon size={12} aria-hidden style={{ verticalAlign: '-1px', marginRight: 2 }} />
              {LABEL[cell.state]}
            </span>
            {cell.pallet && <span className="sub">{cell.pallet.pallet_number}</span>}
          </button>
        )
      })}
    </>
  )
}
