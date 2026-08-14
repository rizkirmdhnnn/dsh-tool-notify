import { describe, expect, it } from 'vitest'
import { Config } from '../src/index.ts'

// Schemastery implements Standard Schema v1: `~standard.validate(value)`
// fills defaults and returns `{ value }` on success, or issues a list of
// problems. Cordis runs this at plugin load; these tests assert the schema
// carries the intended defaults and optionality through the public API.

type StandardSchemaLike = {
  '~standard': {
    version: 1
    vendor: string
    validate: (value: unknown) => { value: unknown } | { issues: unknown[] }
  }
}

function validateWithDefaults(schema: unknown, input: unknown): Record<string, unknown> {
  const std = (schema as StandardSchemaLike)['~standard']
  const result = std.validate(input)
  if ('issues' in result) throw new Error(`schema rejected input: ${JSON.stringify(result.issues)}`)
  return result.value as Record<string, unknown>
}

describe('notify Config schema', () => {
  it('fills defaults for endpoint, defaultTopic, timeoutMs', () => {
    const value = validateWithDefaults(Config, {})
    expect(value.endpoint).toBe('https://ntfy.sh')
    expect(value.defaultTopic).toBe('dsh-alerts')
    expect(value.timeoutMs).toBe(10000)
  })

  it('keeps tokenRef undefined when not configured', () => {
    const value = validateWithDefaults(Config, {})
    expect(value.tokenRef).toBeUndefined()
  })

  it('defaults channel to ntfy', () => {
    const value = validateWithDefaults(Config, {})
    expect(value.channel).toBe('ntfy')
  })

  it('accepts and preserves explicit values', () => {
    const value = validateWithDefaults(Config, {
      endpoint: 'https://ntfy.example.com',
      defaultTopic: 'ops',
      timeoutMs: 5000,
      tokenRef: 'NTFY_TOKEN',
      channel: 'webhook',
    })
    expect(value.endpoint).toBe('https://ntfy.example.com')
    expect(value.defaultTopic).toBe('ops')
    expect(value.timeoutMs).toBe(5000)
    expect(value.tokenRef).toBe('NTFY_TOKEN')
    expect(value.channel).toBe('webhook')
  })
})
