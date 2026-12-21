import type { PublicTeacherSummary, TeacherAccount } from './teachersData';

export interface AdminStatusResponse {
  configured: boolean;
  source: 'env' | 'claimed' | 'none';
  authenticated: boolean;
}

export interface TeacherInputPayload {
  username: string;
  fullName: string;
  nickname?: string;
  school: string;
  password?: string;
  isActive: boolean;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  bearerToken?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error
        : `Permintaan gagal (${res.status}).`;
    const err = new Error(errMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return payload as T;
}

export async function fetchPublicTeachers(): Promise<PublicTeacherSummary[]> {
  const data = await requestJson<{ teachers: PublicTeacherSummary[] }>('/api/auth/teachers');
  return data.teachers;
}

export async function loginTeacher(
  username: string,
  password: string,
): Promise<{ token: string; teacher: TeacherAccount }> {
  return requestJson<{ token: string; teacher: TeacherAccount }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchCurrentTeacher(token: string): Promise<TeacherAccount> {
  const data = await requestJson<{ teacher: TeacherAccount }>('/api/auth/me', {}, token);
  return data.teacher;
}

export async function logoutTeacher(token: string): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token).catch(() => {});
}

export async function fetchAdminStatus(adminToken?: string): Promise<AdminStatusResponse> {
  return requestJson<AdminStatusResponse>('/api/admin/status', {}, adminToken);
}

export async function claimAdminPassword(
  password: string,
  confirmPassword: string,
): Promise<{ token: string; source: 'claimed' }> {
  return requestJson<{ token: string; source: 'claimed' }>('/api/admin/claim', {
    method: 'POST',
    body: JSON.stringify({ password, confirmPassword }),
  });
}

export async function loginAdmin(
  password: string,
): Promise<{ token: string; source: 'env' | 'claimed' }> {
  return requestJson<{ token: string; source: 'env' | 'claimed' }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function logoutAdmin(adminToken: string): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }, adminToken).catch(() => {});
}

export async function changeAdminPassword(
  adminToken: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    '/api/admin/change-password',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    },
    adminToken,
  );
}

export async function fetchAdminTeachers(adminToken: string): Promise<TeacherAccount[]> {
  const data = await requestJson<{ teachers: TeacherAccount[] }>(
    '/api/admin/teachers',
    {},
    adminToken,
  );
  return data.teachers;
}

export async function createAdminTeacher(
  adminToken: string,
  payload: Required<Pick<TeacherInputPayload, 'password'>> & TeacherInputPayload,
): Promise<TeacherAccount> {
  const data = await requestJson<{ teacher: TeacherAccount }>(
    '/api/admin/teachers',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    adminToken,
  );
  return data.teacher;
}

export async function updateAdminTeacher(
  adminToken: string,
  id: string,
  payload: TeacherInputPayload,
): Promise<TeacherAccount> {
  const data = await requestJson<{ teacher: TeacherAccount }>(
    `/api/admin/teachers/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    adminToken,
  );
  return data.teacher;
}

export async function deleteAdminTeacher(adminToken: string, id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/admin/teachers/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    adminToken,
  );
}

export interface TeacherWorkspacePayload {
  profile: Record<string, unknown>;
  coverConfig: Record<string, unknown>;
  documents: unknown[];
  analysisDataset: Record<string, unknown>;
  rubricRecords: unknown[];
  updatedAt?: string;
}

export async function fetchTeacherWorkspace(
  authToken: string,
): Promise<TeacherWorkspacePayload | null> {
  const data = await requestJson<{ workspace: TeacherWorkspacePayload | null }>(
    '/api/workspace',
    {},
    authToken,
  );
  return data.workspace ?? null;
}

export async function saveTeacherWorkspace(
  authToken: string,
  payload: TeacherWorkspacePayload,
  fetchOptions?: { keepalive?: boolean },
): Promise<string | undefined> {
  const data = await requestJson<{ ok: boolean; updatedAt?: string }>(
    '/api/workspace',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
      keepalive: fetchOptions?.keepalive,
    },
    authToken,
  );
  return data.updatedAt;
}

