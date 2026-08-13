import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as NotifyPlugin from '../src/index.ts'
import type { Config } from '../src/index.ts'

const signal = new AbortController().signal

async function setup(config: Partial<Config> = {}) {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NotifyPlugin, config)
  return ctx
}

describe('notify tool registration', () => {
  it('registers a callable notify tool', async () => {
    const ctx = await setup()
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(result.value).toEqual({ ok: true, status: 0, channel: 'dsh-alerts' })
  })

  it('exposes the tool schema to system-prompt assembly', async () => {
    const ctx = await setup()
    const schemas = ctx.tools.schemas()
    const notify = schemas.find((s) => s.name === 'notify')
    expect(notify).toBeDefined()
    expect(notify!.description).toContain('notification')
    expect(notify!.parameters.properties).toHaveProperty('message')
  })
})
