import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { TextField } from '@mui/material';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import {
  CRITICAL_SUPER_ADMIN_PERMISSIONS,
  isSuperAdminRoleCode,
  type CreateRolePayload,
  type PermissionRecord,
  type RoleRecord,
  type UpdateRolePayload,
} from '../types';
import { PermissionMatrixSelector } from './PermissionMatrixSelector';

const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Role code must be at least 2 characters')
    .max(60, 'Role code must not exceed 60 characters')
    .regex(
      /^[A-Za-z][A-Za-z0-9_]*$/,
      'Role code must start with a letter and contain only letters, digits, and underscores',
    ),
  name: z
    .string()
    .trim()
    .min(1, 'Role name is required')
    .max(100, 'Role name must not exceed 100 characters'),
  description: z.string().max(255, 'Description must not exceed 255 characters'),
  permissionCodes: z.array(z.string()),
});

const editRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Role name is required')
    .max(100, 'Role name must not exceed 100 characters'),
  description: z.string().max(255, 'Description must not exceed 255 characters'),
  permissionCodes: z.array(z.string()),
});

type CreateRoleFormValues = z.infer<typeof createRoleSchema>;
type EditRoleFormValues = z.infer<typeof editRoleSchema>;

export interface RoleFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRole?: RoleRecord | null;
  permissionsCatalog: readonly PermissionRecord[];
  permissionsLoading?: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateRolePayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateRolePayload) => Promise<void>;
}

export function RoleFormDialog({
  open,
  mode,
  initialRole,
  permissionsCatalog,
  permissionsLoading = false,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: RoleFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateRoleFormInner
        key="create-role"
        open={open}
        permissionsCatalog={permissionsCatalog}
        permissionsLoading={permissionsLoading}
        isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditRoleFormInner
      key={`edit-role-${initialRole?.id ?? 'none'}`}
      open={open}
      initialRole={initialRole ?? null}
      permissionsCatalog={permissionsCatalog}
      permissionsLoading={permissionsLoading}
      isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

interface CreateRoleFormInnerProps {
  open: boolean;
  permissionsCatalog: readonly PermissionRecord[];
  permissionsLoading: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateRolePayload) => Promise<void>;
}

function CreateRoleFormInner({
  open,
  permissionsCatalog,
  permissionsLoading,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onCreate,
}: CreateRoleFormInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateRoleFormValues>({
    resolver: zodResolver(createRoleSchema),
    defaultValues: {
      code: '',
      name: '',
      description: '',
      permissionCodes: [],
    },
  });

  const submitForm = async (values: CreateRoleFormValues) => {
    if (isSubmitting) {
      return;
    }
    setApiError(null);
    try {
      await onCreate({
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        description: values.description.trim() || undefined,
        permissionCodes: values.permissionCodes,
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
    }
  };

  return (
    <FormDialog
      open={open}
      title="Create Role"
      subtitle="Define a new RBAC role and assign permissions from the existing catalog."
      submitLabel="Create Role"
      maxWidth="md"
      isSubmitting={isSubmitting}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={handleSubmit(submitForm)}
    >
      <TextField
        id="create-role-code"
        label="Role Code"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.code)}
        helperText={
          errors.code?.message ?? 'Uppercase identifier (e.g., FLOOR_AUDITOR). Normalized server-side.'
        }
        {...register('code')}
      />

      <TextField
        id="create-role-name"
        label="Role Name"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="create-role-description"
        label="Description"
        fullWidth
        multiline
        minRows={2}
        disabled={isSubmitting}
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...register('description')}
      />

      <Controller
        name="permissionCodes"
        control={control}
        render={({ field }) => (
          <PermissionMatrixSelector
            permissions={permissionsCatalog}
            selectedCodes={field.value}
            onChange={field.onChange}
            isLoading={permissionsLoading}
            disabled={isSubmitting}
            isSuperAdminRole={false}
            isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
          />
        )}
      />
    </FormDialog>
  );
}

interface EditRoleFormInnerProps {
  open: boolean;
  initialRole: RoleRecord | null;
  permissionsCatalog: readonly PermissionRecord[];
  permissionsLoading: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateRolePayload) => Promise<void>;
}

function EditRoleFormInner({
  open,
  initialRole,
  permissionsCatalog,
  permissionsLoading,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onUpdate,
}: EditRoleFormInnerProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const isSuperAdminTarget = initialRole ? isSuperAdminRoleCode(initialRole.code) : false;

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EditRoleFormValues>({
    resolver: zodResolver(editRoleSchema),
    defaultValues: {
      name: initialRole?.name ?? '',
      description: initialRole?.description ?? '',
      permissionCodes: initialRole ? [...initialRole.permissions] : [],
    },
  });

  const submitForm = async (values: EditRoleFormValues) => {
    if (isSubmitting || !initialRole) {
      return;
    }
    setApiError(null);
    const effectivePermissions = isSuperAdminTarget
      ? Array.from(new Set([...values.permissionCodes, ...CRITICAL_SUPER_ADMIN_PERMISSIONS])).sort()
      : values.permissionCodes;

    try {
      await onUpdate(initialRole.id, {
        name: values.name.trim(),
        description: values.description.trim() || undefined,
        permissionCodes: effectivePermissions,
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
    }
  };

  return (
    <FormDialog
      open={open}
      title={initialRole ? `Edit Role — ${initialRole.code}` : 'Edit Role'}
      subtitle="Update role metadata and permission assignments."
      submitLabel="Save Changes"
      maxWidth="md"
      isSubmitting={isSubmitting}
      disableSubmit={!initialRole}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={handleSubmit(submitForm)}
    >
      <TextField
        id="edit-role-code"
        label="Role Code"
        value={initialRole?.code ?? ''}
        fullWidth
        disabled
        helperText="Role code is immutable after creation."
      />

      <TextField
        id="edit-role-name"
        label="Role Name"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        {...register('name')}
      />

      <TextField
        id="edit-role-description"
        label="Description"
        fullWidth
        multiline
        minRows={2}
        disabled={isSubmitting}
        error={Boolean(errors.description)}
        helperText={errors.description?.message}
        {...register('description')}
      />

      <Controller
        name="permissionCodes"
        control={control}
        render={({ field }) => (
          <PermissionMatrixSelector
            permissions={permissionsCatalog}
            selectedCodes={field.value}
            onChange={field.onChange}
            isLoading={permissionsLoading}
            disabled={isSubmitting}
            isSuperAdminRole={isSuperAdminTarget}
            isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
          />
        )}
      />
    </FormDialog>
  );
}
