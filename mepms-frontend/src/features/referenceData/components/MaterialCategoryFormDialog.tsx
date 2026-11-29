import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FormControl, FormHelperText, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import {
  MATERIAL_TYPES,
  type CreateMaterialCategoryPayload,
  type MaterialCategoryRecord,
  type MaterialType,
  type UpdateMaterialCategoryPayload,
} from '../types';

const materialCategoryBaseFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Material category name is required')
    .max(100, 'Material category name must not exceed 100 characters'),
  materialType: z.enum(MATERIAL_TYPES, { message: 'Material type is required' }),
  description: z.string().trim().max(255, 'Description must not exceed 255 characters'),
};

const createMaterialCategorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Material category code must be between 2 and 40 characters')
    .max(40, 'Material category code must be between 2 and 40 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Material category code may only contain letters, digits, underscores, and hyphens',
    ),
  ...materialCategoryBaseFields,
});

const editMaterialCategorySchema = z.object(materialCategoryBaseFields);

type CreateMaterialCategoryValues = z.infer<typeof createMaterialCategorySchema>;
type EditMaterialCategoryValues = z.infer<typeof editMaterialCategorySchema>;

export interface MaterialCategoryFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRecord?: MaterialCategoryRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateMaterialCategoryPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateMaterialCategoryPayload) => Promise<void>;
}

export function MaterialCategoryFormDialog({
  open,
  mode,
  initialRecord,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: MaterialCategoryFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateMaterialCategoryFormInner
        key="create-material-category"
        open={open}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditMaterialCategoryFormInner
      key={`edit-material-category-${initialRecord?.id ?? 'none'}`}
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
  onCreate: (payload: CreateMaterialCategoryPayload) => Promise<void>;
}

function CreateMaterialCategoryFormInner({
  open,
  isSubmitting,
  onClose,
  onCreate,
}: CreateInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateMaterialCategoryValues>({
    resolver: zodResolver(createMaterialCategorySchema),
    defaultValues: { code: '', name: '', materialType: 'FABRIC', description: '' },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: CreateMaterialCategoryValues) => {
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
        materialType: values.materialType as MaterialType,
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'code' ||
            field === 'name' ||
            field === 'materialType' ||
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
      title="Create Material Category"
      subtitle="Classify fabrics, trims, packaging, and other manufacturing materials."
      submitLabel="Create Category"
      isSubmitting={busy}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="create-material-category-code"
        label="Category Code"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.code)}
        helperText={
          errors.code?.message ?? '2–40 chars: letters, digits, underscores, hyphens (stored uppercase)'
        }
        {...register('code')}
      />

      <TextField
        id="create-material-category-name"
        label="Category Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <Controller
        name="materialType"
        control={control}
        render={({ field }) => (
          <FormControl fullWidth required error={Boolean(errors.materialType)} disabled={busy}>
            <InputLabel id="create-material-category-type-label">Material Type</InputLabel>
            <Select
              labelId="create-material-category-type-label"
              id="create-material-category-type"
              label="Material Type"
              value={field.value}
              onChange={field.onChange}
            >
              {MATERIAL_TYPES.map((type) => (
                <MenuItem key={type} value={type}>
                  {type}
                </MenuItem>
              ))}
            </Select>
            {errors.materialType && <FormHelperText>{errors.materialType.message}</FormHelperText>}
          </FormControl>
        )}
      />

      <TextField
        id="create-material-category-description"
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
  initialRecord: MaterialCategoryRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateMaterialCategoryPayload) => Promise<void>;
}

function EditMaterialCategoryFormInner({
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
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EditMaterialCategoryValues>({
    resolver: zodResolver(editMaterialCategorySchema),
    defaultValues: {
      name: initialRecord?.name ?? '',
      materialType: initialRecord?.materialType ?? 'FABRIC',
      description: initialRecord?.description ?? '',
    },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: EditMaterialCategoryValues) => {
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
        materialType: values.materialType as MaterialType,
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (field === 'name' || field === 'materialType' || field === 'description') {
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
          ? `Edit Material Category — ${initialRecord.code}`
          : 'Edit Material Category'
      }
      subtitle="Update material category name, material type, or description."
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
        id="edit-material-category-code"
        label="Category Code"
        value={initialRecord?.code ?? ''}
        fullWidth
        disabled
        helperText="Category code is immutable after creation."
      />

      <TextField
        id="edit-material-category-name"
        label="Category Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <Controller
        name="materialType"
        control={control}
        render={({ field }) => (
          <FormControl fullWidth required error={Boolean(errors.materialType)} disabled={busy}>
            <InputLabel id="edit-material-category-type-label">Material Type</InputLabel>
            <Select
              labelId="edit-material-category-type-label"
              id="edit-material-category-type"
              label="Material Type"
              value={field.value}
              onChange={field.onChange}
            >
              {MATERIAL_TYPES.map((type) => (
                <MenuItem key={type} value={type}>
                  {type}
                </MenuItem>
              ))}
            </Select>
            {errors.materialType && <FormHelperText>{errors.materialType.message}</FormHelperText>}
          </FormControl>
        )}
      />

      <TextField
        id="edit-material-category-description"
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
