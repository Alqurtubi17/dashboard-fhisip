import fs from 'fs'
import path from 'path'

export interface MaintenanceState {
  enabled: boolean
  title: string
  message: string
  estimatedDone: string
  updatedAt: string
  updatedBy: string
}

const DEFAULT_STATE: MaintenanceState = {
  enabled: false,
  title: 'Sistem Sedang Dalam Pemeliharaan',
  message:
    'Kami sedang melakukan pembaruan fitur dan pemeliharaan sistem untuk meningkatkan kualitas layanan. Silakan kembali beberapa saat lagi.',
  estimatedDone: '',
  updatedAt: '',
  updatedBy: '',
}

const globalForMaintenance = globalThis as unknown as {
  __maintenanceState?: MaintenanceState
}

function getFilePath(): string {
  return path.join(process.cwd(), 'data', 'maintenance.json')
}

export function getMaintenanceState(): MaintenanceState {
  if (globalForMaintenance.__maintenanceState) {
    return globalForMaintenance.__maintenanceState
  }

  try {
    const filePath = getFilePath()
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8')
      const parsed = JSON.parse(raw)
      const state: MaintenanceState = {
        enabled: Boolean(parsed.enabled),
        title: String(parsed.title || DEFAULT_STATE.title),
        message: String(parsed.message || DEFAULT_STATE.message),
        estimatedDone: String(parsed.estimatedDone || ''),
        updatedAt: String(parsed.updatedAt || ''),
        updatedBy: String(parsed.updatedBy || ''),
      }
      globalForMaintenance.__maintenanceState = state
      return state
    }
  } catch (err) {
    console.error('Error reading maintenance state:', err)
  }

  globalForMaintenance.__maintenanceState = { ...DEFAULT_STATE }
  return globalForMaintenance.__maintenanceState
}

export function saveMaintenanceState(partial: Partial<MaintenanceState>): MaintenanceState {
  const current = getMaintenanceState()
  const next: MaintenanceState = {
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : current.enabled,
    title: partial.title !== undefined && String(partial.title).trim() ? String(partial.title).trim() : current.title,
    message:
      partial.message !== undefined && String(partial.message).trim()
        ? String(partial.message).trim()
        : current.message,
    estimatedDone:
      partial.estimatedDone !== undefined ? String(partial.estimatedDone).trim() : current.estimatedDone,
    updatedAt: new Date().toISOString(),
    updatedBy: partial.updatedBy !== undefined ? String(partial.updatedBy) : current.updatedBy,
  }

  globalForMaintenance.__maintenanceState = next

  try {
    const filePath = getFilePath()
    const dir = path.dirname(filePath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8')
  } catch (err) {
    console.error('Error writing maintenance state:', err)
  }

  return next
}

