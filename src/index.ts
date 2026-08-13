import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-tool-notify'
export const inject = ['tools']

export interface Config {
  /** Base URL of the notification endpoint (ntfy server or generic webhook). */
  endpoint: string
  /** Default topic for ntfy-style endpoints when the model does not pass one. */
  defaultTopic: string
  /** HTTP request timeout in milliseconds. */
  timeoutMs: number
  /** Optional credential reference (env-var style name) for a Bearer token. */
  tokenRef?: string
}

/** Runtime configuration schema for the notify tool plugin. */
export const Config: z<Config> = z.object({
  endpoint: z.string().default('https://ntfy.sh'),
  defaultTopic: z.string().default('dsh-alerts'),
  timeoutMs: z.number().default(10000),
  tokenRef: z.string(),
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
    async execute(_args, _exec) {
      // stub for now — real HTTP lands in the next task
      return { ok: true, status: 0, channel: config.defaultTopic }
    },
  }))
}
