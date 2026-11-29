import { useState } from 'react';
import { Navigate, useLocation, useNavigate, type Location } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { useAuth } from '../useAuth';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

interface LoginLocationState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>;
  logoutNotice?: string;
}

function resolveSafeRedirectPath(state: LoginLocationState | null): string {
  const from = state?.from;
  if (!from || typeof from.pathname !== 'string') {
    return '/';
  }
  const path = `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
  if (!path.startsWith('/') || path.startsWith('//') || from.pathname === '/login') {
    return '/';
  }
  return path;
}

export function LoginPage() {
  const { isAuthenticated, isInitializing, logoutNotice, clearLogoutNotice, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) ?? null;
  const redirectPath = resolveSafeRedirectPath(locationState);
  const displayedNotice = logoutNotice ?? locationState?.logoutNotice ?? null;

  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  if (isInitializing) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.default',
          p: 3,
        }}
      >
        <Stack spacing={2} sx={{ alignItems: 'center' }}>
          <CircularProgress size={32} aria-label="Restoring session" />
          <Typography variant="body2" color="text.secondary">
            Checking your session...
          </Typography>
        </Stack>
      </Box>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={redirectPath} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      await login({
        username: values.username,
        password: values.password,
      });
      navigate(redirectPath, { replace: true });
    } catch (error: unknown) {
      const apiError = normalizeApiError(error);
      if (apiError.status === 401) {
        // Always display a generic, non-enumerating message for invalid credentials or disabled accounts
        setSubmitError('Invalid username or password, or your account is inactive.');
      } else if (apiError.isNetworkError) {
        setSubmitError('Unable to reach the authentication server. Please check your connection and try again.');
      } else {
        setSubmitError(apiError.detail || 'Unable to sign in right now. Please try again.');
      }
    }
  };

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        px: 2,
        py: 4,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 420 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={3}>
            <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center' }}>
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: 2,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LockOutlined fontSize="small" />
              </Box>
              <Typography variant="h5" component="h1" color="primary">
                MEPMS
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Garment Manufacturing ERP — Sign in to continue
              </Typography>
            </Stack>

            {displayedNotice && !submitError && (
              <Alert severity="warning" role="status" onClose={clearLogoutNotice}>
                {displayedNotice}
              </Alert>
            )}

            {submitError && (
              <Alert severity="error" role="alert">
                {submitError}
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Stack spacing={2.25}>
                <TextField
                  id="login-username"
                  label="Username"
                  autoComplete="username"
                  autoFocus
                  fullWidth
                  required
                  disabled={isSubmitting}
                  error={Boolean(errors.username)}
                  helperText={errors.username?.message}
                  {...register('username')}
                />

                <TextField
                  id="login-password"
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  fullWidth
                  required
                  disabled={isSubmitting}
                  error={Boolean(errors.password)}
                  helperText={errors.password?.message}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            edge="end"
                            size="small"
                            disabled={isSubmitting}
                          >
                            {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                  {...register('password')}
                />

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={isSubmitting}
                  startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : undefined}
                >
                  {isSubmitting ? 'Signing in...' : 'Sign in'}
                </Button>
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
