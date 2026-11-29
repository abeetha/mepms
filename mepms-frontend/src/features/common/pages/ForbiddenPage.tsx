import { useNavigate } from 'react-router-dom';
import { Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import GppBadOutlined from '@mui/icons-material/GppBadOutlined';
import { useAuth } from '../../auth/useAuth';

export function ForbiddenPage() {
  const navigate = useNavigate();
  const { user, roles } = useAuth();

  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        py: 6,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 520 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={2.5} sx={{ alignItems: 'flex-start' }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <GppBadOutlined color="error" fontSize="large" />
              <Box>
                <Chip label="403 Forbidden" color="error" size="small" variant="outlined" />
                <Typography variant="h5" component="h1" sx={{ mt: 0.5 }}>
                  Access Denied
                </Typography>
              </Box>
            </Stack>

            <Typography variant="body2" color="text.secondary">
              You do not have the required permissions to view this section of MEPMS. If you believe
              you need access, contact your system administrator.
            </Typography>

            {user && (
              <Stack spacing={0.75} sx={{ width: '100%' }}>
                <Typography variant="caption" color="text.secondary">
                  Signed in as <strong>{user.fullName}</strong> (@{user.username})
                </Typography>
                {roles.length > 0 && (
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {roles.map((role) => (
                      <Chip key={role} label={role} size="small" variant="outlined" />
                    ))}
                  </Stack>
                )}
              </Stack>
            )}

            <Button variant="contained" onClick={() => navigate('/', { replace: true })}>
              Return to Dashboard
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
