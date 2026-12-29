import { createFileRoute } from '@tanstack/react-router'
import { timerEvents } from '~/server/events.server'

export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const encoder = new TextEncoder()
        let heartbeat: ReturnType<typeof setInterval> | undefined
        let onChange: (() => void) | undefined
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const send = (event: string, data: unknown) => {
              try { controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) } catch { /* closed */ }
            }
            send('ready', { at: new Date().toISOString() })
            onChange = () => send('change', { at: new Date().toISOString() })
            timerEvents.on('change', onChange)
            heartbeat = setInterval(() => send('ping', { at: new Date().toISOString() }), 25_000)
            request.signal.addEventListener('abort', () => {
              if (heartbeat) clearInterval(heartbeat)
              if (onChange) timerEvents.off('change', onChange)
              try { controller.close() } catch { /* closed */ }
            })
          },
          cancel() {
            if (heartbeat) clearInterval(heartbeat)
            if (onChange) timerEvents.off('change', onChange)
          },
        })
        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          },
        })
      },
    },
  },
})
