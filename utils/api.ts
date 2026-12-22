export async function apiFetch(url: string, options: RequestInit = {}): Promise<any> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
  if (!res.ok) {
    throw new Error(data.error || `Server error (${res.status})`);
  }
  return data;
}

export async function apiRegister(payload: { email: string; password: string; displayName?: string }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiLogin(payload: { email: string; password: string }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiLogout() {
  return apiFetch('/api/auth/logout', {
    method: 'POST',
  });
}

export async function apiGetMe() {
  return apiFetch('/api/auth/me', {
    method: 'GET',
  });
}

export async function apiGetListings(query?: Record<string, string>) {
  const searchParams = new URLSearchParams(query || {});
  const queryStr = searchParams.toString();
  const url = queryStr ? `/api/listings?${queryStr}` : '/api/listings';
  return apiFetch(url, { method: 'GET' });
}

export async function apiCreateListing(payload: { type: string; title: string; description: string; category?: string; generalArea?: string }) {
  return apiFetch('/api/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiUpdateListing(id: string, payload: { title?: string; description?: string; category?: string; generalArea?: string; status?: string }) {
  return apiFetch(`/api/listings/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function apiDeleteListing(id: string) {
  return apiFetch(`/api/listings/${id}`, {
    method: 'DELETE',
  });
}

export async function apiGetThreads() {
  return apiFetch('/api/messages/threads', {
    method: 'GET',
  });
}

export async function apiGetThreadMessages(threadId: string) {
  return apiFetch(`/api/messages/threads/${encodeURIComponent(threadId)}`, {
    method: 'GET',
  });
}

export async function apiSendMessage(payload: { threadId: string; body: string }) {
  return apiFetch('/api/messages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
