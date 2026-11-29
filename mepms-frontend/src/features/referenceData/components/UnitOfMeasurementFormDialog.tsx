import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FormControl, FormHelperText, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import {
  UOM_CATEGORIES,
  type CreateUnitOfMeasurementPayload,
  type UnitOfMeasurementRecord,
  type UomCategory,
  type UpdateUnitOfMeasurementPayload,
} from '../types';

const uomBaseFields = {
  name: z
    .string()
    .trim()
    .min(1, 'UoM name is required')
    .max(100, 'UoM name must not exceed 100 characters'),
  symbol: z
    .string()
    .trim()
    .min(1, 'UoM symbol is required')
    .max(15, 'UoM symbol must not exceed 15 characters'),
  category: z.enum(UOM_CATEGORIES, { message: 'UoM category is required' }),
  decimalPrecision: z
    .string()
    .trim()
    .min(1, 'Decimal precision is required')
    .refine((val) => /^[0-4]$/.test(val), 'Decimal precision must be an integer between 0 and 4'),
  description: z
    .string()
    .trim()
    .max(255, 'Description must not exceed 255 characters'),
};

const createUomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'UoM code is required')
    .max(20, 'UoM code must be between 1 and 20 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'UoM code may only contain letters, digits, underscores, and hyphens',
    ),
  ...uomBaseFields,
});

const editUomSchema = z.object(uomBaseFields);

type CreateUomFormValues = z.infer<typeof createUomSchema>;
type EditUomFormValues = z.infer<typeof editUomSchema>;

export interface UnitOfMeasurementFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRecord?: UnitOfMeasurementRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUnitOfMeasurementPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateUnitOfMeasurementPayload) => Promise<void>;
}

export function UnitOfMeasurementFormDialog({
  open,
  mode,
  initialRecord,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: UnitOfMeasurementFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateUomFormInner
        key="create-uom"
        open={open}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditUomFormInner
      key={`edit-uom-${initialRecord?.id ?? 'none'}`}
      open={open}
      initialRecord={initialRecord ?? null}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

interface CreateUomFormInnerProps {
  open: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUnitOfMeasurementPayload) => Promise<void>;
}

function CreateUomFormInner({ open, isSubmitting, onClose, onCreate }: CreateUomFormInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting: isFormSubmitting },
  } = useForm<CreateUomFormValues>({
    resolver: zodResolver(createUomSchema),
    defaultValues: {
      code: '',
      name: '',
      symbol: '',
      category: 'LENGTH',
      decimalPrecision: '2',
      description: '',
    },
  });

  const busy = isSubmitting || isFormSubmitting || localSubmitting;

  const submitForm = async (values: CreateUomFormValues) => {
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
        symbol: values.symbol.trim(),
        category: values.category as UomCategory,
        decimalPrecision: Number.parseInt(values.decimalPrecision, 10),
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'code' ||
            field === 'name' ||
            field === 'symbol' ||
            field === 'category' ||
            field === 'decimalPrecision' ||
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
      title="Create Unit of Measurement"
      subtitle="Define a standardized unit for fabrics, trims, BOM consumption, and inventory stock."
      submitLabel="Create Unit"
      isSubmitting={busy}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="create-uom-code"
        label="Unit Code"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.code)}
        helperText={
          errors.code?.message ?? '1–20 chars: letters, digits, underscores, hyphens (stored uppercase)'
        }
        {...register('code')}
      />

      <TextField
        id="create-uom-name"
        label="Unit Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="create-uom-symbol"
        label="Symbol"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.symbol)}
        helperText={errors.symbol?.message ?? 'Short display symbol (e.g., m, yd, kg, pcs)'}
        {...register('symbol')}
      />

      <Controller
        name="category"
        control={control}
        render={({ field }) => (
          <FormControl fullWidth required error={Boolean(errors.category)} disabled={busy}>
            <InputLabel id="create-uom-category-label">Category</InputLabel>
            <Select
              labelId="create-uom-category-label"
              id="create-uom-category"
              label="Category"
              value={field.value}
              onChange={field.onChange}
            >
              {UOM_CATEGORIES.map((category) => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </Select>
            {errors.category && <FormHelperText>{errors.category.message}</FormHelperText>}
          </FormControl>
        )}
      />

      <TextField
        id="create-uom-precision"
        label="Decimal Precision"
        type="number"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.decimalPrecision)}
        helperText={errors.decimalPrecision?.message ?? 'Allowed decimal places: 0 to 4'}
        slotProps={{ htmlInput: { min: 0, max: 4, step: 1 } }}
        {...register('decimalPrecision')}
      />

      <TextField
        id="create-uom-description"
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

interface EditUomFormInnerProps {
  open: boolean;
  initialRecord: UnitOfMeasurementRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateUnitOfMeasurementPayload) => Promise<void>;
}

function EditUomFormInner({
  open,
  initialRecord,
  isSubmitting,
  onClose,
  onUpdate,
}: EditUomFormInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting: isFormSubmitting },
  } = useForm<EditUomFormValues>({
    resolver: zodResolver(editUomSchema),
    defaultValues: {
      name: initialRecord?.name ?? '',
      symbol: initialRecord?.symbol ?? '',
      category: initialRecord?.category ?? 'LENGTH',
      decimalPrecision: String(initialRecord?.decimalPrecision ?? 2),
      description: initialRecord?.description ?? '',
    },
  });

  const busy = isSubmitting || isFormSubmitting || localSubmitting;

  const submitForm = async (values: EditUomFormValues) => {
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
        symbol: values.symbol.trim(),
        category: values.category as UomCategory,
        decimalPrecision: Number.parseInt(values.decimalPrecision, 10),
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'name' ||
            field === 'symbol' ||
            field === 'category' ||
            field === 'decimalPrecision' ||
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
      title={
        initialRecord
          ? `Edit Unit of Measurement — ${initialRecord.code}`
          : 'Edit Unit of Measurement'
      }
      subtitle="Update unit display properties, category, or decimal precision."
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
        id="edit-uom-code"
        label="Unit Code"
        value={initialRecord?.code ?? ''}
        fullWidth
        disabled
        helperText="Unit code is immutable after creation."
      />

      <TextField
        id="edit-uom-name"
        label="Unit Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="edit-uom-symbol"
        label="Symbol"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.symbol)}
        helperText={errors.symbol?.message}
        {...register('symbol')}
      />

      <Controller
        name="category"
        control={control}
        render={({ field }) => (
          <FormControl fullWidth required error={Boolean(errors.category)} disabled={busy}>
            <InputLabel id="edit-uom-category-label">Category</InputLabel>
            <Select
              labelId="edit-uom-category-label"
              id="edit-uom-category"
              label="Category"
              value={field.value}
              onChange={field.onChange}
            >
              {UOM_CATEGORIES.map((category) => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </Select>
            {errors.category && <FormHelperText>{errors.category.message}</FormHelperText>}
          </FormControl>
        )}
      />

      <TextField
        id="edit-uom-precision"
        label="Decimal Precision"
        type="number"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.decimalPrecision)}
        helperText={errors.decimalPrecision?.message ?? 'Allowed decimal places: 0 to 4'}
        slotProps={{ htmlInput: { min: 0, max: 4, step: 1 } }}
        {...register('decimalPrecision')}
      />

      <TextField
        id="edit-uom-description"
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
