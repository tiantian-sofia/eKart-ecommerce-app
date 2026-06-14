import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { CookiesProvider } from 'react-cookie';
import AuthForm from '../pages/Auth.jsx';

// Mock auth utilities
vi.mock('../util/auth.js', () => ({
  processSignUp: vi.fn(),
  processSignIn: vi.fn(),
  processLogout: vi.fn(),
  checkAuthentication: vi.fn(),
  removeUserData: vi.fn()
}));

vi.mock('../util/appUtil.js', () => ({
  showToast: vi.fn()
}));

// Import mocked functions
import { processSignUp, processSignIn, processLogout, checkAuthentication, removeUserData } from '../util/auth.js';

// Helper to create store
const createTestStore = () => configureStore({
  reducer: {
    cart: (state = { cartItems: [], cartTotalQuantity: 0, cartTotalPrice: 0, cartTotalDiscount: 0, cartFinalAmount: 0 }) => state,
    categories: (state = []) => state,
    topDeals: (state = []) => state,
    products: (state = []) => state,
    orders: (state = []) => state
  }
});

// Helper to render AuthForm
const renderAuthForm = (initialEntries = ['/auth?mode=login']) => {
  const store = createTestStore();
  return {
    store,
    ...render(
      <Provider store={store}>
        <CookiesProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AuthForm />
          </MemoryRouter>
        </CookiesProvider>
      </Provider>
    )
  };
};

describe('Auth Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('Login mode rendering', () => {
    it('should render login heading when mode is login', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByText('Login')).toBeInTheDocument();
    });

    it('should show "Sign in" button text in login mode', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByText('Sign in', { selector: 'button' })).toBeInTheDocument();
    });

    it('should hide signup-specific fields in login mode', () => {
      renderAuthForm(['/auth?mode=login']);

      const signupFields = document.querySelector('.signupFields');
      expect(signupFields).toHaveAttribute('hidden');
    });

    it('should show email and password fields in login mode', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByPlaceholderText('name@example.com')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    });

    it('should show link to switch to signup mode', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByText('Sign up', { selector: 'a' })).toBeInTheDocument();
    });

    it('should show forgot password link', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByText(/Forgot Password/)).toBeInTheDocument();
    });

    it('should show "Remember me" checkbox', () => {
      renderAuthForm(['/auth?mode=login']);

      expect(screen.getByLabelText('Remember me')).toBeInTheDocument();
    });
  });

  describe('Signup mode rendering', () => {
    it('should render signup heading when mode is signup', () => {
      renderAuthForm(['/auth?mode=signup']);

      expect(screen.getByText('Sign Up')).toBeInTheDocument();
    });

    it('should show "Sign up" button text in signup mode', () => {
      renderAuthForm(['/auth?mode=signup']);

      expect(screen.getByText('Sign up', { selector: 'button' })).toBeInTheDocument();
    });

    it('should show all signup fields (firstName, lastName, phoneNumber)', () => {
      renderAuthForm(['/auth?mode=signup']);

      const signupFields = document.querySelector('.signupFields');
      expect(signupFields).not.toHaveAttribute('hidden');
      expect(screen.getByPlaceholderText('ABC')).toBeInTheDocument(); // firstName
      expect(screen.getByPlaceholderText('XYZ')).toBeInTheDocument(); // lastName
      expect(screen.getByPlaceholderText('1234567')).toBeInTheDocument(); // phoneNumber
    });

    it('should show link to switch to login mode', () => {
      renderAuthForm(['/auth?mode=signup']);

      expect(screen.getByText('Sign in', { selector: 'a' })).toBeInTheDocument();
    });

    it('should show appropriate signup description text', () => {
      renderAuthForm(['/auth?mode=signup']);

      expect(screen.getByText(/Join us today/)).toBeInTheDocument();
    });
  });

  describe('No mode - redirect', () => {
    it('should redirect to login mode when no mode is specified', async () => {
      renderAuthForm(['/auth']);

      // The useEffect should redirect to /auth?mode=login
      // After redirect, login form should be shown
      await waitFor(() => {
        expect(screen.getByText('Login')).toBeInTheDocument();
      });
    });
  });

  describe('Logout mode', () => {
    it('should call processLogout when mode is logout and user has customerId cookie', async () => {
      // Set cookies and token so logout is triggered
      document.cookie = 'customerId=cust-001; path=/';
      localStorage.setItem('token', 'some-token');

      renderAuthForm(['/auth?mode=logout']);

      await waitFor(() => {
        expect(processLogout).toHaveBeenCalled();
      });
    });
  });

  describe('Auto-authentication check', () => {
    it('should call checkAuthentication when customerId cookie and token exist', async () => {
      document.cookie = 'customerId=cust-001; path=/';
      localStorage.setItem('token', 'existing-token');

      renderAuthForm(['/auth?mode=login']);

      await waitFor(() => {
        expect(checkAuthentication).toHaveBeenCalled();
      });
    });
  });

  describe('Form submission - Login', () => {
    it('should call processSignIn with form data when login form is submitted', async () => {
      renderAuthForm(['/auth?mode=login']);

      const emailInput = screen.getByPlaceholderText('name@example.com');
      const passwordInput = screen.getByPlaceholderText('Password');

      await userEvent.type(emailInput, 'test@example.com');
      await userEvent.type(passwordInput, 'password123');

      const submitButton = screen.getByText('Sign in', { selector: 'button' });
      await userEvent.click(submitButton);

      await waitFor(() => {
        expect(removeUserData).toHaveBeenCalled();
        expect(processSignIn).toHaveBeenCalled();
      });
    });
  });

  describe('Form submission - Signup', () => {
    it('should call processSignUp with form data when signup form is submitted', async () => {
      renderAuthForm(['/auth?mode=signup']);

      await userEvent.type(screen.getByPlaceholderText('ABC'), 'John');
      await userEvent.type(screen.getByPlaceholderText('XYZ'), 'Doe');
      await userEvent.type(screen.getByPlaceholderText('1234567'), '1234567890');
      await userEvent.type(screen.getByPlaceholderText('name@example.com'), 'john@example.com');
      await userEvent.type(screen.getByPlaceholderText('Password'), 'password123');

      const submitButton = screen.getByText('Sign up', { selector: 'button' });
      await userEvent.click(submitButton);

      await waitFor(() => {
        expect(removeUserData).toHaveBeenCalled();
        expect(processSignUp).toHaveBeenCalled();
      });
    });
  });

  describe('Form validation', () => {
    it('should show email validation error for invalid email', async () => {
      renderAuthForm(['/auth?mode=login']);

      const emailInput = screen.getByPlaceholderText('name@example.com');
      await userEvent.type(emailInput, 'not-an-email');

      const passwordInput = screen.getByPlaceholderText('Password');
      await userEvent.type(passwordInput, 'password123');

      const submitButton = screen.getByText('Sign in', { selector: 'button' });
      await userEvent.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
      });
    });

    it('should show password validation error for short password', async () => {
      renderAuthForm(['/auth?mode=login']);

      await userEvent.type(screen.getByPlaceholderText('name@example.com'), 'test@example.com');
      await userEvent.type(screen.getByPlaceholderText('Password'), 'short');

      const submitButton = screen.getByText('Sign in', { selector: 'button' });
      await userEvent.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Should have atleast 8 characters')).toBeInTheDocument();
      });
    });

    it('should show firstName validation error for short name in signup mode', async () => {
      renderAuthForm(['/auth?mode=signup']);

      await userEvent.type(screen.getByPlaceholderText('ABC'), 'Jo');
      await userEvent.type(screen.getByPlaceholderText('XYZ'), 'Doe');
      await userEvent.type(screen.getByPlaceholderText('1234567'), '1234567890');
      await userEvent.type(screen.getByPlaceholderText('name@example.com'), 'test@example.com');
      await userEvent.type(screen.getByPlaceholderText('Password'), 'password123');

      const submitButton = screen.getByText('Sign up', { selector: 'button' });
      await userEvent.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Should have atleast 3 characters')).toBeInTheDocument();
      });
    });
  });
});
