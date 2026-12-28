import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { resolve } from 'node:path';
import type { DesktopApi, DriveConnection } from '@musubi/contracts';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('', { pretendToBeVisual: true, url: 'http://localhost' });
for (const [name, value] of Object.entries({
  window: dom.window,
  self: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  MutationObserver: dom.window.MutationObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

const { act, cleanup, renderHook } = await import('@testing-library/react');
const rendererRoot = resolve(process.cwd(), 'src/renderer/src');
const vite = await createServer({
  configFile: false,
  root: process.cwd(),
  resolve: { alias: { '@': rendererRoot } },
  server: { middlewareMode: true },
  appType: 'custom',
});

const { createMockDesktopApi, mockController } = await vite.ssrLoadModule(
  '/src/renderer/src/services/mock/mockDesktopApi.ts',
);
const mockApi = createMockDesktopApi();
dom.window.musubi = mockApi;
const { apiMode, desktopApi } = await vite.ssrLoadModule(
  '/src/renderer/src/services/desktopApi.ts',
);
const { useGoogleDriveConnection } = await vite.ssrLoadModule(
  '/src/renderer/src/hooks/useGoogleDriveConnection.ts',
);

afterEach(cleanup);
after(async () => {
  await vite.close();
  dom.window.close();
});

test('renderer API selects the typed bridge and supports Google connection actions', async () => {
  assert.equal(apiMode, 'real');
  mockController.setScenario('first-run');

  assert.deepEqual(await desktopApi.getGoogleDriveConnection(), {
    state: 'disconnected',
    lastCheckedAt: null,
  });

  const connectionAttempt = desktopApi.connectGoogleDrive();
  assert.deepEqual(await desktopApi.getGoogleDriveConnection(), {
    state: 'connecting',
    lastCheckedAt: null,
  });
  await assert.rejects(desktopApi.connectGoogleDrive(), /already in progress/);

  assert.deepEqual(await desktopApi.cancelGoogleDriveAuthorization(), {
    state: 'disconnected',
    lastCheckedAt: null,
  });
  assert.deepEqual(await connectionAttempt, {
    state: 'disconnected',
    lastCheckedAt: null,
  });

  assert.equal((await desktopApi.connectGoogleDrive()).state, 'connected');
  assert.deepEqual(await desktopApi.disconnectGoogleDrive(), {
    state: 'disconnected',
    lastCheckedAt: null,
  });
});

async function withApiOverride(
  method: 'connectGoogleDrive' | 'cancelGoogleDriveAuthorization' | 'disconnectGoogleDrive',
  replacement: DesktopApi['connectGoogleDrive'],
  run: () => Promise<void>,
): Promise<void> {
  const original = desktopApi[method];
  desktopApi[method] = replacement;
  try {
    await run();
  } finally {
    desktopApi[method] = original;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const disconnected: DriveConnection = { state: 'disconnected', lastCheckedAt: null };
const connected: DriveConnection = { state: 'connected', lastCheckedAt: '2026-01-01T00:00:00.000Z' };

function renderConnectionHook(
  initialConnection: DriveConnection,
  refreshDashboard: () => Promise<void>,
) {
  return renderHook(() => useGoogleDriveConnection({ initialConnection, refreshDashboard }));
}

test('hook prevents duplicate connect requests and refreshes after connect', async () => {
  let connectCount = 0;
  let refreshCount = 0;
  const connectResult = deferred<DriveConnection>();

  await withApiOverride('connectGoogleDrive', () => {
    connectCount += 1;
    return connectResult.promise;
  }, async () => {
    const { result } = renderConnectionHook(disconnected, async () => { refreshCount += 1; });
    let connecting!: Promise<void>;
    act(() => {
      connecting = result.current.connect();
    });
    await act(async () => {
      await result.current.connect();
    });

    assert.equal(connectCount, 1);
    assert.equal(result.current.connection?.state, 'connecting');
    assert.equal(result.current.action, 'connect');

    connectResult.resolve(connected);
    await act(async () => {
      await connecting;
    });
    assert.equal(result.current.connection?.state, 'connected');
    assert.equal(result.current.action, null);
    assert.equal(refreshCount, 1);
  });
});

test('hook allows cancellation while connecting and refreshes after cancellation', async () => {
  const connectResult = deferred<DriveConnection>();
  const cancelResult = deferred<DriveConnection>();
  let cancelCount = 0;
  let refreshCount = 0;

  await withApiOverride('connectGoogleDrive', () => connectResult.promise, async () => {
    await withApiOverride('cancelGoogleDriveAuthorization', () => {
      cancelCount += 1;
      return cancelResult.promise;
    }, async () => {
      const { result } = renderConnectionHook(disconnected, async () => { refreshCount += 1; });
      let connecting!: Promise<void>;
      act(() => {
        connecting = result.current.connect();
      });
      assert.equal(result.current.connection?.state, 'connecting');

      let cancelling!: Promise<void>;
      act(() => {
        cancelling = result.current.cancel();
      });
      assert.equal(result.current.action, 'cancel');
      assert.equal(cancelCount, 1);

      cancelResult.resolve(disconnected);
      await act(async () => {
        await cancelling;
      });
      connectResult.resolve(disconnected);
      await act(async () => {
        await connecting;
      });

      assert.equal(result.current.connection?.state, 'disconnected');
      assert.equal(result.current.action, null);
      assert.equal(refreshCount, 2);
    });
  });
});

test('hook surfaces connect errors, resets action, and refreshes dashboard', async () => {
  let refreshCount = 0;
  await withApiOverride('connectGoogleDrive', async () => {
    throw new Error('Authorization failed.');
  }, async () => {
    const { result } = renderConnectionHook(disconnected, async () => { refreshCount += 1; });
    await act(async () => {
      await result.current.connect();
    });

    assert.equal(result.current.error?.message, 'Authorization failed.');
    assert.equal(result.current.connection?.state, 'error');
    assert.equal(result.current.action, null);
    assert.equal(refreshCount, 1);
  });
});

test('hook updates connection after disconnect and refreshes dashboard', async () => {
  let refreshCount = 0;
  await withApiOverride('disconnectGoogleDrive', async () => disconnected, async () => {
    const { result } = renderConnectionHook(connected, async () => { refreshCount += 1; });
    await act(async () => {
      await result.current.disconnect();
    });

    assert.equal(result.current.connection?.state, 'disconnected');
    assert.equal(result.current.action, null);
    assert.equal(refreshCount, 1);
  });
});
