export interface UserRecord {
  id: number;
  username: string;
  email: string;
  fullName: string;
  active: boolean;
  roles: string[];
  createdAt: string;
  updatedAt: string;
}

export type UserSortField =
  | 'id'
  | 'username'
  | 'email'
  | 'fullName'
  | 'active'
  | 'createdAt'
  | 'updatedAt';

export interface UserListParams {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
  sort?: string;
}

export interface CreateUserPayload {
  username: string;
  email: string;
  password: string;
  fullName: string;
  roleCodes: string[];
}

export interface UpdateUserPayload {
  email: string;
  fullName: string;
  newPassword?: string;
  roleCodes: string[];
}

export interface UpdateUserStatusPayload {
  active: boolean;
}
