import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { setAxiosInterceptors } from './appUtil';

describe('Axios Interceptors', () => {
  let requestInterceptor, responseInterceptor;
  let setIsLoading;

  beforeEach(() => {
    localStorage.clear();
    document.cookie = '';
    // Clear existing interceptors
    axios.interceptors.request.handlers = [];
    axios.interceptors.response.handlers = [];
    axios.defaults.headers = { common: {} };

    setIsLoading = vi.fn();
    setAxiosInterceptors(setIsLoading);

    // Capture the interceptors
    requestInterceptor = axios.interceptors.request.handlers[0];
    responseInterceptor = axios.interceptors.response.handlers[0];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Request Interceptor', () => {
    it('attaches Bearer token from localStorage to request headers', () => {
      localStorage.setItem('token', 'my-jwt-token');

      const config = {
        headers: {
          set: vi.fn(),
          Authorization: undefined
        }
      };

      const result = requestInterceptor.fulfilled(config);

      expect(result.headers.Authorization).toBe('Bearer my-jwt-token');
      expect(axios.defaults.headers.common['Authorization']).toBe('Bearer my-jwt-token');
    });

    it('does not set Authorization header when no token exists', () => {
      const config = {
        headers: {
          set: vi.fn(),
          Authorization: undefined
        }
      };

      const result = requestInterceptor.fulfilled(config);

      expect(result.headers.Authorization).toBeUndefined();
    });

    it('extracts XSRF-TOKEN from cookies and sets it in headers', () => {
      document.cookie = 'XSRF-TOKEN=csrf-token-value';

      const config = {
        headers: {
          set: vi.fn(),
          Authorization: undefined
        }
      };

      const result = requestInterceptor.fulfilled(config);

      expect(config.headers.set).toHaveBeenCalledWith('X-XSRF-TOKEN', 'csrf-token-value');
    });

    it('rejects on request error', async () => {
      const error = new Error('Request setup failed');

      await expect(
        requestInterceptor.rejected(error)
      ).rejects.toThrow();
    });
  });

  describe('Response Interceptor - 401/JWT Error Handling', () => {
    it('clears token from localStorage on 401 response', async () => {
      localStorage.setItem('token', 'expired-token');
      axios.defaults.headers.common['Authorization'] = 'Bearer expired-token';

      const error = {
        response: {
          status: 401,
          data: { message: '' },
          message: ''
        },
        message: 'Request failed with status code 401'
      };

      await expect(
        responseInterceptor.rejected(error)
      ).rejects.toThrow();

      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common['Authorization']).toBeUndefined();
    });

    it('clears auth on JWT error message in response', async () => {
      localStorage.setItem('token', 'bad-jwt');
      axios.defaults.headers.common['Authorization'] = 'Bearer bad-jwt';

      const error = {
        response: {
          status: 403,
          data: { message: 'JWT token is expired' },
          message: ''
        },
        message: 'Request failed'
      };

      await expect(
        responseInterceptor.rejected(error)
      ).rejects.toThrow();

      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common['Authorization']).toBeUndefined();
    });

    it('clears auth on "Unauthorized" response message', async () => {
      localStorage.setItem('token', 'invalid-token');
      axios.defaults.headers.common['Authorization'] = 'Bearer invalid-token';

      const error = {
        response: {
          status: 403,
          data: { message: '' },
          message: 'Unauthorized'
        },
        message: 'Request failed'
      };

      await expect(
        responseInterceptor.rejected(error)
      ).rejects.toThrow();

      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common['Authorization']).toBeUndefined();
    });

    it('does not clear auth on non-auth errors', async () => {
      localStorage.setItem('token', 'valid-token');
      axios.defaults.headers.common['Authorization'] = 'Bearer valid-token';

      const error = {
        response: {
          status: 500,
          data: { message: 'Internal server error' },
          message: 'Server Error'
        },
        message: 'Request failed with status code 500'
      };

      await expect(
        responseInterceptor.rejected(error)
      ).rejects.toThrow();

      expect(localStorage.getItem('token')).toBe('valid-token');
      expect(axios.defaults.headers.common['Authorization']).toBe('Bearer valid-token');
    });

    it('passes through successful responses unchanged', () => {
      const response = { data: { id: 1 }, status: 200 };
      const result = responseInterceptor.fulfilled(response);
      expect(result).toEqual(response);
    });
  });
});
