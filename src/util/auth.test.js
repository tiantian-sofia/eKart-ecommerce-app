import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { processSignUp, processSignIn, processLogout, checkAuthentication, removeUserData } from './auth';

vi.mock('axios');
vi.mock('./appUtil.js', () => ({
  showToast: vi.fn()
}));
vi.mock('../redux/slices/cartSlice.js', () => ({
  clearCart: vi.fn(() => ({ type: 'cart/clearCart' })),
  fetchPreviousCart: vi.fn()
}));

import { showToast } from './appUtil.js';
import { clearCart, fetchPreviousCart } from '../redux/slices/cartSlice.js';

describe('auth.js', () => {
  let setCookie, removeCookie, navigate, reset, dispatch;

  beforeEach(() => {
    setCookie = vi.fn();
    removeCookie = vi.fn();
    navigate = vi.fn();
    reset = vi.fn();
    dispatch = vi.fn();
    localStorage.clear();
    axios.defaults.headers = { common: {} };
    vi.stubEnv('VITE_API_URL', 'http://localhost:8080/api/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('processSignUp', () => {
    const signUpData = {
      email: 'test@example.com',
      password: 'password123',
      firstName: 'John',
      lastName: 'Doe',
      phoneNumber: '1234567890'
    };

    it('stores token in localStorage and sets cookies on success', async () => {
      const mockResponse = {
        headers: {
          getAuthorization: () => 'Bearer mock-jwt-token-123'
        },
        data: {
          customerId: 42,
          firstName: 'John',
          lastName: 'Doe',
          role: 'USER',
          shoppingCart: { cartId: 7 }
        }
      };
      axios.post.mockResolvedValue(mockResponse);

      processSignUp(signUpData, setCookie, navigate, reset);
      await vi.waitFor(() => expect(navigate).toHaveBeenCalled());

      expect(localStorage.getItem('token')).toBe('mock-jwt-token-123');
      expect(localStorage.getItem('cartId')).toBe('7');
      expect(setCookie).toHaveBeenCalledWith('token', 'mock-jwt-token-123', { httpOnly: true });
      expect(setCookie).toHaveBeenCalledWith('customerId', 42);
      expect(setCookie).toHaveBeenCalledWith('username', 'John Doe');
      expect(setCookie).toHaveBeenCalledWith('role', 'USER');
      expect(axios.defaults.headers.common.Authorization).toBe('Bearer mock-jwt-token-123');
      expect(navigate).toHaveBeenCalledWith('/');
      expect(showToast).toHaveBeenCalledWith('Signed in successfully');
    });

    it('resets form and shows error toast on failure', async () => {
      axios.post.mockRejectedValue(new Error('Network Error'));

      processSignUp(signUpData, setCookie, navigate, reset);
      await vi.waitFor(() => expect(reset).toHaveBeenCalled());

      expect(reset).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '1234567890'
      });
      expect(showToast).toHaveBeenCalledWith('Error in signing up');
      expect(navigate).not.toHaveBeenCalled();
      expect(localStorage.getItem('token')).toBeNull();
    });

    it('sends correct payload to the API', async () => {
      axios.post.mockRejectedValue(new Error('test'));

      processSignUp(signUpData, setCookie, navigate, reset);
      await vi.waitFor(() => expect(axios.post).toHaveBeenCalled());

      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8080/api/customers',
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
  });

  describe('processSignIn', () => {
    const signInData = { email: 'test@example.com', password: 'password123' };

    it('stores token and fetches cart on success', async () => {
      const mockResponse = {
        headers: {
          getAuthorization: () => 'Bearer login-token-456'
        },
        data: {
          customerId: 10,
          firstName: 'Jane',
          lastName: 'Smith',
          role: 'USER',
          cartId: 5
        }
      };
      axios.post.mockResolvedValue(mockResponse);

      processSignIn(signInData, setCookie, navigate, reset, dispatch);
      await vi.waitFor(() => expect(navigate).toHaveBeenCalled());

      expect(localStorage.getItem('token')).toBe('login-token-456');
      expect(localStorage.getItem('cartId')).toBe('5');
      expect(setCookie).toHaveBeenCalledWith('customerId', 10);
      expect(setCookie).toHaveBeenCalledWith('username', 'Jane Smith');
      expect(setCookie).toHaveBeenCalledWith('role', 'USER');
      expect(axios.defaults.headers.common.Authorization).toBe('Bearer login-token-456');
      expect(fetchPreviousCart).toHaveBeenCalledWith(dispatch);
      expect(navigate).toHaveBeenCalledWith('/');
      expect(showToast).toHaveBeenCalledWith('Logged In');
    });

    it('shows invalid credentials toast and resets form on failure', async () => {
      axios.post.mockRejectedValue({
        response: { data: { message: 'Bad credentials' } }
      });

      processSignIn(signInData, setCookie, navigate, reset, dispatch);
      await vi.waitFor(() => expect(reset).toHaveBeenCalled());

      expect(showToast).toHaveBeenCalledWith('Invalid Credentials');
      expect(reset).toHaveBeenCalledWith({ email: '', password: '' });
      expect(navigate).not.toHaveBeenCalled();
      expect(localStorage.getItem('token')).toBeNull();
    });

    it('sends correct payload to authenticate endpoint', async () => {
      axios.post.mockRejectedValue(new Error('test'));

      processSignIn(signInData, setCookie, navigate, reset, dispatch);
      await vi.waitFor(() => expect(axios.post).toHaveBeenCalled());

      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8080/api/auth/authenticate',
        { email: 'test@example.com', password: 'password123' },
        { headers: { Authorization: '' } }
      );
    });
  });

  describe('processLogout', () => {
    it('clears cart, removes user data, shows toast, and navigates home', () => {
      localStorage.setItem('token', 'some-token');
      localStorage.setItem('cartId', '5');
      axios.defaults.headers.common.Authorization = 'Bearer some-token';

      processLogout(removeCookie, navigate, dispatch);

      expect(dispatch).toHaveBeenCalledWith(clearCart());
      expect(localStorage.getItem('token')).toBeNull();
      expect(axios.defaults.headers.common.Authorization).toBe('');
      expect(removeCookie).toHaveBeenCalledWith('username');
      expect(removeCookie).toHaveBeenCalledWith('customerId');
      expect(removeCookie).toHaveBeenCalledWith('role');
      expect(showToast).toHaveBeenCalledWith('Logged out successfully');
      expect(navigate).toHaveBeenCalledWith('/');
    });
  });

  describe('checkAuthentication', () => {
    it('shows welcome toast and navigates home on valid token', async () => {
      localStorage.setItem('token', 'valid-token');
      axios.get.mockResolvedValue({ data: true });

      checkAuthentication(removeCookie, navigate);
      await vi.waitFor(() => expect(navigate).toHaveBeenCalled());

      expect(showToast).toHaveBeenCalledWith('Welcome back');
      expect(navigate).toHaveBeenCalledWith('/');
    });

    it('removes user data on invalid/expired token', async () => {
      localStorage.setItem('token', 'expired-token');
      axios.get.mockRejectedValue(new Error('Unauthorized'));

      checkAuthentication(removeCookie, navigate);
      await vi.waitFor(() => expect(removeCookie).toHaveBeenCalled());

      expect(removeCookie).toHaveBeenCalledWith('username');
      expect(removeCookie).toHaveBeenCalledWith('customerId');
      expect(removeCookie).toHaveBeenCalledWith('role');
      expect(localStorage.getItem('token')).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('removeUserData', () => {
    it('clears all auth-related storage', () => {
      localStorage.setItem('token', 'test-token');
      localStorage.setItem('cartId', '10');
      localStorage.setItem('cartItems', '[]');
      axios.defaults.headers.common.Authorization = 'Bearer test-token';

      removeUserData(removeCookie);

      expect(axios.defaults.headers.common.Authorization).toBe('');
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('cartId')).toBeNull();
      expect(localStorage.getItem('cartItems')).toBeNull();
      expect(removeCookie).toHaveBeenCalledWith('username');
      expect(removeCookie).toHaveBeenCalledWith('customerId');
      expect(removeCookie).toHaveBeenCalledWith('role');
    });
  });
});
