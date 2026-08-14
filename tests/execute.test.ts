import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import CredentialProvider from '@deepseek-ai/dsh-credentials'
import * as NotifyPlugin from '../src/index.ts'
import type { Config } from '../src/index.ts'

const signal = new AbortController().signal

async function setup(config: Partial<Config> = {}) {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  // provide a stub ctx.credentials service so resolve() works without a provider
  const creds = {
    resolve: vi.fn(async () => ({ value: 'tok', source: 'env' })),
    describe: vi.fn(async () => ({ configured: true, source: 'env', writable: false })),
    set: vi.fn(async () => undefined),
    unset: vi.fn(async () => undefined),
  }
  ;(ctx as unknown as { provide: (name: string, value: unknown) => void }).provide('credentials', creds)
  await ctx.plugin(NotifyPlugin, config)
  return { ctx, creds }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('notify execute (HTTP)', () => {
  it('POSTs to endpoint with JSON body and returns canonical ok', async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://ntfy.example.com', defaultTopic: 'ops' })
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'build done', title: 'CI', priority: 'high', topic: 'ci-alerts' },
    })
    const [url, opts] = mockFetch.mock.calls[0]
    expect(String(url)).toContain('/ci-alerts')
    expect((opts as RequestInit).method).toBe('POST')
    const body = JSON.parse((opts as RequestInit).body as string)
    expect(body).toMatchObject({ topic: 'ci-alerts', message: 'build done', title: 'CI', priority: 'high' })
    expect(result.value).toEqual({ ok: true, status: 202, channel: 'ntfy' })
  })

  it('uses configured default topic when model omits topic', async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://ntfy.example.com', defaultTopic: 'ops' })
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(String(mockFetch.mock.calls[0][0])).toContain('/ops')
    expect(result.value).toEqual({ ok: true, status: 200, channel: 'ntfy' })
  })

  it('resolves tokenRef through ctx.credentials into Authorization header', async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', mockFetch)
    const { ctx, creds } = await setup({ endpoint: 'https://ntfy.example.com', tokenRef: 'NTFY_TOKEN' })
    await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(creds.resolve).toHaveBeenCalled()
    const headers = (mockFetch.mock.calls[0][1] as RequestInit).headers as Record<string, string>
    expect(headers['Authorization']).toBe('Bearer tok')
  })

  it('returns ok:false canonical value for non-2xx without throwing', async () => {
    const mockFetch = vi.fn(async () => new Response('bad', { status: 500 }))
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://ntfy.example.com' })
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(result.value).toEqual({ ok: false, status: 500, channel: 'ntfy' })
  })

  it('throws (isError) on network failure', async () => {
    const mockFetch = vi.fn(async () => { throw new TypeError('fetch failed') })
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://ntfy.example.com' })
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    // DSH registry converts a thrown execute into isError:true, not a rejection.
    expect(result.isError).toBe(true)
  })

  it('honors exec.signal cancellation (isError, no HTTP sent)', async () => {
    const controller = new AbortController()
    const mockFetch = vi.fn()
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://ntfy.example.com' })
    controller.abort()
    const result = await ctx.tools.execute({
      signal: controller.signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello' },
    })
    expect(result.isError).toBe(true)
    // aborted before dispatch → fetch never called
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('webhook channel POSTs to endpoint directly (no /topic), body without ntfy fields', async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', mockFetch)
    const { ctx } = await setup({ endpoint: 'https://hooks.example.com/x', channel: 'webhook' })
    const result = await ctx.tools.execute({
      signal,
      callId: CallId('c1'),
      name: 'notify',
      arguments: { message: 'hello', title: 'T' },
    })
    const [url, opts] = mockFetch.mock.calls[0]
    expect(String(url)).toBe('https://hooks.example.com/x')
    expect((opts as RequestInit).method).toBe('POST')
    const body = JSON.parse((opts as RequestInit).body as string)
    expect(body).toEqual({ message: 'hello', title: 'T' })
    expect(result.value).toEqual({ ok: true, status: 200, channel: 'webhook' })
  })
})
