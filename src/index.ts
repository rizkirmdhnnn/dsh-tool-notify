import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export const name = 'dsh-tool-notify'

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
  // tool registration arrives in a later task
  void config
}
