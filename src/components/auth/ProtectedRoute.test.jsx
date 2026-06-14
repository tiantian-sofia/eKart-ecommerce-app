import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

let mockCookies = {};
vi.mock('react-cookie', () => ({
  useCookies: () => [mockCookies]
}));

let mockFetchDataCallback;
vi.mock('../../util/DataFetcher', () => ({
  default: vi.fn((path, onSuccess, onFailure) => {
    if (mockFetchDataCallback === 'success') {
      onSuccess(true);
    } else {
      onFailure('Token invalid');
    }
  })
}));

vi.mock('../../util/appUtil', () => ({
  showToast: vi.fn()
}));

import { showToast } from '../../util/appUtil';
import fetchData from '../../util/DataFetcher';

describe('ProtectedRoute', () => {
  beforeEach(() => {
    localStorage.clear();
    mockCookies = {};
    mockNavigate.mockClear();
    vi.mocked(showToast).mockClear();
    vi.mocked(fetchData).mockClear();
    mockFetchDataCallback = 'success';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderProtectedRoute = (props = {}) => {
    return render(
      <MemoryRouter>
        <ProtectedRoute {...props}>
          <div data-testid="protected-content">Secret Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );
  };

  it('redirects to /auth when no token in localStorage', async () => {
    renderProtectedRoute();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/auth');
    });
    expect(showToast).toHaveBeenCalledWith('Please login first');
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('renders children when token is valid and user has role', async () => {
    localStorage.setItem('token', 'valid-jwt-token');
    mockCookies = { role: 'USER' };
    mockFetchDataCallback = 'success';

    renderProtectedRoute();

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
    expect(screen.getByText('Secret Content')).toBeInTheDocument();
  });

  it('denies access when token is valid but user lacks required role', async () => {
    localStorage.setItem('token', 'valid-jwt-token');
    mockCookies = { role: 'USER' };
    mockFetchDataCallback = 'success';

    renderProtectedRoute({ roles: ['ADMIN'] });

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Access Denied');
    });
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('allows access when user has the required ADMIN role', async () => {
    localStorage.setItem('token', 'valid-jwt-token');
    mockCookies = { role: 'ADMIN' };
    mockFetchDataCallback = 'success';

    renderProtectedRoute({ roles: ['ADMIN'] });

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
  });

  it('denies access when token validation fails (expired/invalid)', async () => {
    localStorage.setItem('token', 'expired-token');
    mockCookies = { role: 'USER' };
    mockFetchDataCallback = 'failure';

    renderProtectedRoute();

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Please login first');
    });
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('calls the check-token endpoint to validate', async () => {
    localStorage.setItem('token', 'any-token');
    mockCookies = { role: 'USER' };
    mockFetchDataCallback = 'success';

    renderProtectedRoute();

    await waitFor(() => {
      expect(fetchData).toHaveBeenCalledWith(
        'auth/check-token',
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  it('denies access when role cookie is missing', async () => {
    localStorage.setItem('token', 'valid-jwt-token');
    mockCookies = {}; // no role cookie
    mockFetchDataCallback = 'success';

    renderProtectedRoute();

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Access Denied');
    });
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('allows access when user role is in the multi-role list', async () => {
    localStorage.setItem('token', 'valid-jwt-token');
    mockCookies = { role: 'USER' };
    mockFetchDataCallback = 'success';

    renderProtectedRoute({ roles: ['USER', 'ADMIN'] });

    await waitFor(() => {
      expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    });
  });

  it('does not call check-token when no token in localStorage', async () => {
    renderProtectedRoute();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/auth');
    });
    expect(fetchData).not.toHaveBeenCalled();
  });
});
