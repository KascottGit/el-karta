import { randomUUID } from 'node:crypto';
import type { Page, Route } from '@playwright/test';

/**
 * A stand-in for the Supabase HTTP API, only for UI-only specs (the list pages' layout and flows)
 * that must run where the local stack cannot. It never replaces the local-stack specs: RLS,
 * saving, sharing and sign-in by e-mail are tested only against the real stack.
 *
 * It seeds a signed-in session into supabase-js's storage once per test and answers the PostgREST
 * calls `SupabaseRepository` makes from in-memory tables (select with `eq` filters and `order`,
 * insert, update, delete, `create_project`, `share_project`), plus the auth calls for a magic link,
 * the user and sign-out. Anything else replies 501 with what was not mocked.
 */

type Row = Record<string, unknown>;

export interface MockSupabase {
  tables: Record<string, Row[]>;
  email: string;
}

const API = /\/(rest|auth|storage|functions)\/v1\//;

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function sessionFor(email: string) {
  const user = {
    id: randomUUID(),
    aud: 'authenticated',
    role: 'authenticated',
    email,
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 24 * 3600;
  const claims = {
    sub: user.id,
    email,
    role: 'authenticated',
    aud: 'authenticated',
    exp: expiresAt,
  };
  return {
    user,
    session: {
      access_token: `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(claims)}.mock`,
      refresh_token: 'mock-refresh',
      token_type: 'bearer',
      expires_in: 24 * 3600,
      expires_at: expiresAt,
      user,
    },
  };
}

class NotMocked extends Error {}

const CONTROL = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict']);

function matches(row: Row, params: URLSearchParams) {
  for (const [key, value] of params) {
    if (CONTROL.has(key)) continue;
    if (!value.startsWith('eq.')) throw new NotMocked(`filter ${key}=${value}`);
    if (String(row[key]) !== value.slice(3)) return false;
  }
  return true;
}

function ordered(rows: Row[], order: string | null) {
  if (!order) return rows;
  const keys = order.split(',').map((part) => {
    const [column = '', direction] = part.split('.');
    return { column, sign: direction === 'desc' ? -1 : 1 };
  });
  return [...rows].sort((a, b) => {
    for (const { column, sign } of keys) {
      const x = a[column] as string | number;
      const y = b[column] as string | number;
      if (x < y) return -sign;
      if (x > y) return sign;
    }
    return 0;
  });
}

/** Columns, and embedded tables as `table(columns)` whose rows point back with `project_id`. */
function picked(rows: Row[], select: string | null, tables: Record<string, Row[]>): Row[] {
  if (!select || select === '*') return rows;
  const columns = select.match(/\w+\([^)]*\)|[^,]+/g) ?? [];
  return rows.map((row) =>
    Object.fromEntries(
      columns.map((column) => {
        const embed = /^(\w+)\(([^)]*)\)$/.exec(column);
        if (!embed) return [column, row[column]];
        const [, table = '', inner = ''] = embed;
        const related = (tables[table] ?? []).filter((r) => r['project_id'] === row['id']);
        return [table, picked(related, inner, tables)];
      }),
    ),
  );
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};

const reply = (route: Route, status: number, body?: unknown) =>
  route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Signs `page` in as a new user and answers its Supabase calls from memory. */
export async function mockSupabase(
  page: Page,
  { signedIn = true, email = 'test@example.se' } = {},
): Promise<MockSupabase> {
  const { user, session } = sessionFor(email);
  const mock: MockSupabase = {
    tables: { projects: [], floors: [], attachments: [], project_members: [] },
    email,
  };
  const now = () => new Date().toISOString();

  if (signedIn) {
    await page.addInitScript((value) => {
      // Once per test, so a reload after signing out stays signed out.
      if (sessionStorage.getItem('mock-supabase-seeded')) return;
      sessionStorage.setItem('mock-supabase-seeded', '1');
      // supabase-js's default key for a project URL on 127.0.0.1 or localhost.
      for (const key of ['sb-127-auth-token', 'sb-localhost-auth-token']) {
        localStorage.setItem(key, value);
      }
    }, JSON.stringify(session));
  }

  const rest = async (route: Route, url: URL) => {
    const request = route.request();
    const [, name = ''] = url.pathname.split('/rest/v1/');
    const single = (request.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const answer = (rows: Row[]) => {
      if (!single) return reply(route, 200, rows);
      if (rows.length !== 1) return reply(route, 406, { code: 'PGRST116', message: 'not one row' });
      return reply(route, 200, rows[0]);
    };

    if (name === 'rpc/create_project') {
      const { project, floors } = request.postDataJSON() as {
        project: { id: string; name: string; kind: string; data: { schemaVersion: number } };
        floors: {
          id: string;
          buildingId: string;
          name: string;
          sortOrder: number;
          data: { schemaVersion: number };
        }[];
      };
      mock.tables['projects']!.push({
        ...project,
        owner_id: user.id,
        version: 1,
        schema_version: project.data.schemaVersion,
        created_at: now(),
        updated_at: now(),
      });
      mock.tables['project_members']!.push({
        project_id: project.id,
        user_id: user.id,
        role: 'owner',
      });
      for (const floor of floors) {
        mock.tables['floors']!.push({
          id: floor.id,
          project_id: project.id,
          building_id: floor.buildingId,
          name: floor.name,
          sort_order: floor.sortOrder,
          data: floor.data,
          schema_version: floor.data.schemaVersion,
          version: 1,
          created_at: now(),
          updated_at: now(),
        });
      }
      return reply(route, 200, null);
    }
    if (name === 'rpc/share_project') return reply(route, 200, null);
    if (name.startsWith('rpc/')) throw new NotMocked(name);

    const table = (mock.tables[name] ??= []);
    const params = url.searchParams;
    const hits = table.filter((row) => matches(row, params));
    switch (request.method()) {
      case 'GET':
      case 'HEAD':
        return answer(
          picked(ordered(hits, params.get('order')), params.get('select'), mock.tables),
        );
      case 'POST': {
        const body = request.postDataJSON() as Row | Row[];
        const rows = (Array.isArray(body) ? body : [body]).map((row) => ({
          created_at: now(),
          updated_at: now(),
          ...row,
        }));
        table.push(...rows);
        return answer(picked(rows, params.get('select'), mock.tables));
      }
      case 'PATCH': {
        const body = request.postDataJSON() as Row;
        for (const row of hits) Object.assign(row, body, { updated_at: now() });
        return answer(picked(hits, params.get('select'), mock.tables));
      }
      case 'DELETE':
        mock.tables[name] = table.filter((row) => !hits.includes(row));
        return answer(picked(hits, params.get('select'), mock.tables));
      default:
        throw new NotMocked(`${request.method()} ${name}`);
    }
  };

  await page.route(
    (url) => API.test(url.pathname),
    async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = new URL(request.url());
      const path = url.pathname;
      try {
        if (path.includes('/rest/v1/')) await rest(route, url);
        else if (path.endsWith('/auth/v1/user')) await reply(route, 200, user);
        else if (path.endsWith('/auth/v1/logout')) await reply(route, 204);
        else if (path.endsWith('/auth/v1/otp')) await reply(route, 200, {});
        else throw new NotMocked(`${request.method()} ${path}`);
      } catch (error) {
        if (!(error instanceof NotMocked)) throw error;
        return reply(route, 501, { message: `mock-supabase does not mock ${error.message}` });
      }
    },
  );
  return mock;
}
