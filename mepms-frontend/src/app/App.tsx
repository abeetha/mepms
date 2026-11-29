import { AuthProvider } from '../features/auth/AuthProvider';
import { NotificationProvider } from '../shared/components/notifications/NotificationProvider';
import { QueryProvider } from './providers/QueryProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { AppRouter } from './router/AppRouter';

export function App() {
  return (
    <ThemeProvider>
      <QueryProvider>
        <NotificationProvider>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </NotificationProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}

export default App;
