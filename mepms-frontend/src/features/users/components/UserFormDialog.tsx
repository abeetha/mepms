import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Alert,
  Box,
  Checkbox,
  Chip,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { FormDialog } from '../../../shared/components/ui/FormDialog';
import { LoadingSkeleton } from '../../../shared/components/ui/LoadingSkeleton';
import { isElevatedRole, type RoleRecord } from '../../roles/types';
import type { CreateUserPayload, UpdateUserPayload, UserRecord } from '../types';

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(60, 'Username must not exceed 60 characters')
    .regex(
      /^[A-Za-z0-9._-]+$/,
      'Username may only contain letters, digits, dots, underscores, and hyphens',
    ),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .max(150, 'Email must not exceed 150 characters')
    .email('Enter a valid email address'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Full name is required')
    .max(150, 'Full name must not exceed 150 characters'),
  password: z
    .string()
    .min(8, 'Password must be between 8 and 100 characters')
    .max(100, 'Password must be between 8 and 100 characters')
    .refine((val) => val.trim().length > 0, 'Password must not be blank'),
  roleCodes: z.array(z.string()).min(1, 'Select at least one role'),
});

const editUserSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email is required')
      .max(150, 'Email must not exceed 150 characters')
      .email('Enter a valid email address'),
    fullName: z
      .string()
      .trim()
      .min(1, 'Full name is required')
      .max(150, 'Full name must not exceed 150 characters'),
    changePassword: z.boolean(),
    newPassword: z.string(),
    roleCodes: z.array(z.string()).min(1, 'Select at least one role'),
  })
  .superRefine((data, ctx) => {
    if (data.changePassword) {
      if (data.newPassword.trim().length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['newPassword'],
          message: 'New password must not be blank',
        });
      } else if (data.newPassword.length < 8 || data.newPassword.length > 100) {
        ctx.addIssue({
          code: 'custom',
          path: ['newPassword'],
          message: 'New password must be between 8 and 100 characters',
        });
      }
    }
  });

type CreateUserFormValues = z.infer<typeof createUserSchema>;
type EditUserFormValues = z.infer<typeof editUserSchema>;

export interface UserFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialUser?: UserRecord | null;
  availableRoles: readonly RoleRecord[];
  rolesLoading?: boolean;
  rolesUnavailable?: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUserPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateUserPayload) => Promise<void>;
}

export function UserFormDialog({
  open,
  mode,
  initialUser,
  availableRoles,
  rolesLoading = false,
  rolesUnavailable = false,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: UserFormDialogProps) {
  if (!open) {
    return null;
  }

  if (mode === 'create') {
    return (
      <CreateUserFormInner
        key="create-user"
        open={open}
        availableRoles={availableRoles}
        rolesLoading={rolesLoading}
        rolesUnavailable={rolesUnavailable}
        isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onCreate={onCreate}
      />
    );
  }

  return (
    <EditUserFormInner
      key={`edit-user-${initialUser?.id ?? 'none'}`}
      open={open}
      initialUser={initialUser ?? null}
      availableRoles={availableRoles}
      rolesLoading={rolesLoading}
      rolesUnavailable={rolesUnavailable}
      isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onUpdate={onUpdate}
    />
  );
}

interface RoleSelectorSectionProps {
  availableRoles: readonly RoleRecord[];
  selectedRoles: readonly string[];
  onChange: (nextRoles: string[]) => void;
  rolesLoading: boolean;
  rolesUnavailable: boolean;
  isCurrentUserSuperAdmin: boolean;
  disabled: boolean;
  errorMessage?: string;
}

function RoleSelectorSection({
  availableRoles,
  selectedRoles,
  onChange,
  rolesLoading,
  rolesUnavailable,
  isCurrentUserSuperAdmin,
  disabled,
  errorMessage,
}: RoleSelectorSectionProps) {
  const toggleRole = (code: string) => {
    if (selectedRoles.includes(code)) {
      onChange(selectedRoles.filter((existing) => existing !== code));
    } else {
      onChange([...selectedRoles, code]);
    }
  };

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.75, fontWeight: 600 }}>
        Assigned Roles *
      </Typography>
      {rolesUnavailable ? (
        <Alert severity="warning">
          Role catalog cannot be loaded because your account lacks ROLE_READ permission.
        </Alert>
      ) : rolesLoading ? (
        <LoadingSkeleton variant="detail" />
      ) : (
        <Box
          sx={{
            border: '1px solid',
            borderColor: errorMessage ? 'error.main' : 'divider',
            borderRadius: 1.5,
            px: 1.5,
            py: 1,
            maxHeight: 220,
            overflowY: 'auto',
          }}
        >
          <FormGroup>
            {availableRoles.map((role) => {
              const elevated = isElevatedRole(role);
              const lockedForCaller = elevated && !isCurrentUserSuperAdmin;
              const checked = selectedRoles.includes(role.code);

              return (
                <FormControlLabel
                  key={role.code}
                  control={
                    <Checkbox
                      size="small"
                      checked={checked}
                      disabled={disabled || lockedForCaller}
                      onChange={() => toggleRole(role.code)}
                    />
                  }
                  label={
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {role.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        ({role.code})
                      </Typography>
                      {elevated && (
                        <Chip
                          label={lockedForCaller ? 'SUPER_ADMIN only' : 'Elevated'}
                          size="small"
                          color="warning"
                          variant="outlined"
                        />
                      )}
                    </Stack>
                  }
                />
              );
            })}
          </FormGroup>
        </Box>
      )}
      {errorMessage && <FormHelperText error>{errorMessage}</FormHelperText>}
    </Box>
  );
}

interface CreateUserFormInnerProps {
  open: boolean;
  availableRoles: readonly RoleRecord[];
  rolesLoading: boolean;
  rolesUnavailable: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUserPayload) => Promise<void>;
}

function CreateUserFormInner({
  open,
  availableRoles,
  rolesLoading,
  rolesUnavailable,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onCreate,
}: CreateUserFormInnerProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      username: '',
      email: '',
      fullName: '',
      password: '',
      roleCodes: [],
    },
  });

  const submitForm = async (values: CreateUserFormValues) => {
    if (isSubmitting) {
      return;
    }
    setApiError(null);
    try {
      await onCreate({
        username: values.username.trim(),
        email: values.email.trim(),
        fullName: values.fullName.trim(),
        password: values.password,
        roleCodes: values.roleCodes,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'username' ||
            field === 'email' ||
            field === 'fullName' ||
            field === 'password' ||
            field === 'roleCodes'
          ) {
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
      title="Create User"
      subtitle="Provision a new MEPMS account with BCrypt-hashed credentials and assigned roles."
      submitLabel="Create User"
      isSubmitting={isSubmitting}
      disableSubmit={rolesUnavailable}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={handleSubmit(submitForm)}
    >
      <TextField
        id="create-user-username"
        label="Username"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.username)}
        helperText={errors.username?.message ?? '3–60 chars: letters, digits, dots, underscores, hyphens'}
        {...register('username')}
      />

      <TextField
        id="create-user-email"
        label="Email Address"
        type="email"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.email)}
        helperText={errors.email?.message}
        {...register('email')}
      />

      <TextField
        id="create-user-full-name"
        label="Full Name"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.fullName)}
        helperText={errors.fullName?.message}
        {...register('fullName')}
      />

      <TextField
        id="create-user-password"
        label="Initial Password"
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.password)}
        helperText={errors.password?.message ?? 'Minimum 8 characters; hashed server-side with BCrypt'}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  edge="end"
                  size="small"
                  disabled={isSubmitting}
                >
                  {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
        {...register('password')}
      />

      <Controller
        name="roleCodes"
        control={control}
        render={({ field }) => (
          <RoleSelectorSection
            availableRoles={availableRoles}
            selectedRoles={field.value}
            onChange={field.onChange}
            rolesLoading={rolesLoading}
            rolesUnavailable={rolesUnavailable}
            isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
            disabled={isSubmitting}
            errorMessage={errors.roleCodes?.message}
          />
        )}
      />
    </FormDialog>
  );
}

interface EditUserFormInnerProps {
  open: boolean;
  initialUser: UserRecord | null;
  availableRoles: readonly RoleRecord[];
  rolesLoading: boolean;
  rolesUnavailable: boolean;
  isCurrentUserSuperAdmin: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdate: (id: number, payload: UpdateUserPayload) => Promise<void>;
}

function EditUserFormInner({
  open,
  initialUser,
  availableRoles,
  rolesLoading,
  rolesUnavailable,
  isCurrentUserSuperAdmin,
  isSubmitting,
  onClose,
  onUpdate,
}: EditUserFormInnerProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      email: initialUser?.email ?? '',
      fullName: initialUser?.fullName ?? '',
      changePassword: false,
      newPassword: '',
      roleCodes: initialUser ? [...initialUser.roles] : [],
    },
  });

  const changePassword = useWatch({ control, name: 'changePassword' });

  const submitForm = async (values: EditUserFormValues) => {
    if (isSubmitting || !initialUser) {
      return;
    }
    setApiError(null);
    try {
      await onUpdate(initialUser.id, {
        email: values.email.trim(),
        fullName: values.fullName.trim(),
        newPassword: values.changePassword ? values.newPassword : undefined,
        roleCodes: values.roleCodes,
      });
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.errors) {
        for (const [field, message] of Object.entries(normalized.errors)) {
          if (
            field === 'email' ||
            field === 'fullName' ||
            field === 'newPassword' ||
            field === 'roleCodes'
          ) {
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
      title={initialUser ? `Edit User — ${initialUser.username}` : 'Edit User'}
      subtitle="Update profile details, assigned roles, or optionally reset the user password."
      submitLabel="Save Changes"
      isSubmitting={isSubmitting}
      disableSubmit={!initialUser || rolesUnavailable}
      errorMessage={apiError}
      onClose={onClose}
      onSubmit={handleSubmit(submitForm)}
    >
      <TextField
        id="edit-user-username"
        label="Username"
        value={initialUser?.username ?? ''}
        fullWidth
        disabled
        helperText="Username is immutable after creation."
      />

      <TextField
        id="edit-user-email"
        label="Email Address"
        type="email"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.email)}
        helperText={errors.email?.message}
        {...register('email')}
      />

      <TextField
        id="edit-user-full-name"
        label="Full Name"
        required
        fullWidth
        disabled={isSubmitting}
        error={Boolean(errors.fullName)}
        helperText={errors.fullName?.message}
        {...register('fullName')}
      />

      <Box>
        <Controller
          name="changePassword"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={
                <Switch
                  checked={field.value}
                  onChange={(_, checked) => field.onChange(checked)}
                  disabled={isSubmitting}
                />
              }
              label="Reset user password"
            />
          )}
        />
        {changePassword && (
          <TextField
            id="edit-user-new-password"
            label="New Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            fullWidth
            disabled={isSubmitting}
            error={Boolean(errors.newPassword)}
            helperText={
              errors.newPassword?.message ??
              'Minimum 8 characters. Changing the password revokes all active refresh sessions.'
            }
            sx={{ mt: 1 }}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      edge="end"
                      size="small"
                      disabled={isSubmitting}
                    >
                      {showPassword ? (
                        <VisibilityOff fontSize="small" />
                      ) : (
                        <Visibility fontSize="small" />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
            {...register('newPassword')}
          />
        )}
      </Box>

      <Controller
        name="roleCodes"
        control={control}
        render={({ field }) => (
          <RoleSelectorSection
            availableRoles={availableRoles}
            selectedRoles={field.value}
            onChange={field.onChange}
            rolesLoading={rolesLoading}
            rolesUnavailable={rolesUnavailable}
            isCurrentUserSuperAdmin={isCurrentUserSuperAdmin}
            disabled={isSubmitting}
            errorMessage={errors.roleCodes?.message}
          />
        )}
      />
    </FormDialog>
  );
}
