import { describe, expect, it, vi } from 'vitest';
import {
  CONTENT_SCRIPT_FILE,
  CONTENT_SCRIPT_ID,
  PermissionManager,
  type ContentScriptRegistration,
} from '../../src/core/permissions/PermissionManager';
import {
  describePattern,
  hasAllSites,
  isScriptableUrl,
  originPatternsForHost,
  urlMatchesAny,
  urlMatchesPattern,
  webPatterns,
} from '../../src/core/permissions/patterns';

describe('match patterns', () => {
  it('builds per-site patterns including the www twin', () => {
    expect(originPatternsForHost('www.example.com')).toEqual([
      '*://example.com/*',
      '*://www.example.com/*',
    ]);
    expect(originPatternsForHost('example.com')).toEqual([
      '*://example.com/*',
      '*://www.example.com/*',
    ]);
    expect(originPatternsForHost('127.0.0.1')).toEqual(['*://127.0.0.1/*']);
    expect(originPatternsForHost('localhost')).toEqual(['*://localhost/*']);
  });

  it.each([
    ['https://www.youtube.com/watch?v=1', '*://*.youtube.com/*', true],
    ['https://youtube.com/', '*://*.youtube.com/*', true],
    ['https://notyoutube.com/', '*://*.youtube.com/*', false],
    ['http://example.com/a', 'https://example.com/*', false],
    ['https://example.com/a', '*://*/*', true],
    ['file:///tmp/a.html', '*://*/*', false],
    ['http://127.0.0.1:4173/x', 'http://127.0.0.1/*', true],
    ['https://a.com/videos/1', '*://a.com/videos/*', true],
    ['https://a.com/other', '*://a.com/videos/*', false],
    ['not a url', '*://*/*', false],
  ])('%s matches %s → %s', (url, pattern, expected) => {
    expect(urlMatchesPattern(url, pattern)).toBe(expected);
  });

  it('matches any of several patterns', () => {
    expect(urlMatchesAny('https://vimeo.com/1', ['*://*.youtube.com/*', '*://*.vimeo.com/*'])).toBe(
      true,
    );
  });

  it('identifies pages where scripts cannot run', () => {
    expect(isScriptableUrl('chrome://extensions')).toBe(false);
    expect(isScriptableUrl('https://chromewebstore.google.com/detail/x')).toBe(false);
    expect(isScriptableUrl('about:blank')).toBe(false);
    expect(isScriptableUrl(undefined)).toBe(false);
    expect(isScriptableUrl('https://example.com')).toBe(true);
  });

  it('filters and describes granted origins', () => {
    expect(webPatterns(['*://*/*', 'chrome://favicon/*', 'https://a.com/*'])).toEqual([
      '*://*/*',
      'https://a.com/*',
    ]);
    expect(hasAllSites(['*://*/*'])).toBe(true);
    expect(hasAllSites(['*://a.com/*'])).toBe(false);
    expect(describePattern('*://*.youtube.com/*')).toBe('youtube.com (and subdomains)');
    expect(describePattern('*://*/*')).toBe('All websites');
  });
});

function fakeApis(initialOrigins: string[]) {
  let origins = [...initialOrigins];
  let registered: ContentScriptRegistration[] = [];
  const permissions = {
    getAll: vi.fn(async () => ({ origins: [...origins] })),
    request: vi.fn(async (p: { origins: string[] }) => {
      origins.push(...p.origins);
      return true;
    }),
    remove: vi.fn(async (p: { origins: string[] }) => {
      origins = origins.filter((o) => !p.origins.includes(o));
      return true;
    }),
    contains: vi.fn(async (p: { origins: string[] }) =>
      p.origins.every((o) => origins.includes(o)),
    ),
  };
  const scripting = {
    getRegisteredContentScripts: vi.fn(async () =>
      registered.map((r) => ({ id: r.id, matches: r.matches })),
    ),
    registerContentScripts: vi.fn(async (s: ContentScriptRegistration[]) => {
      registered.push(...s);
    }),
    updateContentScripts: vi.fn(async (s: ContentScriptRegistration[]) => {
      registered = registered.map((r) => s.find((x) => x.id === r.id) ?? r);
    }),
    unregisterContentScripts: vi.fn(async () => {
      registered = [];
    }),
  };
  return {
    permissions,
    scripting,
    get registered() {
      return registered;
    },
  };
}

describe('PermissionManager.syncContentScripts', () => {
  it('does nothing without granted sites', async () => {
    const apis = fakeApis([]);
    const pm = new PermissionManager(apis.permissions, apis.scripting);
    expect((await pm.syncContentScripts()).action).toBe('unchanged');
    expect(apis.scripting.registerContentScripts).not.toHaveBeenCalled();
  });

  it('registers, updates and unregisters as access changes', async () => {
    const apis = fakeApis([]);
    const pm = new PermissionManager(apis.permissions, apis.scripting);

    await pm.request(['*://*.youtube.com/*']);
    expect(await pm.syncContentScripts()).toEqual({
      action: 'registered',
      matches: ['*://*.youtube.com/*'],
    });
    expect(apis.registered[0]).toMatchObject({
      id: CONTENT_SCRIPT_ID,
      js: [CONTENT_SCRIPT_FILE],
      allFrames: true,
      runAt: 'document_idle',
    });

    expect((await pm.syncContentScripts()).action).toBe('unchanged');

    await pm.request(['*://*.vimeo.com/*']);
    expect((await pm.syncContentScripts()).action).toBe('updated');
    expect(apis.registered[0]!.matches).toEqual(['*://*.youtube.com/*', '*://*.vimeo.com/*']);

    await pm.remove(['*://*.youtube.com/*', '*://*.vimeo.com/*']);
    expect((await pm.syncContentScripts()).action).toBe('unregistered');
    expect(apis.registered).toEqual([]);
  });

  it('checks access for a URL', async () => {
    const apis = fakeApis(['https://a.com/*']);
    const pm = new PermissionManager(apis.permissions, apis.scripting);
    expect(await pm.hasAccessTo('https://a.com/watch')).toBe(true);
    expect(await pm.hasAccessTo('https://b.com/')).toBe(false);
    expect(await pm.hasAccessTo('garbage')).toBe(false);
  });
});
