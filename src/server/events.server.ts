import { EventEmitter } from 'node:events'

const globalForEvents = globalThis as typeof globalThis & { __timerEvents?: EventEmitter }
export const timerEvents = globalForEvents.__timerEvents ?? new EventEmitter()
timerEvents.setMaxListeners(100)
globalForEvents.__timerEvents = timerEvents

export function broadcastTimerChange() {
  timerEvents.emit('change', { at: new Date().toISOString() })
}
