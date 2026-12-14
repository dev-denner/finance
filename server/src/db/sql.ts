/** Limites do SQLite do Durable Object: no máximo 100 parâmetros por consulta. */
import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

const MAX_PARAMS = 100;

/** `inArray` com um único parâmetro, para listas de qualquer tamanho. */
export function inIds(column: AnyColumn, ids: readonly (number | string)[]): SQL {
  return sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`;
}

/** Divide linhas de um insert para cada bloco caber no limite de parâmetros. */
export function chunks<T>(rows: readonly T[], columnsPerRow: number): T[][] {
  const size = Math.max(1, Math.floor(MAX_PARAMS / columnsPerRow));
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, index) => rows.slice(index * size, (index + 1) * size));
}
