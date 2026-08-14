import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { credentialRef } from '@deepseek-ai/dsh-credentials'

export const name = 'dsh-tool-notify'
export const inject = ['tools', 'credentials']

export interface Config {
  /** Base URL of the notification endpoint (ntfy server or generic webhook). */
  endpoint: string
  /** Default topic for ntfy-style endpoints when the model does not pass one. */
  defaultTopic: string
  /** HTTP request timeout in milliseconds. */
  timeoutMs: number
  /** Optional credential reference (env-var style name) for a Bearer token. */
  tokenRef?: string
  /** Channel type: 'ntfy' appends /topic and sends ntfy fields; 'webhook' POSTs to endpoint directly. */
  channel?: 'ntfy' | 'webhook'
}

/** Runtime configuration schema for the notify tool plugin. */
export const Config: z<Config> = z.object({
  endpoint: z.string().default('https://ntfy.sh'),
  defaultTopic: z.string().default('dsh-alerts'),
  timeoutMs: z.number().default(10000),
  tokenRef: z.string(),
  channel: z.union(['ntfy', 'webhook']).default('ntfy'),
})

export function apply(ctx: Context, config: Config) {
  ctx.tools.register(defineTool({
    name: 'notify',
    description: 'Send a notification to a configured channel (ntfy / generic webhook). Use when a long task finishes or needs attention.',
    parameters: {
      message: { type: 'string', required: true, description: 'The notification body' },
      title: { type: 'string', description: 'Optional title' },
      priority: {
        type: 'string',
        enum: ['min', 'low', 'default', 'high', 'max'],
        description: 'ntfy priority (default: default)',
      },
      topic: { type: 'string', description: 'Override the configured default topic' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          status: { type: 'number', required: true },
          channel: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.ok
          ? `Notified ${value.channel}, HTTP ${value.status}`
          : `Notify failed (HTTP ${value.status})`,
      }],
    },
    async execute(args, exec) {
      const channel = config.channel ?? 'ntfy'
      const url = channel === 'webhook'
        ? config.endpoint
        : `${config.endpoint}/${args.topic ?? config.defaultTopic}`

      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (config.tokenRef) {
        const resolved = await ctx.credentials.resolve(credentialRef(config.tokenRef))
        if (resolved) headers['Authorization'] = `Bearer ${resolved.value}`
      }

      const body = channel === 'webhook'
        ? JSON.stringify({ message: args.message, title: args.title })
        : JSON.stringify({
            topic: args.topic ?? config.defaultTopic,
            message: args.message,
            title: args.title,
            priority: args.priority ?? 'default',
          })

      const timeoutSignal = AbortSignal.timeout(config.timeoutMs)
      const combined = AbortSignal.any([exec.signal, timeoutSignal])

      try {
        const res = await fetch(url, { method: 'POST', headers, body, signal: combined })
        const status = res.status
        return { ok: status >= 200 && status < 300, status, channel }
      } catch (err) {
        // Infrastructure failure (network, timeout, abort) → throw; registry marks isError.
        throw err
      }
    },
    presentCall: (args) => ({
      card: 'generic',
      title: args.title ?? 'Notify',
      kind: 'other',
      content: [{ type: 'text', text: args.message }],
    }),
  }))
}
