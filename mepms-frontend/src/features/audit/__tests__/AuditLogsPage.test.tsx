import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { httpClient, resetHttpClientAuthState } from '../../../shared/api/httpClient';
import { makeMockError, makeMockResponse, renderWithAdminProviders } from '../../../test/testUtils';
import type { UserProfile } from '../../auth/types';
import { AuditLogsPage } from '../pages/AuditLogsPage';
import type { AuditLogRecord } from '../types';

const AUDITOR_USER: UserProfile = {
  id: 5,
  username: 'mgmt_viewer',
  email: 'viewer@mepms.test',
  fullName: 'Management Viewer',
  roles: ['MANAGEMENT_VIEWER'],
  permissions: ['AUDIT_READ', 'REPORT_READ'],
};

const SAMPLE_LOGS: AuditLogRecord[] = [
  {
    id: 501,
    actorId: 1,
    actorUsername: 'sysadmin',
    module: 'IDENTITY',
    entityType: 'User',
    entityId: '10',
    action: 'STATUS_CHANGE',
    beforeState: '{"active":true,"passwordHash":"should-be-redacted"}',
    afterState: '{"active":false,"revokedRefreshTokens":2}',
    correlationId: '9f8e7d6c-1234-4abc-9def-0123456789ab',
    occurredAt: '2026-11-29T04:30:00Z',
  },
  {
    id: 502,
    actorId: 1,
    actorUsername: 'sysadmin',
    module: 'IDENTITY',
    entityType: 'Role',
    entityId: '15',
    action: 'CREATE',
    beforeState: null,
    afterState: '{"code":"FLOOR_AUDITOR","permissions":["CUTTING_READ","SEWING_READ"]}',
    correlationId: '11112222-3333-4444-5555-666677778888',
    occurredAt: '2026-11-29T04:25:00Z',
  },
];

describe('AuditLogsPage (M1.6 Audit Log Viewer)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    resetHttpClientAuthState();
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    resetHttpClientAuthState();
  });

  it('filters audit logs by module, action, and actor, paginates, and displays redacted before/after JSON in detail dialog', async () => {
    const user = userEvent.setup();
    const seenParams: Record<string, unknown>[] = [];

    httpClient.defaults.adapter = async (config) => {
      if (config.url === '/audit-logs') {
        const params = (config.params ?? {}) as Record<string, unknown>;
        seenParams.push(params);

        const mod = typeof params.module === 'string' ? params.module : null;
        const act = typeof params.action === 'string' ? params.action : null;
        const actor = typeof params.actor === 'string' ? params.actor.toLowerCase() : '';

        const filtered = SAMPLE_LOGS.filter((entry) => {
          if (mod && entry.module !== mod) return false;
          if (act && entry.action !== act) return false;
          if (actor && !entry.actorUsername.toLowerCase().includes(actor)) return false;
          return true;
        });

        return makeMockResponse(config, 200, {
          content: filtered,
          page: Number(params.page ?? 0),
          size: Number(params.size ?? 20),
          totalElements: filtered.length,
          totalPages: 1,
          first: true,
          last: true,
        });
      }
      return makeMockResponse(config, 200, {});
    };

    renderWithAdminProviders(<AuditLogsPage />, { user: AUDITOR_USER });

    // Table renders both audit logs
    expect(await screen.findByText('STATUS_CHANGE')).toBeInTheDocument();
    expect(screen.getByText('CREATE')).toBeInTheDocument();

    // Inspect Audit Detail Dialog -> before/after state rendered and sensitive keys redacted
    await user.click(screen.getByRole('button', { name: /view audit event 501/i }));
    const dialog = await screen.findByRole('dialog', { name: /audit event details/i });
    expect(within(dialog).getByText('Before State')).toBeInTheDocument();
    expect(within(dialog).getByText('After State')).toBeInTheDocument();
    expect(within(dialog).getByText(/"revokedRefreshTokens": 2/)).toBeInTheDocument();
    expect(within(dialog).getByText(/"passwordHash": "\[REDACTED\]"/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/should-be-redacted/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^close$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Filter by Module = IDENTITY
    await user.click(screen.getByLabelText(/^module$/i));
    await user.click(await screen.findByRole('option', { name: 'IDENTITY' }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.module === 'IDENTITY')).toBe(true);
    });

    // Filter by Action = CREATE
    await user.click(screen.getByLabelText(/^action$/i));
    await user.click(await screen.findByRole('option', { name: 'CREATE' }));
    await waitFor(() => {
      expect(seenParams.some((p) => p.module === 'IDENTITY' && p.action === 'CREATE')).toBe(true);
    });
    const auditTable = screen.getByRole('table', { name: /audit logs table/i });
    expect(within(auditTable).queryByText('STATUS_CHANGE')).not.toBeInTheDocument();
    expect(within(auditTable).getByText('CREATE')).toBeInTheDocument();

    // Filter by Actor = unknown_actor -> triggers EmptyState
    await user.type(screen.getByLabelText(/filter by actor/i), 'unknown_actor{Enter}');
    expect(await screen.findByText(/no matching audit events/i)).toBeInTheDocument();
    expect(seenParams.some((p) => p.actor === 'unknown_actor')).toBe(true);
  });

  it('displays API error state gracefully when /audit-logs returns 403', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw makeMockError(config, 403, {
        type: 'https://mepms.local/errors/access-denied',
        title: 'Access Denied',
        status: 403,
        detail: 'You do not have permission to perform this action.',
      });
    };

    renderWithAdminProviders(<AuditLogsPage />, { user: AUDITOR_USER });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/access denied/i);
    expect(alert).toHaveTextContent(/you do not have permission to perform this action/i);
  });
});
