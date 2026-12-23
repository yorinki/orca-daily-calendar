// Minimal ambient declarations so `tsc` can type-check this worker without @types/node.
// The Orca typings' tsconfig restricts typeRoots to .orca/types, which ship no Node types.

declare const process: {
  env: Record<string, string | undefined>
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function mkdtempSync(prefix: string): string
  export function readdirSync(path: string): string[]
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function rmSync(
    path: string,
    options?: { recursive?: boolean; force?: boolean; maxRetries?: number; retryDelay?: number }
  ): void
  export function writeFileSync(path: string, data: string, encoding?: 'utf8'): void
}

declare module 'node:os' {
  export function homedir(): string
  export function tmpdir(): string
}

declare module 'node:path' {
  export function dirname(path: string): string
  export function join(...parts: string[]): string
}

declare module 'node:sqlite' {
  export type StatementResultingChanges = {
    changes: number | bigint
    lastInsertRowid: number | bigint
  }

  export class StatementSync {
    all(...params: unknown[]): Record<string, unknown>[]
    get(...params: unknown[]): Record<string, unknown> | undefined
    run(...params: unknown[]): StatementResultingChanges
  }

  export class DatabaseSync {
    constructor(location: string, options?: { readOnly?: boolean; timeout?: number })
    exec(sql: string): void
    prepare(sql: string): StatementSync
    close(): void
  }
}
