'use client';

import React from 'react';
import { AppShell } from '../../components/shell/AppShell';

/**
 * WorkspaceLayout:
 * For Property Manager / Warden (and other workspace roles), provides the shared
 * fixed-sidebar + sticky-header AppShell layout across all /workspace/* routes.
 *
 * Child pages render cleanly within this parent canvas.
 */
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}

