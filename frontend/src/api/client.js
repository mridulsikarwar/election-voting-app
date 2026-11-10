const RAW_API_URL = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
const API_BASE_URL = RAW_API_URL.replace(/\/$/, '');

function getAuthTokenForUrl(url) {
  try {
    if (url.startsWith('/api/superadmin')) {
      return sessionStorage.getItem('superadminAuthToken') || '';
    }
    if (url.startsWith('/api/admin')) {
      return sessionStorage.getItem('adminAuthToken') || '';
    }
    if (url.startsWith('/api/voter')) {
      return sessionStorage.getItem('voterAuthToken') || '';
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Standard HTTP Client wrapper for API communication
 */
export async function apiClient(url, options = {}) {
  const fullUrl = (url.startsWith('http://') || url.startsWith('https://'))
    ? url
    : `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;

  const authToken = getAuthTokenForUrl(url);
  const isFormData = options.body instanceof FormData;
  const config = {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...options.headers,
    },
  };

  if (config.body && typeof config.body === 'object' && !isFormData) {
    config.body = JSON.stringify(config.body);
  }

  const response = await fetch(fullUrl, config);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data.detail || data.message || `Request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
