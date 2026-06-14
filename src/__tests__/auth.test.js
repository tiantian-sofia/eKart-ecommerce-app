import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { processSignUp, processSignIn, processLogout, checkAuthentication, removeUserData } from '../util/auth.js';
import { showToast } from '../util/appUtil.js';
import { clearCart, fetchPreviousCart } from '../redux/slices/cartSlice.js';

// Mock dependencies
vi.mock('axios', () => {
  const mockAxios = {
    post: vi.fn(),
    get: vi.fn(),
    defaults: {
      headers: {
        common: {}
      }
    }
  };
  return { default: mockAxios };
});

vi.mock('../util/appUtil.js', () => ({
  showToast: vi.fn()
}));

vi.mock('../redux/slices/cartSlice.js', () => ({
  clearCart: vi.fn(() => ({ type: 'cart/clearCart' })),
  fetchPreviousCart: vi.fn()
}));

describe('Auth Utility Functions', () => {
  let mockSetCookie;
  let mockRemoveCookie;
  let mockNavigate;
  let mockReset;
  let mockDispatch;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    axios.defaults.headers.common = {};

    mockSetCookie = vi.fn();
    mockRemoveCookie = vi.fn();
    mockNavigate = vi.fn();
    mockReset = vi.fn();
    mockDispatch = vi.fn();
  });

  describe('processSignUp', () => {
    const validData = {
      email: 'test@example.com',
      password: 'password123',
      firstName: 'John',
      lastName: 'Doe',
      phoneNumber: '1234567890'
    };

    const mockResponse = {
      headers: {
        getAuthorization: () => 'Bearer test-token-123'
      },
      data: {
        customerId: 'cust-001',
        firstName: 'John',
        lastName: 'Doe',
        role: 'USER',
        shoppingCart: {
          cartId: 'cart-001'
        }
      }
    };

    it('should store token in cookies and localStorage on successful signup', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      // Wait for promise chain
      await vi.waitFor(() => {
        expect(mockSetCookie).toHaveBeenCalledWith('token', 'test-token-123', { httpOnly: true });
        expect(mockSetCookie).toHaveBeenCalledWith('customerId', 'cust-001');
        expect(mockSetCookie).toHaveBeenCalledWith('username', 'John Doe');
        expect(mockSetCookie).toHaveBeenCalledWith('role', 'USER');
        expect(localStorage.getItem('token')).toBe('test-token-123');
        expect(localStorage.getItem('cartId')).toBe('cart-001');
      });
    });

    it('should set axios Authorization header on successful signup', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      await vi.waitFor(() => {
        expect(axios.defaults.headers.common.Authorization).toBe('Bearer test-token-123');
      });
    });

    it('should navigate to home and show toast on successful signup', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      await vi.waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Signed in successfully');
        expect(mockNavigate).toHaveBeenCalledWith('/');
      });
    });

    it('should call API with correct endpoint and payload', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/customers',
        {
          email: 'test@example.com',
          password: 'password123',
          firstName: 'John',
          lastName: 'Doe',
          phoneNumber: '1234567890',
          role: 'USER'
        },
        { headers: { Authorization: '' } }
      );
    });

    it('should reset form and show error toast on signup failure', async () => {
      axios.post.mockRejectedValueOnce(new Error('Signup failed'));

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      await vi.waitFor(() => {
        expect(mockReset).toHaveBeenCalledWith({
          email: 'test@example.com',
          password: 'password123',
          firstName: 'John',
          lastName: 'Doe',
          phoneNumber: '1234567890'
        });
        expect(showToast).toHaveBeenCalledWith('Error in signing up');
      });
    });

    it('should NOT navigate on signup failure', async () => {
      axios.post.mockRejectedValueOnce(new Error('Signup failed'));

      await processSignUp(validData, mockSetCookie, mockNavigate, mockReset);

      await vi.waitFor(() => {
        expect(mockNavigate).not.toHaveBeenCalled();
      });
    });
  });

  describe('processSignIn', () => {
    const validData = {
      email: 'test@example.com',
      password: 'password123'
    };

    const mockResponse = {
      headers: {
        getAuthorization: () => 'Bearer signin-token-456'
      },
      data: {
        customerId: 'cust-002',
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'USER',
        cartId: 'cart-002'
      }
    };

    it('should store token in localStorage on successful signin', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(localStorage.getItem('token')).toBe('signin-token-456');
        expect(localStorage.getItem('cartId')).toBe('cart-002');
      });
    });

    it('should set customerId, username, role cookies but NOT token cookie on signin', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(mockSetCookie).toHaveBeenCalledWith('customerId', 'cust-002');
        expect(mockSetCookie).toHaveBeenCalledWith('username', 'Jane Smith');
        expect(mockSetCookie).toHaveBeenCalledWith('role', 'USER');
        // processSignIn should NOT set a token cookie (only localStorage)
        expect(mockSetCookie).not.toHaveBeenCalledWith('token', expect.anything(), expect.anything());
      });
    });

    it('should set axios Authorization header on successful signin', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(axios.defaults.headers.common.Authorization).toBe('Bearer signin-token-456');
      });
    });

    it('should fetch previous cart and navigate to home on successful signin', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(fetchPreviousCart).toHaveBeenCalledWith(mockDispatch);
        expect(showToast).toHaveBeenCalledWith('Logged In');
        expect(mockNavigate).toHaveBeenCalledWith('/');
      });
    });

    it('should call API with correct endpoint and empty Authorization header', async () => {
      axios.post.mockResolvedValueOnce(mockResponse);

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/auth/authenticate',
        { email: 'test@example.com', password: 'password123' },
        { headers: { Authorization: '' } }
      );
    });

    it('should show "Invalid Credentials" toast and reset form on signin failure', async () => {
      axios.post.mockRejectedValueOnce(new Error('Invalid Credentials'));

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Invalid Credentials');
        expect(mockReset).toHaveBeenCalledWith({ email: '', password: '' });
      });
    });

    it('should NOT navigate or set token on signin failure', async () => {
      axios.post.mockRejectedValueOnce(new Error('Invalid Credentials'));

      await processSignIn(validData, mockSetCookie, mockNavigate, mockReset, mockDispatch);

      await vi.waitFor(() => {
        expect(mockNavigate).not.toHaveBeenCalled();
        expect(localStorage.getItem('token')).toBeNull();
      });
    });
  });

  describe('processLogout', () => {
    it('should dispatch clearCart action', () => {
      processLogout(mockRemoveCookie, mockNavigate, mockDispatch);

      expect(mockDispatch).toHaveBeenCalledWith(clearCart());
    });

    it('should call removeUserData to clear all auth data', () => {
      processLogout(mockRemoveCookie, mockNavigate, mockDispatch);

      // removeUserData internally calls removeCookie for username, customerId, role
      expect(mockRemoveCookie).toHaveBeenCalledWith('username');
      expect(mockRemoveCookie).toHaveBeenCalledWith('customerId');
      expect(mockRemoveCookie).toHaveBeenCalledWith('role');
    });

    it('should show logout toast and navigate to home', () => {
      processLogout(mockRemoveCookie, mockNavigate, mockDispatch);

      expect(showToast).toHaveBeenCalledWith('Logged out successfully');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it('should clear localStorage completely', () => {
      localStorage.setItem('token', 'some-token');
      localStorage.setItem('cartId', 'some-cart');
      localStorage.setItem('otherData', 'keep-me');

      processLogout(mockRemoveCookie, mockNavigate, mockDispatch);

      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('cartId')).toBeNull();
      expect(localStorage.getItem('otherData')).toBeNull();
    });

    it('should clear axios Authorization header', () => {
      axios.defaults.headers.common.Authorization = 'Bearer old-token';

      processLogout(mockRemoveCookie, mockNavigate, mockDispatch);

      expect(axios.defaults.headers.common.Authorization).toBe('');
    });
  });

  describe('checkAuthentication', () => {
    it('should show "Welcome back" toast and navigate home when token is valid', async () => {
      axios.get.mockResolvedValueOnce({ data: { valid: true } });

      await checkAuthentication(mockRemoveCookie, mockNavigate);

      await vi.waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Welcome back');
        expect(mockNavigate).toHaveBeenCalledWith('/');
      });
    });

    it('should call auth/check-token endpoint', async () => {
      axios.get.mockResolvedValueOnce({ data: { valid: true } });

      await checkAuthentication(mockRemoveCookie, mockNavigate);

      expect(axios.get).toHaveBeenCalledWith('http://localhost:8000/api/auth/check-token');
    });

    it('should call removeUserData when token check fails', async () => {
      axios.get.mockRejectedValueOnce(new Error('Token expired'));

      await checkAuthentication(mockRemoveCookie, mockNavigate);

      await vi.waitFor(() => {
        expect(mockRemoveCookie).toHaveBeenCalledWith('username');
        expect(mockRemoveCookie).toHaveBeenCalledWith('customerId');
        expect(mockRemoveCookie).toHaveBeenCalledWith('role');
      });
    });

    it('should NOT navigate when token check fails', async () => {
      axios.get.mockRejectedValueOnce(new Error('Token expired'));

      await checkAuthentication(mockRemoveCookie, mockNavigate);

      await vi.waitFor(() => {
        expect(mockNavigate).not.toHaveBeenCalled();
      });
    });
  });

  describe('removeUserData', () => {
    it('should clear axios Authorization header', () => {
      axios.defaults.headers.common.Authorization = 'Bearer some-token';

      removeUserData(mockRemoveCookie);

      expect(axios.defaults.headers.common.Authorization).toBe('');
    });

    it('should clear all localStorage', () => {
      localStorage.setItem('token', 'my-token');
      localStorage.setItem('cartId', 'my-cart');
      localStorage.setItem('custom', 'data');

      removeUserData(mockRemoveCookie);

      expect(localStorage.length).toBe(0);
    });

    it('should remove username, customerId, and role cookies', () => {
      removeUserData(mockRemoveCookie);

      expect(mockRemoveCookie).toHaveBeenCalledWith('username');
      expect(mockRemoveCookie).toHaveBeenCalledWith('customerId');
      expect(mockRemoveCookie).toHaveBeenCalledWith('role');
    });

    it('should set document.cookie to empty', () => {
      removeUserData(mockRemoveCookie);

      // removeUserData sets document.cookie = [] which results in empty string
      // This is a known behavior in the source code
      expect(document.cookie).toBe('');
    });
  });
});
