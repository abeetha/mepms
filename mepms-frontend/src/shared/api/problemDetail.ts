import axios from 'axios';
import type { ProblemDetail } from './types';

export interface ApiErrorOptions {
  status: number;
  title: string;
  detail: string;
  type?: string;
  instance?: string;
  timestamp?: string;
  errors?: Record<string, string>;
  isNetworkError?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly type?: string;
  readonly instance?: string;
  readonly timestamp?: string;
  readonly errors?: Record<string, string>;
  readonly isNetworkError: boolean;

  constructor(options: ApiErrorOptions) {
    super(options.detail);
    this.name = 'ApiError';
    this.status = options.status;
    this.title = options.title;
    this.detail = options.detail;
    this.type = options.type;
    this.instance = options.instance;
    this.timestamp = options.timestamp;
    this.errors = options.errors;
    this.isNetworkError = options.isNetworkError ?? false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractProblemDetail(data: unknown): ProblemDetail | null {
  if (!isRecord(data)) {
    return null;
  }

  const problem: ProblemDetail = {};
  if (typeof data.type === 'string') {
    problem.type = data.type;
  }
  if (typeof data.title === 'string') {
    problem.title = data.title;
  }
  if (typeof data.status === 'number') {
    problem.status = data.status;
  }
  if (typeof data.detail === 'string') {
    problem.detail = data.detail;
  }
  if (typeof data.instance === 'string') {
    problem.instance = data.instance;
  }
  if (typeof data.timestamp === 'string') {
    problem.timestamp = data.timestamp;
  }
  if (isRecord(data.errors)) {
    const fieldErrors: Record<string, string> = {};
    for (const [key, value] of Object.entries(data.errors)) {
      if (typeof value === 'string') {
        fieldErrors[key] = value;
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      problem.errors = fieldErrors;
    }
  }

  return Object.keys(problem).length > 0 ? problem : null;
}

function defaultTitleForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Access Denied';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    case 422:
      return 'Business Rule Violation';
    default:
      return status >= 500 ? 'Server Error' : 'Request Failed';
  }
}

function defaultDetailForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'The request could not be processed due to invalid input.';
    case 401:
      return 'Authentication is required or your session has expired.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested resource was not found.';
    case 409:
      return 'The request conflicts with the current state of the resource.';
    case 422:
      return 'The request violated a business rule.';
    default:
      return status >= 500
        ? 'An unexpected server error occurred. Please try again later.'
        : 'The request could not be completed.';
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    if (error.response) {
      const status = error.response.status;
      const problem = extractProblemDetail(error.response.data);
      return new ApiError({
        status: problem?.status ?? status,
        title: problem?.title ?? defaultTitleForStatus(status),
        detail: problem?.detail ?? defaultDetailForStatus(status),
        type: problem?.type,
        instance: problem?.instance,
        timestamp: problem?.timestamp,
        errors: problem?.errors,
        isNetworkError: false,
      });
    }

    return new ApiError({
      status: 0,
      title: 'Network Error',
      detail: 'Unable to reach the server. Please check your connection and try again.',
      isNetworkError: true,
    });
  }

  return new ApiError({
    status: 0,
    title: 'Unexpected Error',
    detail: 'An unexpected error occurred. Please try again.',
    isNetworkError: false,
  });
}
