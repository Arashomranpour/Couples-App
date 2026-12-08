import type { Context, Hono } from 'hono';
import { bad } from './util';

export type Env = { Variables: { user: string; couple: string } };
export type App = Hono<Env, any, any>;
export type Ctx = Context<Env>;

/** Partition key of the signed-in couple. Every piece of couple data lives under it. */
export const pkOf = (c: Ctx) => 'C#' + c.get('couple');

export async function body(c: Ctx): Promise<any> {
  try {
    return await c.req.json();
  } catch {
    throw bad('Invalid JSON');
  }
}
