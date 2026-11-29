import { useQuery } from '@tanstack/react-query';
import { Box, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import { httpClient } from '../../../shared/api/httpClient';
import type { HealthStatus } from '../../../shared/api/types';

const PIPELINE_STAGES = [
  '1. Customer Order',
  '2. BOM',
  '3. Material Planning',
  '4. Inventory',
  '5. Production Planning',
  '6. Cutting',
  '7. Sewing',
  '8. Quality Control',
  '9. Finished Goods',
  '10. Shipment',
];

export function DashboardPage() {
  const { data: health, isLoading, isError } = useQuery<HealthStatus>({
    queryKey: ['system', 'health'],
    queryFn: async () => {
      const response = await httpClient.get<HealthStatus>('/health');
      return response.data;
    },
  });

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" gutterBottom>
          MEPMS Operations Overview
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Garment Manufacturing ERP — End-to-End Order-to-Shipment Control Tower
        </Typography>
      </Box>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card>
            <CardContent>
              <Typography variant="overline" color="text.secondary">
                Backend API Connectivity
              </Typography>
              <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                {isLoading && <Chip label="Checking API..." size="small" />}
                {isError && <Chip label="API Unreachable" color="warning" size="small" />}
                {health && <Chip label={`Connected (${health.status})`} color="success" size="small" />}
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {health ? `Service: ${health.service}` : 'Start mepms-api on port 8080 to verify live connectivity.'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 8 }}>
          <Card>
            <CardContent>
              <Typography variant="overline" color="text.secondary">
                Garment Manufacturing Lifecycle
              </Typography>
              <Box sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {PIPELINE_STAGES.map((stage) => (
                  <Chip key={stage} label={stage} variant="outlined" color="primary" size="small" />
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}
