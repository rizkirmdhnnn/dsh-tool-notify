import { afterEach, describe, expect, it, vi } from 'vitest'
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
  // plugin injects credentials; provide a stub service so load succeeds
  ;(ctx as unknown as { provide: (name: string, value: unknown) => void }).provide('credentials', {
    resolve: async () => undefined,
    describe: async () => ({ configured: false }),
    set: async () => undefined,
    unset: async () => undefined,
  })
  await ctx.plugin(NotifyPlugin, config)
  return ctx
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('notify tool registration', () => {
  it('registers a callable notify tool', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    const ctx = await setup()
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(result.isError).toBe(false)
    expect(result.value).toEqual({ ok: true, status: 200, channel: 'ntfy' })
  })

  it('exposes the tool schema to system-prompt assembly', async () => {
    const ctx = await setup()
    const schemas = ctx.tools.schemas()
    const notify = schemas.find((s) => s.name === 'notify')
    expect(notify).toBeDefined()
    expect(notify!.description).toContain('notification')
    expect(notify!.parameters.properties).toHaveProperty('message')
  })

  it('presentCall renders a generic card with title and message content', async () => {
    const ctx = await setup()
    const definition = (ctx.tools as unknown as {
      get: (name: string) => { presentCall?: (args: Record<string, unknown>) => unknown } | undefined
    }).get('notify')
    expect(definition?.presentCall).toBeTypeOf('function')
    const view = definition!.presentCall!({ message: 'hi', title: 'T' })
    expect(view).toMatchObject({ card: 'generic', title: 'T' })
  })
})
