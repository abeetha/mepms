import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { TextField } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import type {
  CreateProductCategoryPayload,
  ProductCategoryRecord,
  UpdateProductCategoryPayload,
} from '../types';

const createProductCategorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Product category code must be between 2 and 40 characters')
    .max(40, 'Product category code must be between 2 and 40 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Product category code may only contain letters, digits, underscores, and hyphens',
    ),
  name: z
    .string()
    .trim()
    .min(1, 'Product category name is required')
    .max(100, 'Product category name must not exceed 100 characters'),
  description: z.string().trim().max(255, 'Description must not exceed 255 characters'),
});

const editProductCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Product category name is required')
    .max(100, 'Product category name must not exceed 100 characters'),
  description: z.string().trim().max(255, 'Description must not exceed 255 characters'),
});

type CreateProductCategoryValues = z.infer<typeof createProductCategorySchema>;
type EditProductCategoryValues = z.infer<typeof editProductCategorySchema>;

export interface ProductCategoryFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRecord?: ProductCategoryRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateProductCategoryPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateProductCategoryPayload) => Promise<void>;
}

export function ProductCategoryFormDialog({
  open,
  mode,
  initialRecord,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: ProductCategoryFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateProductCategoryFormInner
        key="create-product-category"
        open={open}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditProductCategoryFormInner
      key={`edit-product-category-${initialRecord?.id ?? 'none'}`}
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
  onCreate: (payload: CreateProductCategoryPayload) => Promise<void>;
}

function CreateProductCategoryFormInner({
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
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateProductCategoryValues>({
    resolver: zodResolver(createProductCategorySchema),
    defaultValues: { code: '', name: '', description: '' },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: CreateProductCategoryValues) => {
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
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (field === 'code' || field === 'name' || field === 'description') {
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
      title="Create Product Category"
      subtitle="Add a standardized garment category for style classification and reporting."
      submitLabel="Create Category"
      isSubmitting={busy}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={(event) => {
        void handleSubmit(submitForm)(event);
      }}
    >
      <TextField
        id="create-product-category-code"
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
        id="create-product-category-name"
        label="Category Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="create-product-category-description"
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
  initialRecord: ProductCategoryRecord | null;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateProductCategoryPayload) => Promise<void>;
}

function EditProductCategoryFormInner({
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
  } = useForm<EditProductCategoryValues>({
    resolver: zodResolver(editProductCategorySchema),
    defaultValues: {
      name: initialRecord?.name ?? '',
      description: initialRecord?.description ?? '',
    },
  });

  const busy = isSubmitting || localSubmitting;

  const submitForm = async (values: EditProductCategoryValues) => {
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
        description: description.length > 0 ? description : null,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (field === 'name' || field === 'description') {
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
          ? `Edit Product Category — ${initialRecord.code}`
          : 'Edit Product Category'
      }
      subtitle="Update the garment category name or description."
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
        id="edit-product-category-code"
        label="Category Code"
        value={initialRecord?.code ?? ''}
        fullWidth
        disabled
        helperText="Category code is immutable after creation."
      />

      <TextField
        id="edit-product-category-name"
        label="Category Name"
        required
        fullWidth
        disabled={busy}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="edit-product-category-description"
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
