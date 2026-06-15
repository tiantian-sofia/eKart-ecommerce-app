import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

vi.mock('axios', () => {
  const instance = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    defaults: { withCredentials: false, proxy: {} },
  };
  return { default: instance };
});

vi.mock('./commonConstants', () => ({
  BASE_APP_JSON_URL: 'http://localhost/json/',
  JSON_EXTENSION: '.json',
}));

const API_URL = 'http://api.example.com';

describe('DataFetcher', () => {
  let successFn, failureFn;

  beforeEach(() => {
    vi.resetAllMocks();
    successFn = vi.fn();
    failureFn = vi.fn();
    import.meta.env.VITE_API_URL = API_URL;
    import.meta.env.VITE_FETCH_API_DATA = '';
  });

  // ─── fetchData routing ────────────────────────────────────────────

  describe('fetchData - routing', () => {
    it('routes to local JSON when VITE_FETCH_API_DATA is falsy', async () => {
      import.meta.env.VITE_FETCH_API_DATA = '';
      axios.get.mockResolvedValue({ data: [1, 2, 3] });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('products', successFn, failureFn);

      expect(axios.get).toHaveBeenCalledWith('http://localhost/json/products.json');
    });

    it('routes to fetchApiData when VITE_FETCH_API_DATA is truthy and no arrayName', async () => {
      import.meta.env.VITE_FETCH_API_DATA = 'true';
      axios.get.mockResolvedValue({ data: { id: 1 } });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/products', successFn, failureFn);

      expect(axios.get).toHaveBeenCalledWith(API_URL + '/products');
    });

    it('routes to fetchMultipleApiData when VITE_FETCH_API_DATA is truthy and arrayName given', async () => {
      import.meta.env.VITE_FETCH_API_DATA = 'true';
      axios.get.mockResolvedValue({
        data: { _embedded: { products: [{ id: 1 }] } },
      });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/products', successFn, failureFn, 'products');

      expect(axios.get).toHaveBeenCalledWith(API_URL + '/products');
      expect(successFn).toHaveBeenCalledWith([{ id: 1 }]);
    });
  });

  // ─── fetchApiData (via fetchData) ─────────────────────────────────

  describe('fetchApiData (via fetchData)', () => {
    beforeEach(() => {
      import.meta.env.VITE_FETCH_API_DATA = 'true';
    });

    it('calls successFunction with response.data when data exists', async () => {
      axios.get.mockResolvedValue({ data: { name: 'item' } });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn);

      expect(successFn).toHaveBeenCalledWith({ name: 'item' });
      expect(failureFn).not.toHaveBeenCalled();
    });

    it('calls successFunction with full response when response.data is falsy', async () => {
      const response = { data: null, status: 200 };
      axios.get.mockResolvedValue(response);

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn);

      // When response.data is null/falsy, it passes the full response object
      expect(successFn).toHaveBeenCalledWith(response);
    });

    it('returns true on success', async () => {
      axios.get.mockResolvedValue({ data: { id: 1 } });

      const { fetchData } = await import('./DataFetcher.js');
      const result = await fetchData('/items', successFn, failureFn);

      expect(result).toBe(true);
    });

    it('calls failureFunction with error message on error', async () => {
      axios.get.mockRejectedValue(new Error('Network Error'));

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn);

      expect(failureFn).toHaveBeenCalledWith('Network Error');
      expect(successFn).not.toHaveBeenCalled();
    });

    it('returns false on error', async () => {
      axios.get.mockRejectedValue(new Error('fail'));

      const { fetchData } = await import('./DataFetcher.js');
      const result = await fetchData('/items', successFn, failureFn);

      expect(result).toBe(false);
    });
  });

  // ─── fetchMultipleApiData (via fetchData) ─────────────────────────

  describe('fetchMultipleApiData (via fetchData)', () => {
    beforeEach(() => {
      import.meta.env.VITE_FETCH_API_DATA = 'true';
    });

    it('extracts _embedded[arrayName] from response on success', async () => {
      const items = [{ id: 1 }, { id: 2 }];
      axios.get.mockResolvedValue({
        data: { _embedded: { items } },
      });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn, 'items');

      expect(successFn).toHaveBeenCalledWith(items);
    });

    it('passes empty array when _embedded is missing from response', async () => {
      axios.get.mockResolvedValue({ data: { total: 0 } });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn, 'items');

      expect(successFn).toHaveBeenCalledWith([]);
    });

    it('returns true on success', async () => {
      axios.get.mockResolvedValue({
        data: { _embedded: { items: [] } },
      });

      const { fetchData } = await import('./DataFetcher.js');
      const result = await fetchData('/items', successFn, failureFn, 'items');

      expect(result).toBe(true);
    });

    it('calls failureFunction on non-JWT network error', async () => {
      const err = new Error('Network Error');
      err.code = 'ERR_NETWORK';
      axios.get.mockRejectedValue(err);

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn, 'items');

      expect(failureFn).toHaveBeenCalledWith('Network Error');
    });

    it('calls failureFunction on generic (non-JWT, non-network) error', async () => {
      const err = new Error('Server Error');
      err.code = 'ERR_BAD_REQUEST';
      err.response = { status: 500, data: { message: 'Internal error' } };
      axios.get.mockRejectedValue(err);

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn, 'items');

      expect(failureFn).toHaveBeenCalledWith('Server Error');
    });

    // ─── BUG: Recursive call on JWT/Unauthorized errors ───────────

    it('BUG: recursively retries on JWT error without termination condition', async () => {
      // The JWT error path calls fetchMultipleApiData recursively with no
      // max-retry limit. We simulate this by having the first 3 calls fail
      // with JWT error and the 4th succeed, proving the recursion happens.
      let callCount = 0;
      axios.get.mockImplementation(() => {
        callCount++;
        if (callCount <= 3) {
          const err = new Error('Unauthorized');
          err.code = 'ERR_BAD_RESPONSE';
          err.response = {
            status: 401,
            data: { message: 'JWT token expired' },
            message: 'Unauthorized',
          };
          return Promise.reject(err);
        }
        return Promise.resolve({
          data: { _embedded: { items: [{ id: 1 }] } },
        });
      });

      const { fetchData } = await import('./DataFetcher.js');
      await fetchData('/items', successFn, failureFn, 'items');

      // Wait for all recursive async calls to settle
      await new Promise((r) => setTimeout(r, 100));

      // BUG EXPOSED: axios.get is called 4 times (3 retries + 1 success)
      // proving unbounded recursion — there's no retry limit
      expect(axios.get).toHaveBeenCalledTimes(4);

      // The success callback IS eventually called from the deepest recursive call
      expect(successFn).toHaveBeenCalledWith([{ id: 1 }]);
    });

    it('BUG: returns undefined on JWT error branch (missing return statement)', async () => {
      let callCount = 0;
      axios.get.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          const err = new Error('Unauthorized');
          err.code = 'ERR_BAD_RESPONSE';
          err.response = {
            status: 401,
            data: { message: 'JWT token expired' },
          };
          return Promise.reject(err);
        }
        return Promise.resolve({
          data: { _embedded: { items: [{ id: 1 }] } },
        });
      });

      const { fetchData } = await import('./DataFetcher.js');
      const result = await fetchData('/items', successFn, failureFn, 'items');

      // BUG EXPOSED: The recursive call on line 47 has neither `return` nor
      // `await`, so the original caller gets `undefined` instead of true/false
      expect(result).toBeUndefined();
    });

    it('BUG: recursive branch does not await — detached promises on persistent JWT errors', async () => {
      // When every call fails with JWT error, each rejection spawns a new
      // detached async call. We cap at 5 to avoid runaway recursion in tests.
      let callCount = 0;
      axios.get.mockImplementation(() => {
        callCount++;
        if (callCount <= 5) {
          const err = new Error('Unauthorized');
          err.code = 'ERR_BAD_RESPONSE';
          err.response = {
            status: 401,
            data: { message: 'JWT token expired' },
          };
          return Promise.reject(err);
        }
        // After 5 JWT failures, break the chain with a network error
        const err = new Error('Network Error');
        err.code = 'ERR_NETWORK';
        return Promise.reject(err);
      });

      const { fetchData } = await import('./DataFetcher.js');
      const result = await fetchData('/items', successFn, failureFn, 'items');

      await new Promise((r) => setTimeout(r, 200));

      // BUG EXPOSED: Multiple detached promises spawned — 5 JWT retries
      // plus the 6th that finally hits the else branch
      expect(callCount).toBe(6);

      // The original call returned undefined (detached recursion)
      expect(result).toBeUndefined();

      // failureFunction only called once — from the deepest call that got ERR_NETWORK
      expect(failureFn).toHaveBeenCalledTimes(1);
    });
  });

  // ─── fetchLocalData ───────────────────────────────────────────────

  describe('fetchLocalData', () => {
    it('constructs URL from BASE_APP_JSON_URL + path + .json extension', async () => {
      axios.get.mockResolvedValue({ data: [1, 2, 3] });

      const { fetchLocalData } = await import('./DataFetcher.js');
      await fetchLocalData('products', successFn, failureFn);

      expect(axios.get).toHaveBeenCalledWith('http://localhost/json/products.json');
    });

    it('calls successFunction with response.data', async () => {
      const data = [{ id: 1 }, { id: 2 }];
      axios.get.mockResolvedValue({ data });

      const { fetchLocalData } = await import('./DataFetcher.js');
      await fetchLocalData('products', successFn, failureFn);

      expect(successFn).toHaveBeenCalledWith(data);
    });

    it('returns true on success', async () => {
      axios.get.mockResolvedValue({ data: [] });

      const { fetchLocalData } = await import('./DataFetcher.js');
      const result = await fetchLocalData('products', successFn, failureFn);

      expect(result).toBe(true);
    });

    it('calls failureFunction with error message on error', async () => {
      axios.get.mockRejectedValue(new Error('404 Not Found'));

      const { fetchLocalData } = await import('./DataFetcher.js');
      await fetchLocalData('missing', successFn, failureFn);

      expect(failureFn).toHaveBeenCalledWith('404 Not Found');
      expect(successFn).not.toHaveBeenCalled();
    });

    it('returns false on error', async () => {
      axios.get.mockRejectedValue(new Error('fail'));

      const { fetchLocalData } = await import('./DataFetcher.js');
      const result = await fetchLocalData('missing', successFn, failureFn);

      expect(result).toBe(false);
    });
  });

  // ─── deleteData ───────────────────────────────────────────────────

  describe('deleteData', () => {
    it('sends DELETE to correct URL', async () => {
      axios.delete.mockResolvedValue({ data: { success: true } });

      const { deleteData } = await import('./DataFetcher.js');
      await deleteData('/items/1', successFn, failureFn);

      expect(axios.delete).toHaveBeenCalledWith(API_URL + '/items/1');
    });

    it('calls successFunction with response.data on success', async () => {
      axios.delete.mockResolvedValue({ data: { deleted: true } });

      const { deleteData } = await import('./DataFetcher.js');
      await deleteData('/items/1', successFn, failureFn);

      expect(successFn).toHaveBeenCalledWith({ deleted: true });
    });

    it('calls failureFunction with error message on error', async () => {
      axios.delete.mockRejectedValue(new Error('Forbidden'));

      const { deleteData } = await import('./DataFetcher.js');
      await deleteData('/items/1', successFn, failureFn);

      expect(failureFn).toHaveBeenCalledWith('Forbidden');
    });

    it('BUG: returns undefined instead of boolean (return inside .then/.catch is swallowed)', async () => {
      axios.delete.mockResolvedValue({ data: { ok: true } });

      const { deleteData } = await import('./DataFetcher.js');
      const result = await deleteData('/items/1', successFn, failureFn);

      // BUG EXPOSED: The `return true` on line 72 returns from the .then()
      // callback, not from the async function. The async function returns undefined.
      expect(result).toBeUndefined();
    });

    it('BUG: returns undefined on error too (same .catch return issue)', async () => {
      axios.delete.mockRejectedValue(new Error('fail'));

      const { deleteData } = await import('./DataFetcher.js');
      const result = await deleteData('/items/1', successFn, failureFn);

      expect(result).toBeUndefined();
    });
  });

  // ─── updateData ───────────────────────────────────────────────────

  describe('updateData', () => {
    const payload = { name: 'Updated Item' };

    it('sends PUT to correct URL with data', async () => {
      axios.put.mockResolvedValue({ data: { id: 1, ...payload } });

      const { updateData } = await import('./DataFetcher.js');
      await updateData('/items/1', payload, successFn, failureFn);

      expect(axios.put).toHaveBeenCalledWith(API_URL + '/items/1', payload);
    });

    it('calls successFunction with response.data on success', async () => {
      const responseData = { id: 1, name: 'Updated Item' };
      axios.put.mockResolvedValue({ data: responseData });

      const { updateData } = await import('./DataFetcher.js');
      await updateData('/items/1', payload, successFn, failureFn);

      expect(successFn).toHaveBeenCalledWith(responseData);
    });

    it('calls failureFunction with error message on error', async () => {
      axios.put.mockRejectedValue(new Error('Validation Error'));

      const { updateData } = await import('./DataFetcher.js');
      await updateData('/items/1', payload, successFn, failureFn);

      expect(failureFn).toHaveBeenCalledWith('Validation Error');
    });

    it('BUG: returns undefined instead of boolean (return inside .then/.catch is swallowed)', async () => {
      axios.put.mockResolvedValue({ data: { ok: true } });

      const { updateData } = await import('./DataFetcher.js');
      const result = await updateData('/items/1', payload, successFn, failureFn);

      expect(result).toBeUndefined();
    });
  });

  // ─── postData ─────────────────────────────────────────────────────

  describe('postData', () => {
    const payload = { name: 'New Item', price: 99 };

    it('sends POST to correct URL with data', async () => {
      axios.post.mockResolvedValue({ data: { id: 2, ...payload } });

      const { postData } = await import('./DataFetcher.js');
      await postData('/items', payload, successFn, failureFn);

      expect(axios.post).toHaveBeenCalledWith(API_URL + '/items', payload);
    });

    it('calls successFunction with response.data on success', async () => {
      const responseData = { id: 2, name: 'New Item', price: 99 };
      axios.post.mockResolvedValue({ data: responseData });

      const { postData } = await import('./DataFetcher.js');
      await postData('/items', payload, successFn, failureFn);

      expect(successFn).toHaveBeenCalledWith(responseData);
    });

    it('calls failureFunction with error message on error', async () => {
      axios.post.mockRejectedValue(new Error('Bad Request'));

      const { postData } = await import('./DataFetcher.js');
      await postData('/items', payload, successFn, failureFn);

      expect(failureFn).toHaveBeenCalledWith('Bad Request');
    });

    it('BUG: returns undefined instead of boolean (return inside .then/.catch is swallowed)', async () => {
      axios.post.mockResolvedValue({ data: { id: 2 } });

      const { postData } = await import('./DataFetcher.js');
      const result = await postData('/items', payload, successFn, failureFn);

      expect(result).toBeUndefined();
    });
  });
});
