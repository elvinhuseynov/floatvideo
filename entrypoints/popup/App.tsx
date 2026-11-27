import { useCallback, useEffect, useState } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { BRAND } from '../../src/config/brand';
import { PipTabStore, type PipTabRecord } from '../../src/core/background/pipTabStore';
import { originPatternsForHost, isScriptableUrl } from '../../src/core/permissions/patterns';
import {
  chooseFrame,
  getTabStatus,
  togglePipInTab,
  type TabStatus,
} from '../../src/core/pip/tabActions';
import { ERROR_MESSAGES } from '../../src/core/pip/types';
import { isSiteEnabled, normalizeHost, withSiteEnabled } from '../../src/core/storage/settings';
import { Logo } from '../../src/components/settings/Logo';
import { SupportLink } from '../../src/components/settings/SupportLink';
import { Toggle } from '../../src/components/settings/Toggle';
import { useSettings } from '../../src/hooks/useSettings';

type Tone = 'ok' | 'neutral' | 'warn' | 'active';

interface ViewState {
  tone: Tone;
  title: string;
  detail?: string;
  action?: { label: string; kind: 'toggle' | 'enable-site' | 'enable-extension' };
}

function hostOf(url: string | undefined): string {
  try {
    return url ? new URL(url).hostname : '';
  } catch {
    return '';
  }
}

function formatShortcut(shortcut: string | undefined): string | null {
  if (!shortcut) return null;
  return shortcut.replace(/Alt/g, navigator.platform.startsWith('Mac') ? '⌥' : 'Alt');
}

export function App() {
  const { settings, update } = useSettings();
  const [tab, setTab] = useState<Browser.tabs.Tab | null>(null);
  const [status, setStatus] = useState<TabStatus | null>(null);
  const [hasAccess, setHasAccess] = useState(false);
  const [pipRecord, setPipRecord] = useState<PipTabRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState<string | null>(null);

  const host = hostOf(tab?.url);
  const scriptable = isScriptableUrl(tab?.url);

  const refresh = useCallback(async (t: Browser.tabs.Tab) => {
    if (t.id === undefined) return;
    setStatus(await getTabStatus(t.id, t.url));
    if (isScriptableUrl(t.url)) {
      // Ask about this page's exact origin: that is what decides whether the
      // registered content script runs here, whatever pattern was granted.
      const { protocol, hostname } = new URL(t.url!);
      setHasAccess(
        await browser.permissions
          .contains({ origins: [`${protocol}//${hostname}/*`] })
          .catch(() => false),
      );
    }
    setPipRecord(await new PipTabStore(browser.storage.session).get());
  }, []);

  useEffect(() => {
    void (async () => {
      const [active] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!active) return;
      setTab(active);
      await refresh(active);
    })();
    void browser.commands.getAll().then((cmds) => {
      setShortcut(formatShortcut(cmds.find((c) => c.name === 'toggle-pip')?.shortcut));
    });
  }, [refresh]);

  const onToggle = async () => {
    if (!tab?.id || busy) return;
    setBusy(true);
    setNotice(null);
    // Called directly from the click handler so Chrome can treat it as user-initiated.
    const result = await togglePipInTab(tab.id, tab.url, { promptOnGestureError: true });
    setBusy(false);
    if (result.ok) {
      if (result.action === 'entered') {
        window.close();
        return;
      }
    } else if (result.error === 'needs-user-gesture') {
      setNotice(
        'Chrome needs one click on the page: use the “Click to pop out video” prompt shown over the video.',
      );
    } else {
      setNotice(result.message);
    }
    await refresh(tab);
  };

  const onGrantSite = () => {
    if (!host) return;
    // Must run synchronously inside the click for Chrome to show the prompt.
    void browser.permissions
      .request({ origins: originPatternsForHost(host) })
      .then((granted) => {
        setHasAccess(granted);
        if (granted && tab) void refresh(tab);
      })
      .catch(() => setNotice('Chrome did not grant access.'));
  };

  const setSiteEnabled = async (enabled: boolean) => {
    if (!host) return;
    await update((s) => withSiteEnabled(s, host, enabled));
    if (tab) setTimeout(() => void refresh(tab), 50);
  };

  const returnToTab = async () => {
    if (!pipRecord) return;
    await browser.tabs.update(pipRecord.tabId, { active: true }).catch(() => {});
    await browser.windows.update(pipRecord.windowId, { focused: true }).catch(() => {});
    window.close();
  };

  const siteOn = settings && host ? isSiteEnabled(settings, host) : true;
  const view = computeView(status, settings?.enabled ?? true, siteOn, host);
  const floatingElsewhere = pipRecord && tab?.id !== undefined && pipRecord.tabId !== tab.id;

  const runAction = () => {
    if (!view.action) return;
    if (view.action.kind === 'toggle') void onToggle();
    else if (view.action.kind === 'enable-site') void setSiteEnabled(true);
    else void update((s) => ({ ...s, enabled: true })).then(() => tab && refresh(tab));
  };

  return (
    <main className="popup">
      <header className="popup__header">
        <div className="popup__brand">
          <Logo size={26} />
          <span className="popup__name">{BRAND.name}</span>
        </div>
        <button
          className="fv-btn fv-btn--ghost popup__icon-btn"
          type="button"
          onClick={() => void browser.runtime.openOptionsPage()}
          aria-label="Open settings"
          title="Settings"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>

      {host && scriptable && (
        <p className="popup__site" title={host}>
          {normalizeHost(host)}
        </p>
      )}

      <section className={`popup__status popup__status--${view.tone}`} aria-live="polite">
        <span className="popup__dot" aria-hidden="true" />
        <div>
          <p className="popup__status-title">{view.title}</p>
          {view.detail && <p className="popup__status-detail">{view.detail}</p>}
        </div>
      </section>

      {view.action && (
        <button
          className="fv-btn fv-btn--primary fv-btn--block fv-btn--lg"
          type="button"
          onClick={runAction}
          disabled={busy}
        >
          {busy ? 'Working…' : view.action.label}
        </button>
      )}

      {notice && (
        <p className="popup__notice" role="status">
          {notice}
        </p>
      )}

      {floatingElsewhere && (
        <button className="fv-btn fv-btn--block" type="button" onClick={() => void returnToTab()}>
          Return to the floating video’s tab
        </button>
      )}

      {scriptable && settings?.enabled && (
        <section className="popup__card">
          <Toggle
            label="Enabled on this site"
            checked={siteOn}
            onChange={(v) => void setSiteEnabled(v)}
          />
          {siteOn &&
            (hasAccess ? (
              <p className="popup__hint">
                The pop-out button appears when you hover over videos here.
              </p>
            ) : (
              <div className="popup__access">
                <p className="popup__hint">
                  To show the pop-out button when you hover over videos, allow FloatVideo on{' '}
                  <strong>{normalizeHost(host)}</strong>. Without it, use this popup or the
                  shortcut.
                </p>
                <button className="fv-btn fv-btn--block" type="button" onClick={onGrantSite}>
                  Allow hover button on this site
                </button>
              </div>
            ))}
        </section>
      )}

      <footer className="popup__footer">
        {shortcut ? (
          <span className="fv-muted popup__shortcut">
            Shortcut <kbd>{shortcut}</kbd>
          </span>
        ) : (
          <span />
        )}
        <SupportLink />
      </footer>
    </main>
  );
}

function computeView(
  status: TabStatus | null,
  extensionEnabled: boolean,
  siteEnabled: boolean,
  host: string,
): ViewState {
  if (!status) return { tone: 'neutral', title: 'Looking for videos…' };
  if (!extensionEnabled) {
    return {
      tone: 'warn',
      title: 'FloatVideo is turned off',
      action: { label: 'Turn on FloatVideo', kind: 'enable-extension' },
    };
  }
  if (status.kind === 'unsupported-page') {
    return {
      tone: 'neutral',
      title: 'Not available on this page',
      detail: 'Chrome does not allow extensions on browser pages or the Web Store.',
    };
  }
  if (status.kind === 'no-access') {
    return {
      tone: 'neutral',
      title: 'Cannot access this page',
      detail: 'Reload the page and open FloatVideo again.',
    };
  }
  if (!siteEnabled) {
    return {
      tone: 'warn',
      title: `Turned off on ${normalizeHost(host)}`,
      action: { label: 'Turn on for this site', kind: 'enable-site' },
    };
  }
  const frame = chooseFrame(status.frames);
  if (frame?.status.pipActive) {
    return {
      tone: 'active',
      title: 'Video is floating',
      action: { label: 'Return video to page', kind: 'toggle' },
    };
  }
  const candidate = frame?.status.candidate;
  if (!frame || !candidate) {
    return {
      tone: 'neutral',
      title: 'No video found',
      detail: 'Start playing a video, then try again.',
    };
  }
  const blocker = frame.status.blocker;
  if (blocker && blocker !== 'no-video') {
    return {
      tone: 'warn',
      title: 'This video can’t be popped out',
      detail: ERROR_MESSAGES[blocker],
    };
  }
  const bits = [
    candidate.live ? 'Live' : candidate.playing ? 'Playing' : 'Paused',
    `${candidate.width}×${candidate.height}`,
  ];
  const total = status.frames.reduce((n, f) => n + f.status.videoCount, 0);
  if (total > 1) bits.push(`${total} videos on page`);
  return {
    tone: 'ok',
    title: 'Video detected',
    detail: bits.join(' · '),
    action: { label: 'Pop out video', kind: 'toggle' },
  };
}
