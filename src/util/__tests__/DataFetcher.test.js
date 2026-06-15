import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';

// ---------------------------------------------------------------------------
// Suppress expected unhandled rejections from fire-and-forget recursive calls
// in fetchMultipleApiData.  When the background recursion chain outlives a
// test, afterEach may have already called vi.unstubAllEnvs(), leaving
// import.meta.env.VITE_API_URL undefined — which causes a TypeError on the
// next background `.concat(path)`.  This is itself evidence of the bug
// (unbounded, untracked recursion), so we swallow the noise here.
// ---------------------------------------------------------------------------
process.on('unhandledRejection', (reason) => {
  if (reason instanceof TypeError && /concat/i.test(reason.message)) return;
  throw reason;
});

// ---------------------------------------------------------------------------
// Mock axios — DataFetcher uses the default import: axios.get/post/put/delete
// and also touches axios.defaults at module-load time.
// ---------------------------------------------------------------------------
vi.mock('axios', () => {
  const mockAxios = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    defaults: { withCredentials: false, proxy: {} },
  };
  return { default: mockAxios };
});

// ---------------------------------------------------------------------------
// Stub Vite env vars that DataFetcher reads via import.meta.env
// ---------------------------------------------------------------------------
const API_URL = 'http://api.test.com';

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', API_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Import AFTER mocks & env stubs are in place
// ---------------------------------------------------------------------------
const {
  fetchData,
  fetchLocalData,
  deleteData,
  updateData,
  postData,
} = await import('../DataFetcher');

// ===========================================================================
// Helpers
// ===========================================================================
const noop = vi.fn();

// ===========================================================================
// fetchData — routing logic
// ===========================================================================
describe('fetchData', () => {
  it('routes to local JSON when VITE_FETCH_API_DATA is falsy', async () => {
    vi.stubEnv('VITE_FETCH_API_DATA', '');
    axios.get.mockResolvedValueOnce({ data: { items: [1, 2] } });

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/products', success, failure);

    // fetchLocalData builds URL as BASE_APP_JSON_URL + path + .json
    expect(axios.get).toHaveBeenCalledOnce();
    const calledUrl = axios.get.mock.calls[0][0];
    expect(calledUrl).toMatch(/\/json\/.*products.*\.json$/);
    expect(success).toHaveBeenCalledWith({ items: [1, 2] });
    expect(failure).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('routes to API (single) when VITE_FETCH_API_DATA is truthy and no arrayName', async () => {
    vi.stubEnv('VITE_FETCH_API_DATA', 'true');
    axios.get.mockResolvedValueOnce({ data: { id: 1, name: 'Widget' } });

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/products/1', success, failure);

    const calledUrl = axios.get.mock.calls[0][0];
    expect(calledUrl).toBe(`${API_URL}/products/1`);
    expect(success).toHaveBeenCalledWith({ id: 1, name: 'Widget' });
    expect(failure).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('routes to API (multiple) when VITE_FETCH_API_DATA is truthy and arrayName given', async () => {
    vi.stubEnv('VITE_FETCH_API_DATA', 'true');
    axios.get.mockResolvedValueOnce({
      data: { _embedded: { products: [{ id: 1 }, { id: 2 }] } },
    });

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/products', success, failure, 'products');

    const calledUrl = axios.get.mock.calls[0][0];
    expect(calledUrl).toBe(`${API_URL}/products`);
    expect(success).toHaveBeenCalledWith([{ id: 1 }, { id: 2 }]);
    expect(result).toBe(true);
  });
});

// ===========================================================================
// fetchApiData (tested through fetchData without arrayName)
// ===========================================================================
describe('fetchApiData (via fetchData, no arrayName)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_FETCH_API_DATA', 'true');
  });

  it('passes response.data to successFunction when data exists', async () => {
    const payload = { user: 'Alice' };
    axios.get.mockResolvedValueOnce({ data: payload });

    const success = vi.fn();
    await fetchData('/me', success, noop);

    expect(success).toHaveBeenCalledWith(payload);
  });

  it('passes the full response to successFunction when response.data is falsy', async () => {
    const response = { status: 204 }; // no .data
    axios.get.mockResolvedValueOnce(response);

    const success = vi.fn();
    await fetchData('/me', success, noop);

    // response.data is undefined → falls through to the ternary's else branch
    expect(success).toHaveBeenCalledWith(response);
  });

  it('returns true on success', async () => {
    axios.get.mockResolvedValueOnce({ data: {} });
    const result = await fetchData('/x', noop, noop);
    expect(result).toBe(true);
  });

  it('calls failureFunction with error message on network failure', async () => {
    axios.get.mockRejectedValueOnce(new Error('Network Error'));

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/x', success, failure);

    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledWith('Network Error');
    expect(result).toBe(false);
  });
});

// ===========================================================================
// fetchMultipleApiData (tested through fetchData with arrayName)
// ===========================================================================
describe('fetchMultipleApiData (via fetchData, with arrayName)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_FETCH_API_DATA', 'true');
  });

  it('extracts _embedded[arrayName] on success', async () => {
    const items = [{ id: 1 }, { id: 2 }];
    axios.get.mockResolvedValueOnce({
      data: { _embedded: { items } },
    });

    const success = vi.fn();
    await fetchData('/items', success, noop, 'items');

    expect(success).toHaveBeenCalledWith(items);
  });

  it('returns empty array when response.data has no _embedded', async () => {
    axios.get.mockResolvedValueOnce({ data: {} });

    const success = vi.fn();
    await fetchData('/items', success, noop, 'items');

    expect(success).toHaveBeenCalledWith([]);
  });

  it('returns true on success', async () => {
    axios.get.mockResolvedValueOnce({
      data: { _embedded: { items: [] } },
    });
    const result = await fetchData('/items', noop, noop, 'items');
    expect(result).toBe(true);
  });

  it('calls failureFunction for generic (non-JWT, non-network) errors', async () => {
    const err = new Error('Server Error');
    err.code = 'ERR_BAD_RESPONSE';
    err.response = { status: 500, data: { message: 'Internal Server Error' }, message: 'Internal Server Error' };
    axios.get.mockRejectedValueOnce(err);

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/items', success, failure, 'items');

    expect(failure).toHaveBeenCalledWith('Server Error');
    expect(success).not.toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it('calls failureFunction for ERR_NETWORK errors without recursion', async () => {
    const err = new Error('Network Error');
    err.code = 'ERR_NETWORK';
    axios.get.mockRejectedValueOnce(err);

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchData('/items', success, failure, 'items');

    expect(failure).toHaveBeenCalledWith('Network Error');
    expect(axios.get).toHaveBeenCalledTimes(1); // no retry
    expect(result).toBe(false);
  });

  // -----------------------------------------------------------------------
  // BUG: recursive retry on JWT / Unauthorized errors
  //
  // Line 47 of DataFetcher.js:
  //   fetchMultipleApiData(path, successFunction, failureFunction, arrayName);
  //
  // Problems:
  // 1. Missing `return` AND missing `await` — the recursive call is
  //    fire-and-forget: its result is discarded AND it runs as an
  //    untracked background promise.
  // 2. No retry limit — a persistent auth error spawns an unbounded
  //    chain of background async calls.
  // -----------------------------------------------------------------------

  describe('JWT/Unauthorized error — recursive retry bug', () => {
    // Helper: the recursive call is fire-and-forget, so we must flush the
    // microtask queue before inspecting side-effects (successFunction calls).
    const flushMicrotasks = () => new Promise(r => setTimeout(r, 50));

    it('fires a recursive call when error message contains "JWT" but discards the result', async () => {
      const jwtError = new Error('Request failed with status code 401');
      jwtError.response = {
        status: 401,
        data: { message: 'Invalid JWT token' },
      };

      // First call → JWT error; second call (recursive) → success
      axios.get
        .mockRejectedValueOnce(jwtError)
        .mockResolvedValueOnce({
          data: { _embedded: { orders: [{ id: 99 }] } },
        });

      const success = vi.fn();
      const failure = vi.fn();

      const result = await fetchData('/orders', success, failure, 'orders');

      // BUG #1: outer function returns `undefined` immediately because the
      // recursive call is neither `await`ed nor `return`ed.
      expect(result).toBeUndefined();

      // Wait for the fire-and-forget recursive call to settle
      await flushMicrotasks();

      // BUG #2: Two API calls were made (original + recursive retry)
      expect(axios.get).toHaveBeenCalledTimes(2);

      // BUG #3: the recursive call succeeded and invoked successFunction,
      // but the caller already received `undefined` — the result is lost.
      expect(success).toHaveBeenCalledWith([{ id: 99 }]);
    });

    it('fires a recursive call when response.message is "Unauthorized"', async () => {
      const unauthError = new Error('Request failed with status code 401');
      unauthError.response = {
        status: 401,
        message: 'Unauthorized',
        data: {},
      };

      axios.get
        .mockRejectedValueOnce(unauthError)
        .mockResolvedValueOnce({
          data: { _embedded: { items: [] } },
        });

      const success = vi.fn();
      const result = await fetchData('/items', success, noop, 'items');

      expect(result).toBeUndefined(); // BUG: should be true

      await flushMicrotasks();
      expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it('recurses without bound when auth keeps failing (no retry limit)', async () => {
      const jwtError = new Error('Request failed with status code 401');
      jwtError.response = {
        status: 401,
        data: { message: 'Token expired JWT' },
      };

      // Every call fails with JWT error — cap at 5 to avoid real infinite loop
      let callCount = 0;
      axios.get.mockImplementation(() => {
        callCount++;
        if (callCount >= 5) {
          // Force stop: return a non-JWT error to break the recursion
          const stopErr = new Error('Stopped');
          stopErr.code = 'ERR_NETWORK';
          return Promise.reject(stopErr);
        }
        return Promise.reject(jwtError);
      });

      const success = vi.fn();
      const failure = vi.fn();

      await fetchData('/items', success, failure, 'items');

      // Wait for the chain of fire-and-forget recursive calls to settle
      await flushMicrotasks();

      // BUG: The function kept retrying (we forced it to stop at 5).
      // A well-behaved implementation should have a retry limit (e.g. 2-3).
      expect(callCount).toBeGreaterThanOrEqual(5);
    });
  });
});

// ===========================================================================
// fetchLocalData
// ===========================================================================
describe('fetchLocalData', () => {
  it('builds URL from BASE_APP_JSON_URL + path + .json and calls successFunction', async () => {
    const payload = [{ name: 'Laptop' }];
    axios.get.mockResolvedValueOnce({ data: payload });

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchLocalData('categories', success, failure);

    const calledUrl = axios.get.mock.calls[0][0];
    expect(calledUrl).toMatch(/\/json\/categories\.json$/);
    expect(success).toHaveBeenCalledWith(payload);
    expect(failure).not.toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('calls failureFunction with error message on failure', async () => {
    axios.get.mockRejectedValueOnce(new Error('404 Not Found'));

    const success = vi.fn();
    const failure = vi.fn();
    const result = await fetchLocalData('missing', success, failure);

    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledWith('404 Not Found');
    expect(result).toBe(false);
  });
});

// ===========================================================================
// deleteData
// ===========================================================================
describe('deleteData', () => {
  it('calls successFunction with response.data on success', async () => {
    axios.delete.mockResolvedValueOnce({ data: { deleted: true } });

    const success = vi.fn();
    const failure = vi.fn();
    await deleteData('/products/1', success, failure);

    const calledUrl = axios.delete.mock.calls[0][0];
    expect(calledUrl).toBe(`${API_URL}/products/1`);
    expect(success).toHaveBeenCalledWith({ deleted: true });
    expect(failure).not.toHaveBeenCalled();
  });

  it('calls failureFunction with error message on failure', async () => {
    axios.delete.mockRejectedValueOnce(new Error('Request failed'));

    const success = vi.fn();
    const failure = vi.fn();
    await deleteData('/products/1', success, failure);

    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledWith('Request failed');
  });

  // -----------------------------------------------------------------------
  // BUG: deleteData, updateData, and postData all use:
  //   await axios.xxx().then(... return true).catch(... return false);
  //
  // The `return true/false` inside .then/.catch resolves the awaited
  // promise to true/false, but the outer async function never returns
  // that value. It implicitly returns `undefined`.
  //
  // Correct pattern: `return await axios.xxx()...` or
  // `return axios.xxx().then(...).catch(...)`.
  // -----------------------------------------------------------------------

  it('BUG: always returns undefined instead of true/false', async () => {
    axios.delete.mockResolvedValueOnce({ data: { ok: true } });

    const result = await deleteData('/products/1', noop, noop);

    // Should be `true` on success, but the function doesn't return the
    // awaited value, so we get `undefined`.
    expect(result).toBeUndefined();
  });

  it('BUG: returns undefined even on failure (should be false)', async () => {
    axios.delete.mockRejectedValueOnce(new Error('Fail'));

    const result = await deleteData('/products/1', noop, noop);

    // Should be `false`, but again `undefined`.
    expect(result).toBeUndefined();
  });
});

// ===========================================================================
// updateData
// ===========================================================================
describe('updateData', () => {
  it('sends PUT request with data and calls successFunction', async () => {
    const body = { name: 'Updated Widget' };
    axios.put.mockResolvedValueOnce({ data: { id: 1, ...body } });

    const success = vi.fn();
    const failure = vi.fn();
    await updateData('/products/1', body, success, failure);

    expect(axios.put).toHaveBeenCalledWith(`${API_URL}/products/1`, body);
    expect(success).toHaveBeenCalledWith({ id: 1, ...body });
    expect(failure).not.toHaveBeenCalled();
  });

  it('calls failureFunction on error', async () => {
    axios.put.mockRejectedValueOnce(new Error('Validation failed'));

    const success = vi.fn();
    const failure = vi.fn();
    await updateData('/products/1', {}, success, failure);

    expect(failure).toHaveBeenCalledWith('Validation failed');
    expect(success).not.toHaveBeenCalled();
  });

  it('BUG: always returns undefined instead of true/false', async () => {
    axios.put.mockResolvedValueOnce({ data: {} });
    const result = await updateData('/x', {}, noop, noop);
    expect(result).toBeUndefined();
  });
});

// ===========================================================================
// postData
// ===========================================================================
describe('postData', () => {
  it('sends POST request with data and calls successFunction', async () => {
    const body = { name: 'New Widget', price: 9.99 };
    axios.post.mockResolvedValueOnce({ data: { id: 42, ...body } });

    const success = vi.fn();
    const failure = vi.fn();
    await postData('/products', body, success, failure);

    expect(axios.post).toHaveBeenCalledWith(`${API_URL}/products`, body);
    expect(success).toHaveBeenCalledWith({ id: 42, ...body });
    expect(failure).not.toHaveBeenCalled();
  });

  it('calls failureFunction on error', async () => {
    axios.post.mockRejectedValueOnce(new Error('Duplicate entry'));

    const success = vi.fn();
    const failure = vi.fn();
    await postData('/products', {}, success, failure);

    expect(failure).toHaveBeenCalledWith('Duplicate entry');
    expect(success).not.toHaveBeenCalled();
  });

  it('BUG: always returns undefined instead of true/false', async () => {
    axios.post.mockResolvedValueOnce({ data: {} });
    const result = await postData('/x', {}, noop, noop);
    expect(result).toBeUndefined();
  });
});
