import '@testing-library/jest-dom/vitest';
import { vi, beforeEach, afterEach } from 'vitest';

// Mock import.meta.env for all tests
import.meta.env.VITE_API_URL = 'http://localhost:8000/api/';
import.meta.env.VITE_FETCH_API_DATA = true;
import.meta.env.VITE_API_JSON_URL = 'http://localhost:8000';

// Mock Bootstrap components globally
vi.mock('bootstrap', () => ({
  Toast: {
    getOrCreateInstance: vi.fn(() => ({ show: vi.fn() })),
  },
  Modal: {
    getInstance: vi.fn(() => ({ hide: vi.fn() })),
  },
}));

// Create toast DOM element for showToast
beforeEach(() => {
  const toastEl = document.createElement('div');
  toastEl.id = 'toast-alert';
  const bodyEl = document.createElement('div');
  bodyEl.className = 'toast-body';
  toastEl.appendChild(bodyEl);
  document.body.appendChild(toastEl);
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
