import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import {
  NotificationContext,
  type NotificationContextValue,
  type NotificationPayload,
} from './notificationContext';

interface ActiveNotification extends NotificationPayload {
  id: number;
}

interface NotificationProviderProps {
  children: ReactNode;
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const [current, setCurrent] = useState<ActiveNotification | null>(null);
  const [open, setOpen] = useState(false);

  const notify = useCallback((payload: NotificationPayload) => {
    setCurrent({ ...payload, id: Date.now() });
    setOpen(true);
  }, []);

  const notifySuccess = useCallback(
    (message: string) => notify({ message, severity: 'success' }),
    [notify],
  );
  const notifyError = useCallback(
    (message: string) => notify({ message, severity: 'error' }),
    [notify],
  );
  const notifyWarning = useCallback(
    (message: string) => notify({ message, severity: 'warning' }),
    [notify],
  );
  const notifyInfo = useCallback(
    (message: string) => notify({ message, severity: 'info' }),
    [notify],
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notify,
      notifySuccess,
      notifyError,
      notifyWarning,
      notifyInfo,
    }),
    [notify, notifySuccess, notifyError, notifyWarning, notifyInfo],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <Snackbar
        key={current?.id}
        open={open && current !== null}
        autoHideDuration={5000}
        onClose={(_, reason) => {
          if (reason === 'clickaway') {
            return;
          }
          setOpen(false);
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {current ? (
          <Alert
            severity={current.severity}
            variant="filled"
            onClose={() => setOpen(false)}
            sx={{ width: '100%' }}
          >
            {current.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotificationContext.Provider>
  );
}
