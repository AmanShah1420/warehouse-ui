export type Role = 'admin' | 'auditor' | 'technician'

export interface User {
  id: number
  username: string
  role: Role
  is_active: boolean
  date_joined: string
  last_login: string | null
}

export interface Pallet {
  id: number
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
  status: 'in_stock' | 'unloaded'
  location: string | null
  last_location_code: string
  loaded_at: string
  loaded_by: string | null
  unloaded_at: string | null
  unloaded_by: string | null
}

export type CellState = 'free' | 'occupied' | 'transfer'

export interface Cell {
  code: string
  column: string
  row: number
  is_transfer_point: boolean
  state: CellState
  pallet: Pallet | null
}

export interface LocationsResponse {
  locations: Cell[]
  occupied: number
  free: number
  server_time: string
}

export interface Shuttle {
  identifier: string
  status: string
  battery_percent: number
  updated_at: string
}

export interface Movement {
  id: number
  type: 'load' | 'unload'
  location_code: string
  at: string
  user: string | null
  pallet_number: string
  product_name: string
  quantity: number
}

export interface Summary {
  total_storage: number
  occupied: number
  free: number
  utilisation_percent: number
  total_units: number
  distinct_products: number
  oldest_pallet: Pallet | null
  top_products: { product_name: string; pallets: number; units: number }[]
  recent_movements: Movement[]
  as_of: string
}

export interface HistoryPoint {
  date: string
  occupied: number
  free: number
  is_today: boolean
}

export interface HistoryResponse {
  days: HistoryPoint[]
  definition: string
  time_zone: string
}

export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}
