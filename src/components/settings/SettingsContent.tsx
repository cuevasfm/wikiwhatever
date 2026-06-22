'use client';

import { useState } from 'react';
import { UsersPanel } from './UsersPanel';
import { RolesPanel } from './RolesPanel';
import { SharesPanel } from './SharesPanel';

type Tab = 'users' | 'roles' | 'shares';

interface Props {
  currentUserEmail: string;
}

export function SettingsContent({ currentUserEmail }: Props) {
  const [tab, setTab] = useState<Tab>('users');

  return (
    <div>
      {/* Tabs */}
      <div style={{
        display: 'flex', gap: 2, marginBottom: 28,
        borderBottom: '1px solid var(--border)',
      }}>
        {([['users', 'Usuarios'], ['roles', 'Roles y permisos'], ['shares', 'Enlaces compartidos']] as [Tab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{
              padding: '8px 16px', fontSize: 13, fontWeight: 500,
              background: 'transparent', border: 'none', cursor: 'pointer',
              color: tab === id ? 'var(--fg)' : 'var(--fg-2)',
              borderBottom: tab === id ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: -1,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'users' && <UsersPanel currentUserEmail={currentUserEmail} />}
      {tab === 'roles' && <RolesPanel />}
      {tab === 'shares' && <SharesPanel />}
    </div>
  );
}
