'use client';

import { DeleteAccountSection } from '@/features/account';
import React from 'react';

export interface SettingsDangerZoneProps {
  accountEmail: string;
}

export const SettingsDangerZone: React.FC<SettingsDangerZoneProps> = ({
  accountEmail,
}) => (
  <div className="border-t border-white/[0.08] pt-6">
    <DeleteAccountSection accountEmail={accountEmail} />
  </div>
);
