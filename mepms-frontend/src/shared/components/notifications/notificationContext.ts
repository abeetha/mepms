import { createContext } from 'react';
import type { AlertColor } from '@mui/material';

export interface NotificationPayload {
  message: string;
  severity: AlertColor;
}

export interface NotificationContextValue {
  notify: (payload: NotificationPayload) => void;
  notifySuccess: (message: string) => void;
  notifyError: (message: string) => void;
  notifyWarning: (message: string) => void;
  notifyInfo: (message: string) => void;
}

export const NotificationContext = createContext<NotificationContextValue | null>(null);
