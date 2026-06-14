import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { CookiesProvider } from 'react-cookie';
import ProtectedRoute from '../components/auth/ProtectedRoute.jsx';
import React, { Suspense } from 'react';

// Mock fetchData
vi.mock('../util/DataFetcher', () => ({
  default: vi.fn(),
  fetchData: vi.fn()
}));

// Mock appUtil
vi.mock('../util/appUtil', () => ({
  showToast: vi.fn()
}));

// Lazy-loaded components need to be mocked since they import complex trees
vi.mock('../pages/RouteLoadError.jsx', () => ({
  default: ({ message }) => <div data-testid="route-load-error">{message || 'Error'}</div>
}));

vi.mock('../components/common/AppLoader.jsx', () => ({
  default: ({ status }) => status ? <div data-testid="app-loader">Loading...</div> : null
}));

// Import fetchData mock after vi.mock
import fetchData from '../util/DataFetcher';
import { showToast } from '../util/appUtil';

// Test child component
const TestChild = () => <div data-testid="protected-content">Protected Content</div>;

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

// Helper to render ProtectedRoute
const renderProtectedRoute = ({ roles, initialEntries = ['/profile'] } = {}) => {
  const store = createTestStore();
  return render(
    <Provider store={store}>
      <CookiesProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <Suspense fallback={<div>Loading...</div>}>
            <Routes>
              <Route path="/profile" element={
                <ProtectedRoute roles={roles}>
                  <TestChild />
                </ProtectedRoute>
              } />
              <Route path="/auth" element={<div data-testid="auth-page">Auth Page</div>} />
            </Routes>
          </Suspense>
        </MemoryRouter>
      </CookiesProvider>
    </Provider>
  );
};

describe('ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Clear cookies
    document.cookie.split(';').forEach(c => {
      document.cookie = c.replace(/^ +/, '').replace(/=.*/, '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/');
    });
  });

  describe('No token in localStorage', () => {
    it('should redirect to /auth when no token exists', async () => {
      renderProtectedRoute();

      await waitFor(() => {
        expect(screen.getByTestId('auth-page')).toBeInTheDocument();
      });
    });

    it('should show "Please login first" toast when no token exists', async () => {
      renderProtectedRoute();

      await waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Please login first');
      });
    });

    it('should NOT render protected content when no token exists', async () => {
      renderProtectedRoute();

      await waitFor(() => {
        expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
      });
    });
  });

  describe('Token exists - valid authentication', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'valid-token');
      // Set role cookie for access checks
      document.cookie = 'role=USER; path=/';
      document.cookie = 'customerId=cust-001; path=/';
    });

    it('should render protected content for authenticated USER with no role restriction', async () => {
      // Mock fetchData to call success callback
      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute();

      await waitFor(() => {
        expect(screen.getByTestId('protected-content')).toBeInTheDocument();
      });
    });

    it('should call auth/check-token endpoint to verify token', async () => {
      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute();

      expect(fetchData).toHaveBeenCalledWith(
        'auth/check-token',
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  describe('Token exists - role-based access control', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'valid-token');
    });

    it('should deny access when ADMIN role is required but user has USER role', async () => {
      document.cookie = 'role=USER; path=/';

      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute({ roles: ['ADMIN'] });

      await waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Access Denied');
      });
      expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
    });

    it('should grant access when ADMIN role is required and user has ADMIN role', async () => {
      document.cookie = 'role=ADMIN; path=/';

      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute({ roles: ['ADMIN'] });

      await waitFor(() => {
        expect(screen.getByTestId('protected-content')).toBeInTheDocument();
      });
    });

    it('should deny access when role cookie is undefined', async () => {
      // Clear all cookies including role
      document.cookie.split(';').forEach(c => {
        document.cookie = c.replace(/^ +/, '').replace(/=.*/, '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/');
      });

      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute();

      await waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Access Denied');
      });
    });

    it('should show Access Denied error page when role check fails', async () => {
      document.cookie = 'role=USER; path=/';

      fetchData.mockImplementation((path, successCb) => {
        successCb({ valid: true });
      });

      renderProtectedRoute({ roles: ['ADMIN'] });

      await waitFor(() => {
        expect(screen.getByTestId('route-load-error')).toBeInTheDocument();
      });
    });
  });

  describe('Token exists - API call fails', () => {
    beforeEach(() => {
      localStorage.setItem('token', 'expired-token');
      document.cookie = 'role=USER; path=/';
    });

    it('should deny access when token validation API call fails', async () => {
      fetchData.mockImplementation((path, successCb, failureCb) => {
        failureCb('Token expired');
      });

      renderProtectedRoute();

      await waitFor(() => {
        expect(showToast).toHaveBeenCalledWith('Please login first');
        expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
      });
    });

    it('should show error page when token validation fails', async () => {
      fetchData.mockImplementation((path, successCb, failureCb) => {
        failureCb('Unauthorized');
      });

      renderProtectedRoute();

      await waitFor(() => {
        expect(screen.getByTestId('route-load-error')).toBeInTheDocument();
      });
    });
  });

  describe('Loading state', () => {
    it('should show loader while checking authentication', () => {
      localStorage.setItem('token', 'valid-token');
      // Don't resolve fetchData - keep it pending
      fetchData.mockImplementation(() => {
        // Never calls success or failure callback
      });

      renderProtectedRoute();

      expect(screen.getByTestId('app-loader')).toBeInTheDocument();
      expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
    });
  });
});
