import { schema, type Row, type Table } from './schema';

export type Where = Record<string, any>;
/** `since` keeps rows where a column is at or after a value. `like` keeps rows where any listed column contains the text. */
export type FindOptions = { order?: string; desc?: boolean; limit?: number; since?: [column: string, value: number | string]; like?: [columns: string[], text: string] };

/** The few database operations the hospital rules need. A null value matches empty, an array matches any. */
export interface Store {
  get(t: Table, id: string | null | undefined): Promise<Row | null>;
  find(t: Table, where?: Where, o?: FindOptions): Promise<Row[]>;
  insert(t: Table, row: Row): Promise<Row>;
  update(t: Table, id: string, patch: Row): Promise<Row>;
}
export interface Database { tx<T>(fn: (s: Store) => Promise<T>): Promise<T> }

const defaults = (t: Table): Row => Object.fromEntries(Object.entries(schema[t]).map(([k, spec]) => {
  const m = /default '?([^']*)'?$/.exec(spec);
  if (!m) return [k, null];
  return [k, spec.startsWith('text') ? m[1] : JSON.parse(m[1])];
}));

/** In-memory database for tests and the browser preview. */
export class MemoryDatabase implements Database {
  private data: Record<string, Map<string, Row>> = {};
  private last: Promise<unknown> = Promise.resolve();
  constructor() { for (const t of Object.keys(schema)) this.data[t] = new Map(); }

  tx<T>(fn: (s: Store) => Promise<T>): Promise<T> {
    const run = this.last.then(async () => {
      const undo: (() => void)[] = [];
      try { return await fn(this.store(undo)); } catch (e) { undo.reverse().forEach(u => u()); throw e; }
    });
    this.last = run.catch(() => {});
    return run;
  }

  private store(undo: (() => void)[]): Store {
    const table = (t: Table) => this.data[t];
    return {
      async get(t, id) { const r = id ? table(t).get(id) : null; return r ? structuredClone(r) : null; },
      async find(t, where = {}, o = {}) {
        let rows = [...table(t).values()].filter(r => Object.entries(where).every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v)
          && (!o.since || (r[o.since[0]] != null && r[o.since[0]] >= o.since[1])) && (!o.like || o.like[0].some(k => String(r[k] ?? '').toLowerCase().includes(o.like![1].toLowerCase()))));
        if (o.order) rows.sort((a, b) => (a[o.order!] < b[o.order!] ? -1 : a[o.order!] > b[o.order!] ? 1 : 0) * (o.desc ? -1 : 1));
        if (o.limit) rows = rows.slice(0, o.limit);
        return structuredClone(rows);
      },
      async insert(t, row) {
        const r = { ...defaults(t), ...structuredClone(row) };
        table(t).set(r.id, r); undo.push(() => table(t).delete(r.id));
        return structuredClone(r);
      },
      async update(t, id, patch) {
        const old = table(t).get(id); if (!old) throw new Error(`${t} ${id} not found`);
        const r = { ...old, ...structuredClone(patch) };
        table(t).set(id, r); undo.push(() => table(t).set(id, old));
        return structuredClone(r);
      },
    };
  }
}
