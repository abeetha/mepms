import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import type { ColorRecord, CreateColorPayload, UpdateColorPayload } from '../types';
import { ColorSwatch } from './ColorSwatch';

const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

const colorBaseFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Color name is required')
    .max(100, 'Color name must not exceed 100 characters'),
  hexCode: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || HEX_REGEX.test(val),
      'Hex code must follow #RRGGBB format (e.g., #1E3A5F)',
    ),
  pantoneCode: z
    .string()
    .trim()
    .max(40, 'Pantone code must not exceed 40 characters'),
  description: z.string().trim().max(255, 'Description must not exceed 255 characters'),
};

const createColorSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Color code is required')
    .max(30, 'Color code must be between 1 and 30 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Color code may only contain letters, digits, underscores, and hyphens',
    ),
  ...colorBaseFields,
});

const editColorSchema = z.object(colorBaseFields);

type CreateColorFormValues = z.infer<typeof createColorSchema>;
type EditColorFormValues = z.infer<typeof editColorSchema>;

export interface ColorFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRecord?: ColorRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateColorPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateColorPayload) => Promise<void>;
}

export function ColorFormDialog({
  open,
  mode,
  initialRecord,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: ColorFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateColorFormInner
        key="create-color"
        open={open}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditColorFormInner
      key={`edit-color-${initialRecord?.id ?? 'none'}`}
      open={open}
      initialRecord={initialRecord ?? null}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

interface HexInputWithSwatchProps {
  id: string;
  value: string;
  errorMessage?: string;
  disabled: boolean;
  registerProps: ReturnType<ReturnType<typeof useForm<CreateColorFormValues>>['register']>;
  onPickHex: (hex: string) => void;
}

function HexInputWithSwatch({
  id,
  value,
  errorMessage,
  disabled,
  registerProps,
  onPickHex,
}: HexInputWithSwatchProps) {
  const trimmed = value.trim();
  const validHex = HEX_REGEX.test(trimmed) ? trimmed.toUpperCase() : '#1E3A5F';

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      <TextField
        id={id}
        label="Hex Color Code"
        placeholder="#1E3A5F"
        fullWidth
        disabled={disabled}
        error={Boolean(errorMessage)}
        helperText={errorMessage ?? 'Optional #RRGGBB hex value for visual swatch preview'}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <ColorSwatch hexCode={trimmed} size={18} />
              </InputAdornment>
            ),
          },
        }}
        {...registerProps}
      />
      <Box sx={{ pt: 0.75, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <input
          type="color"
          aria-label="Pick hex color"
          value={validHex}
          disabled={disabled}
          onChange={(event) => onPickHex(event.target.value.toUpperCase())}
          style={{
            width: 40,
            height: 40,
            padding: 2,
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            background: 'transparent',
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        />
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>
          Picker
        </Typography>
      </Box>
    </Stack>
  );
}

interface CreateInnerProps {
  open: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateColorPayload) => Promise<void>;
}

function CreateColorFormInner({ open, isSubmitting, onClose, onCreate }: CreateInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateColorFormValues>({
    resolver: zodResolver(createColorSchema),
    defaultValues: { code: '', name: '', hexCode: '', pantoneCode: '', description: '' },
  });

  const watchedHex = useWatch({ control, name: 'hexCode' }) ?? '';
  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: CreateColorFormValues) => {
    if (busy || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setLocalSubmitting(true);
    setApiError(null);
    try {
      const hex = values.hexCode.trim();
      const pantone = values.pantoneCode.trim();
      const description = values.description.trim();
      await onCreate({
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        hexCode: hex.length > 0 ? hex.toUpperCase() : null,
        pantoneCode: pantone.length > 0 ? pantone : null,
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'code' ||
            field === 'name' ||
            field === 'hexCode' ||
            field === 'pantoneCode' ||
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
      title="Create Color"
      subtitle="Register a standardized garment or material colorway with optional HEX and Pantone references."
      submitLabel="Create Color"
      isSubmitting={busy}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="create-color-code"
        label="Color Code"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.code)}
        helperText={
          errors.code?.message ?? '1–30 chars: letters, digits, underscores, hyphens (stored uppercase)'
        }
        {...register('code')}
      />

      <TextField
        id="create-color-name"
        label="Color Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <HexInputWithSwatch
        id="create-color-hex"
        value={watchedHex}
        errorMessage={errors.hexCode?.message}
        disabled={busy}
        registerProps={register('hexCode')}
        onPickHex={(hex) => setValue('hexCode', hex, { shouldValidate: true, shouldDirty: true })}
      />

      <TextField
        id="create-color-pantone"
        label="Pantone Code"
        placeholder="e.g., 19-4024 TCX"
        fullWidth
        disabled={busy}
        error={Boolean(errors.pantoneCode)}
        helperText={errors.pantoneCode?.message}
        {...register('pantoneCode')}
      />

      <TextField
        id="create-color-description"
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
  initialRecord: ColorRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateColorPayload) => Promise<void>;
}

function EditColorFormInner({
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
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EditColorFormValues>({
    resolver: zodResolver(editColorSchema),
    defaultValues: {
      name: initialRecord?.name ?? '',
      hexCode: initialRecord?.hexCode ?? '',
      pantoneCode: initialRecord?.pantoneCode ?? '',
      description: initialRecord?.description ?? '',
    },
  });

  const watchedHex = useWatch({ control, name: 'hexCode' }) ?? '';
  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: EditColorFormValues) => {
    if (busy || submittingRef.current || !initialRecord) {
      return;
    }
    submittingRef.current = true;
    setLocalSubmitting(true);
    setApiError(null);
    try {
      const hex = values.hexCode.trim();
      const pantone = values.pantoneCode.trim();
      const description = values.description.trim();
      await onUpdate(initialRecord.id, {
        name: values.name.trim(),
        hexCode: hex.length > 0 ? hex.toUpperCase() : null,
        pantoneCode: pantone.length > 0 ? pantone : null,
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'name' ||
            field === 'hexCode' ||
            field === 'pantoneCode' ||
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
      title={initialRecord ? `Edit Color — ${initialRecord.code}` : 'Edit Color'}
      subtitle="Update color name, HEX swatch value, Pantone reference, or description."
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
        id="edit-color-code"
        label="Color Code"
        value={initialRecord?.code ?? ''}
        fullWidth
        disabled
        helperText="Color code is immutable after creation."
      />

      <TextField
        id="edit-color-name"
        label="Color Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <HexInputWithSwatch
        id="edit-color-hex"
        value={watchedHex}
        errorMessage={errors.hexCode?.message}
        disabled={busy}
        registerProps={register('hexCode')}
        onPickHex={(hex) => setValue('hexCode', hex, { shouldValidate: true, shouldDirty: true })}
      />

      <TextField
        id="edit-color-pantone"
        label="Pantone Code"
        placeholder="e.g., 19-4024 TCX"
        fullWidth
        disabled={busy}
        error={Boolean(errors.pantoneCode)}
        helperText={errors.pantoneCode?.message}
        {...register('pantoneCode')}
      />

      <TextField
        id="edit-color-description"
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
