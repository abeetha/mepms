import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';

interface ModulePlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
}

export function ModulePlaceholderPage({ title, phase, description }: ModulePlaceholderPageProps) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          <Chip label={phase} color="primary" size="small" variant="outlined" />
          <Typography variant="h5">{title}</Typography>
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
