import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import { StatusChip, type StatusTone } from '../../../shared/components/ui/StatusChip';
import { formatAuditJsonState, formatDateTime } from '../../../shared/utils/formatters';
import type { AuditLogRecord } from '../types';

export interface AuditDetailDialogProps {
  open: boolean;
  entry: AuditLogRecord | null;
  onClose: () => void;
}

function toneForAction(action: string): StatusTone {
  switch (action.toUpperCase()) {
    case 'CREATE':
      return 'success';
    case 'UPDATE':
      return 'info';
    case 'STATUS_CHANGE':
      return 'warning';
    case 'LOGIN':
      return 'primary';
    case 'REFRESH_TOKEN_REUSE_DETECTED':
      return 'error';
    default:
      return 'default';
  }
}

export function AuditDetailDialog({ open, entry, onClose }: AuditDetailDialogProps) {
  const formattedBefore = entry ? formatAuditJsonState(entry.beforeState) : null;
  const formattedAfter = entry ? formatAuditJsonState(entry.afterState) : null;

  return (
    <Dialog
      open={open && entry !== null}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="audit-detail-dialog-title"
    >
      <DialogTitle id="audit-detail-dialog-title" sx={{ pr: 6 }}>
        Audit Event Details
        <IconButton
          aria-label="Close audit event details"
          onClick={onClose}
          size="small"
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>

      {entry && (
        <DialogContent dividers>
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <StatusChip label={entry.action} tone={toneForAction(entry.action)} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {entry.module} · {entry.entityType} #{entry.entityId}
                </Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Event #{entry.id} · {formatDateTime(entry.occurredAt)}
              </Typography>
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Actor
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {entry.actorUsername}
                  {entry.actorId !== null ? ` (ID #${entry.actorId})` : ''}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Correlation ID
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontFamily: 'monospace', fontSize: 12.5, wordBreak: 'break-all' }}
                >
                  {entry.correlationId || '—'}
                </Typography>
              </Grid>
            </Grid>

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                  Before State
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    bgcolor: 'grey.50',
                    minHeight: 140,
                    maxHeight: 320,
                    overflow: 'auto',
                  }}
                >
                  {formattedBefore ? (
                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        fontFamily: 'monospace',
                        fontSize: 12,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {formattedBefore}
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      None (no prior state recorded)
                    </Typography>
                  )}
                </Paper>
              </Grid>

              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                  After State
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    bgcolor: 'grey.50',
                    minHeight: 140,
                    maxHeight: 320,
                    overflow: 'auto',
                  }}
                >
                  {formattedAfter ? (
                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        fontFamily: 'monospace',
                        fontSize: 12,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {formattedAfter}
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      None (no state snapshot recorded)
                    </Typography>
                  )}
                </Paper>
              </Grid>
            </Grid>
          </Stack>
        </DialogContent>
      )}

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
