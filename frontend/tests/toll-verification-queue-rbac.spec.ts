import { test, expect } from '@playwright/test';
import { NextRequest } from 'next/server';
import { GET } from '../app/api/admin/toll-verification-queue/route';

/**
 * Isolated unit tests for Toll Verification Queue RBAC Security Fix.
 * 
 * Safety & Isolation:
 * - Completely offline: No database connection, no network calls to Supabase.
 * - Clean dependency injection via optional injectedClient.
 * - Covers all 7 required security scenarios.
 */

function createMockSupabaseClient({
  user = null,
  authError = null,
  userRoles = [],
  rolesError = null,
  shouldThrow = false,
}: {
  user?: { id: string; email?: string } | null;
  authError?: any;
  userRoles?: any;
  rolesError?: any;
  shouldThrow?: boolean;
}) {
  if (shouldThrow) {
    return {
      auth: {
        getUser: async () => {
          throw new Error('Unexpected runtime exception during auth check');
        },
      },
    };
  }

  return {
    auth: {
      getUser: async () => ({
        data: { user },
        error: authError,
      }),
    },
    from: (table: string) => {
      if (table === 'user_roles') {
        return {
          select: (_cols: string) => ({
            eq: async (_col: string, _val: any) => ({
              data: userRoles,
              error: rolesError,
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
      };
    },
  };
}

test.describe('Admin Toll Verification Queue: RBAC & Security Scenarios', () => {
  const dummyRequest = new NextRequest('http://localhost:3000/api/admin/toll-verification-queue');

  test('Scenario 1: Unauthenticated request is rejected with 401 Unauthorized', async () => {
    const mockClient = createMockSupabaseClient({
      user: null,
      authError: null,
    });

    const res = await GET(dummyRequest, mockClient);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.error).toBe('Unauthorized: Authentication required');
    expect(body.data).toBeUndefined();
  });

  test('Scenario 2: Authenticated normal customer (no admin role) is rejected with 403 Forbidden', async () => {
    const mockClient = createMockSupabaseClient({
      user: { id: 'customer-user-123', email: 'passenger@example.com' },
      userRoles: [], // Normal customer has no administrative user_roles entry
    });

    const res = await GET(dummyRequest, mockClient);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error).toBe('Forbidden: Insufficient administrative privileges');
    expect(body.data).toBeUndefined();
  });

  test('Scenario 3: Authorized administrator is granted access (200 OK) with queue data', async () => {
    // 3a: admin role
    const adminClient = createMockSupabaseClient({
      user: { id: 'admin-user-001', email: 'ops@urgenttaxis.in' },
      userRoles: [{ roles: { role_code: 'admin' } }],
    });

    const adminRes = await GET(dummyRequest, adminClient);
    const adminBody = await adminRes.json();

    expect(adminRes.status).toBe(200);
    expect(adminBody.success).toBe(true);
    expect(adminBody.count).toBe(2);
    expect(Array.isArray(adminBody.data)).toBe(true);
    expect(adminBody.data[0].id).toBe('vq-1');
    expect(adminBody.data[1].id).toBe('vq-2');

    // 3b: super_admin role
    const superAdminClient = createMockSupabaseClient({
      user: { id: 'super-admin-001', email: 'founder@urgenttaxis.in' },
      userRoles: [{ roles: { role_code: 'super_admin' } }],
    });

    const superRes = await GET(dummyRequest, superAdminClient);
    const superBody = await superRes.json();

    expect(superRes.status).toBe(200);
    expect(superBody.success).toBe(true);
    expect(superBody.count).toBe(2);
    expect(superBody.data.length).toBe(2);
  });

  test('Scenario 4: Expired or invalid session token is rejected with 401 Unauthorized', async () => {
    const mockClient = createMockSupabaseClient({
      user: null,
      authError: { message: 'JWT expired' },
    });

    const res = await GET(dummyRequest, mockClient);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.error).toBe('Unauthorized: Authentication required');
    expect(body.data).toBeUndefined();
  });

  test('Scenario 5: Database role query failure fails closed with 500 and withholds data', async () => {
    const mockClient = createMockSupabaseClient({
      user: { id: 'admin-user-001', email: 'ops@urgenttaxis.in' },
      rolesError: { message: 'Database connection timeout' },
    });

    const res = await GET(dummyRequest, mockClient);
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).toBe('Internal Server Error: Authorization check failed');
    expect(body.data).toBeUndefined();
  });

  test('Scenario 6: Unexpected runtime exception returns 500 with sanitized error message', async () => {
    const mockClient = createMockSupabaseClient({
      shouldThrow: true,
    });

    const res = await GET(dummyRequest, mockClient);
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).toBe('Failed to retrieve verification queue');
    expect(body.details).toContain('Unexpected runtime exception');
    expect(body.data).toBeUndefined();
  });

  test('Scenario 7: Malformed or non-admin role records fail closed with 403 Forbidden', async () => {
    // 7a: null userRoles
    const nullRolesClient = createMockSupabaseClient({
      user: { id: 'user-null-roles' },
      userRoles: null,
    });
    const nullRes = await GET(dummyRequest, nullRolesClient);
    expect(nullRes.status).toBe(403);
    const nullBody = await nullRes.json();
    expect(nullBody.data).toBeUndefined();

    // 7b: empty or malformed role object
    const malformedRolesClient = createMockSupabaseClient({
      user: { id: 'user-malformed' },
      userRoles: [{ roles: null }, { roles: { role_code: '' } }],
    });
    const malformedRes = await GET(dummyRequest, malformedRolesClient);
    expect(malformedRes.status).toBe(403);
    const malformedBody = await malformedRes.json();
    expect(malformedBody.data).toBeUndefined();

    // 7c: non-admin role (fleet_manager / dispatcher / billing_clerk without super_admin/admin)
    const fleetClient = createMockSupabaseClient({
      user: { id: 'fleet-user-001' },
      userRoles: [{ roles: { role_code: 'fleet_manager' } }],
    });
    const fleetRes = await GET(dummyRequest, fleetClient);
    expect(fleetRes.status).toBe(403);
    const fleetBody = await fleetRes.json();
    expect(fleetBody.data).toBeUndefined();
  });
});
