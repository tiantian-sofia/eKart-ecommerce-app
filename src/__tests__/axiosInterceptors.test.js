import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

// Capture interceptor handlers so we can test them directly
let requestInterceptorHandler;
let requestInterceptorErrorHandler;
let responseInterceptorSuccessHandler;
let responseInterceptorErrorHandler;

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    default: {
      ...actual.default,
      interceptors: {
        request: {
          use: vi.fn((success, error) => {
            requestInterceptorHandler = success;
            requestInterceptorErrorHandler = error;
          }),
        },
        response: {
          use: vi.fn((success, error) => {
            responseInterceptorSuccessHandler = success;
            responseInterceptorErrorHandler = error;
          }),
        },
      },
      defaults: {
        headers: {
          common: {},
        },
      },
    },
  };
});

// Import after mock
import { setAxiosInterceptors } from '../util/appUtil.js';

describe('Axios Interceptors', () => {
  const mockSetIsLoading = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Properly clear all cookies including XSRF-TOKEN
    document.cookie.split(';').forEach(c => {
      document.cookie = c.replace(/^ +/, '').replace(/=.*/, '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/');
    });
    axios.defaults.headers.common = {};
    // Register interceptors
    setAxiosInterceptors(mockSetIsLoading);
  });

  describe('setAxiosInterceptors', () => {
    it('should register both request and response interceptors', () => {
      expect(axios.interceptors.request.use).toHaveBeenCalledTimes(1);
      expect(axios.interceptors.response.use).toHaveBeenCalledTimes(1);
    });

    it('should capture success and error handlers for both interceptors', () => {
      expect(requestInterceptorHandler).toBeTypeOf('function');
      expect(requestInterceptorErrorHandler).toBeTypeOf('function');
      expect(responseInterceptorSuccessHandler).toBeTypeOf('function');
      expect(responseInterceptorErrorHandler).toBeTypeOf('function');
    });
  });

  describe('Request Interceptor', () => {
    it('should attach Authorization header when token exists in localStorage', () => {
      localStorage.setItem('token', 'my-jwt-token');

      const config = { headers: { set: vi.fn() } };
      const result = requestInterceptorHandler(config);

      expect(result.headers.Authorization).toBe('Bearer my-jwt-token');
      expect(axios.defaults.headers.common.Authorization).toBe('Bearer my-jwt-token');
    });

    it('should NOT attach Authorization header when no token in localStorage', () => {
      const config = { headers: { set: vi.fn() } };
      const result = requestInterceptorHandler(config);

      expect(result.headers.Authorization).toBeUndefined();
    });

    it('should set XSRF token from cookies', () => {
      document.cookie = 'XSRF-TOKEN=xsrf-abc-123';

      const config = { headers: { set: vi.fn() } };
      requestInterceptorHandler(config);

      expect(config.headers.set).toHaveBeenCalledWith('X-XSRF-TOKEN', 'xsrf-abc-123');
      expect(axios.defaults.headers.common['X-XSRF-TOKEN']).toBe('xsrf-abc-123');
    });

    it('should handle missing XSRF cookie gracefully', () => {
      const config = { headers: { set: vi.fn() } };
      const result = requestInterceptorHandler(config);

      expect(config.headers.set).toHaveBeenCalledWith('X-XSRF-TOKEN', undefined);
      expect(result).toBeDefined();
    });

    it('should return the config object', () => {
      const config = { headers: { set: vi.fn() }, url: '/test' };
      const result = requestInterceptorHandler(config);

      expect(result).toBe(config);
    });

    it('should reject with Error on request interceptor error', async () => {
      await expect(requestInterceptorErrorHandler('some error'))
        .rejects.toThrow();
    });
  });

  describe('Response Interceptor - Success', () => {
    it('should pass through successful responses', () => {
      const response = { data: { id: 1 }, status: 200 };
      const result = responseInterceptorSuccessHandler(response);

      expect(result).toBe(response);
    });
  });

  describe('Response Interceptor - Error (auto-clear auth on JWT/401)', () => {
    it('should clear auth state when response contains JWT error message', async () => {
      localStorage.setItem('token', 'expired-token');
      axios.defaults.headers.common.Authorization = 'Bearer expired-token';

      const error = {
        response: {
          data: { message: 'JWT token has expired' },
          status: 403,
          message: 'Forbidden',
        },
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();

      // Auth should be cleared
      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common.Authorization).toBeUndefined();
    });

    it('should clear auth state on 401 status', async () => {
      localStorage.setItem('token', 'some-token');
      axios.defaults.headers.common.Authorization = 'Bearer some-token';

      const error = {
        response: {
          data: {},
          status: 401,
          message: 'Unauthorized request',
        },
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();

      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common.Authorization).toBeUndefined();
    });

    it('should clear auth state when error message is "Unauthorized"', async () => {
      localStorage.setItem('token', 'some-token');
      axios.defaults.headers.common.Authorization = 'Bearer some-token';

      const error = {
        response: {
          data: {},
          status: 403,
          message: 'Unauthorized',
        },
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();

      expect(localStorage.getItem('token')).toBeNull();
    });

    it('should NOT clear auth state for non-auth-related errors', async () => {
      localStorage.setItem('token', 'valid-token');
      axios.defaults.headers.common.Authorization = 'Bearer valid-token';

      const error = {
        response: {
          data: { message: 'Internal server error' },
          status: 500,
          message: 'Server Error',
        },
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();

      // Auth should NOT be cleared for non-auth errors
      expect(localStorage.getItem('token')).toBe('valid-token');
      expect(axios.defaults.headers.common.Authorization).toBe('Bearer valid-token');
    });

    it('should NOT clear auth state for network errors without response', async () => {
      localStorage.setItem('token', 'valid-token');
      axios.defaults.headers.common.Authorization = 'Bearer valid-token';

      const error = {
        message: 'Network Error',
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();

      expect(localStorage.getItem('token')).toBe('valid-token');
    });

    it('should always reject with an Error regardless of error type', async () => {
      const error = {
        response: {
          data: { message: 'Not found' },
          status: 404,
          message: 'Not Found',
        },
      };

      await expect(responseInterceptorErrorHandler(error)).rejects.toThrow();
    });
  });
});
