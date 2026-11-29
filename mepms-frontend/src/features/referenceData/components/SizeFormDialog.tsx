import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { TextField } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import type { CreateSizePayload, SizeRecord, UpdateSizePayload } from '../types';

const sizeBaseFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Size name is required')
    .max(60, 'Size name must not exceed 60 characters'),
  sizeGroup: z
    .string()
    .trim()
    .min(2, 'Size group must be between 2 and 30 characters')
    .max(30, 'Size group must be between 2 and 30 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Size group may only contain letters, digits, underscores, and hyphens',
    ),
  sortOrder: z
    .string()
    .trim()
    .min(1, 'Sort order is required')
    .refine(
      (val) => /^\d+$/.test(val) && Number.parseInt(val, 10) >= 0,
      'Sort order must be a whole number (0 or greater)',
    ),
  description: z.string().trim().max(255, 'Description must not exceed 255 characters'),
};

const createSizeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Size code is required')
    .max(20, 'Size code must be between 1 and 20 characters')
    .regex(
      /^[A-Za-z0-9._/-]+$/,
      'Size code may only contain letters, digits, dots, underscores, slashes, and hyphens',
    ),
  ...sizeBaseFields,
});

const editSizeSchema = z.object(sizeBaseFields);

type CreateSizeFormValues = z.infer<typeof createSizeSchema>;
type EditSizeFormValues = z.infer<typeof editSizeSchema>;

export interface SizeFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRecord?: SizeRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateSizePayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateSizePayload) => Promise<void>;
}

export function SizeFormDialog({
  open,
  mode,
  initialRecord,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: SizeFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateSizeFormInner
        key="create-size"
        open={open}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditSizeFormInner
      key={`edit-size-${initialRecord?.id ?? 'none'}`}
      open={open}
      initialRecord={initialRecord ?? null}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

interface CreateInnerProps {
  open: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateSizePayload) => Promise<void>;
}

function CreateSizeFormInner({ open, isSubmitting, onClose, onCreate }: CreateInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateSizeFormValues>({
    resolver: zodResolver(createSizeSchema),
    defaultValues: {
      code: '',
      name: '',
      sizeGroup: 'ALPHA',
      sortOrder: '10',
      description: '',
    },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: CreateSizeFormValues) => {
    if (busy || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setLocalSubmitting(true);
    setApiError(null);
    try {
      const description = values.description.trim();
      await onCreate({
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        sizeGroup: values.sizeGroup.trim().toUpperCase(),
        sortOrder: Number.parseInt(values.sortOrder, 10),
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'code' ||
            field === 'name' ||
            field === 'sizeGroup' ||
            field === 'sortOrder' ||
            field === 'description'
          ) {
            setError(field, { type: 'server', message });
          }
        }
      }
      setApiError(normalized.detail);
    } finally {
      submittingRef.current = false;
      setLocalSubmitting(false);
    }
  };

  return (
    <FormDialog
      open={open}
      title="Create Size"
      subtitle="Define an alphanumeric or numeric garment size with its group and progression order."
      submitLabel="Create Size"
      isSubmitting={busy}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="create-size-code"
        label="Size Code"
        placeholder="e.g., XS, M, 2XL, W32, 32/34"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.code)}
        helperText={
          errors.code?.message ??
          '1–20 chars: letters, digits, dots, underscores, slashes, hyphens (stored uppercase)'
        }
        {...register('code')}
      />

      <TextField
        id="create-size-name"
        label="Size Name"
        placeholder="e.g., Extra Small, Medium, Waist 32"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="create-size-group"
        label="Size Group"
        placeholder="e.g., ALPHA, NUMERIC, KIDS, STANDARD"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.sizeGroup)}
        helperText={
          errors.sizeGroup?.message ?? 'Groups sizes into a coherent progression (stored uppercase)'
        }
        {...register('sizeGroup')}
      />

      <TextField
        id="create-size-sort-order"
        label="Sort Order"
        type="number"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.sortOrder)}
        helperText={
          errors.sortOrder?.message ??
          'Lower numbers appear earlier in size matrices (e.g., XS=10, S=20, M=30, L=40)'
        }
        slotProps={{ htmlInput: { min: 0, step: 1 } }}
        {...register('sortOrder')}
      />

      <TextField
        id="create-size-description"
        label="Description"
        fullWidth
        multiline
        minRows={2}
        disabled={busy}
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...register('description')}
      />
    </FormDialog>
  );
}

interface EditInnerProps {
  open: boolean;
  initialRecord: SizeRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateSizePayload) => Promise<void>;
}

function EditSizeFormInner({
  open,
  initialRecord,
  isSubmitting,
  onClose,
  onUpdate,
}: EditInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EditSizeFormValues>({
    resolver: zodResolver(editSizeSchema),
    defaultValues: {
      name: initialRecord?.name ?? '',
      sizeGroup: initialRecord?.sizeGroup ?? 'STANDARD',
      sortOrder: String(initialRecord?.sortOrder ?? 0),
      description: initialRecord?.description ?? '',
    },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: EditSizeFormValues) => {
    if (busy || submittingRef.current || !initialRecord) {
      return;
    }
    submittingRef.current = true;
    setLocalSubmitting(true);
    setApiError(null);
    try {
      const description = values.description.trim();
      await onUpdate(initialRecord.id, {
        name: values.name.trim(),
        sizeGroup: values.sizeGroup.trim().toUpperCase(),
        sortOrder: Number.parseInt(values.sortOrder, 10),
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'name' ||
            field === 'sizeGroup' ||
            field === 'sortOrder' ||
            field === 'description'
          ) {
            setError(field, { type: 'server', message });
          }
        }
      }
      setApiError(normalized.detail);
    } finally {
      submittingRef.current = false;
      setLocalSubmitting(false);
    }
  };

  return (
    <FormDialog
      open={open}
      title={initialRecord ? `Edit Size — ${initialRecord.code}` : 'Edit Size'}
      subtitle="Update size display name, group classification, or progression sort order."
      submitLabel="Save Changes"
      isSubmitting={busy}
      disableSubmit={!initialRecord}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="edit-size-code"
        label="Size Code"
        value={initialRecord?.code ?? ''}
        fullWidth
        disabled
        helperText="Size code is immutable after creation."
      />

      <TextField
        id="edit-size-name"
        label="Size Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="edit-size-group"
        label="Size Group"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.sizeGroup)}
        helperText={errors.sizeGroup?.message}
        {...register('sizeGroup')}
      />

      <TextField
        id="edit-size-sort-order"
        label="Sort Order"
        type="number"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.sortOrder)}
        helperText={errors.sortOrder?.message ?? 'Lower numbers appear earlier in size matrices'}
        slotProps={{ htmlInput: { min: 0, step: 1 } }}
        {...register('sortOrder')}
      />

      <TextField
        id="edit-size-description"
        label="Description"
        fullWidth
        multiline
        minRows={2}
        disabled={busy}
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...register('description')}
      />
    </FormDialog>
  );
}
