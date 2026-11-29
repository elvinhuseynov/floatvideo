import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { BRAND, configuredUrl } from '../../src/config/brand';
import {
  ALL_SITES_PATTERN,
  POPULAR_SITES,
  POPULAR_SITE_PATTERNS,
  describePattern,
  hasAllSites,
  webPatterns,
} from '../../src/core/permissions/patterns';
import {
  OPACITY_MAX,
  OPACITY_MIN,
  withSiteEnabled,
  type OverlayPosition,
  type OverlaySettings,
  type OverlaySize,
  type OverlayVisibility,
} from '../../src/core/storage/settings';
import { Logo } from '../../src/components/settings/Logo';
import { Segmented } from '../../src/components/settings/Segmented';
import { SupportLink } from '../../src/components/settings/SupportLink';
import { Toggle } from '../../src/components/settings/Toggle';
import { useSettings } from '../../src/hooks/useSettings';

const NAV = [
  ['general', 'General'],
  ['button', 'Pop-out button'],
  ['sites', 'Website access'],
  ['shortcuts', 'Keyboard shortcuts'],
  ['privacy', 'Privacy'],
  ['about', 'About'],
] as const;

function useGrantedOrigins() {
  const [origins, setOrigins] = useState<string[]>([]);
  const refresh = useCallback(async () => {
    const all = await browser.permissions.getAll();
    setOrigins(webPatterns(all.origins));
  }, []);
  useEffect(() => {
    let cancelled = false;
    void browser.permissions.getAll().then((all) => {
      if (!cancelled) setOrigins(webPatterns(all.origins));
    });
    const onChange = () => void refresh();
    browser.permissions.onAdded.addListener(onChange);
    browser.permissions.onRemoved.addListener(onChange);
    return () => {
      cancelled = true;
      browser.permissions.onAdded.removeListener(onChange);
      browser.permissions.onRemoved.removeListener(onChange);
    };
  }, [refresh]);
  return { origins, setOrigins, refresh };
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="opt-section" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <div className="opt-card">{children}</div>
    </section>
  );
}

export function App() {
  const { settings, update, reset } = useSettings();
  const { origins, setOrigins, refresh } = useGrantedOrigins();
  const [commands, setCommands] = useState<Browser.commands.Command[]>([]);
  const [welcome, setWelcome] = useState(
    () => new URLSearchParams(location.search).get('welcome') === '1',
  );
  const [welcomeDone, setWelcomeDone] = useState<string | null>(null);
  const [accessNotice, setAccessNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(
    null,
  );

  useEffect(() => {
    void browser.commands.getAll().then(setCommands);
  }, []);

  if (!settings) return null;

  const setOverlay = (patch: Partial<OverlaySettings>) =>
    void update((s) => ({ ...s, overlay: { ...s.overlay, ...patch } }));

  // Must be called directly from a click handler: Chrome only shows the
  // permission prompt for a user gesture. Every outcome is reported, so a
  // dismissed or failed prompt is never silent.
  const request = (patterns: string[], done?: string) => {
    setAccessNotice(null);
    browser.permissions
      .request({ origins: patterns })
      .then(async (granted) => {
        const all = webPatterns((await browser.permissions.getAll()).origins);
        setOrigins(all);
        const recorded = patterns.every((p) => all.includes(p) || hasAllSites(all));
        if (granted && recorded) {
          setAccessNotice({
            tone: 'ok',
            text: 'Access granted. The hover button is now active there.',
          });
          if (done) {
            setWelcomeDone(done);
            void update((s) => ({ ...s, onboardingCompleted: true }));
          }
        } else if (granted) {
          setAccessNotice({
            tone: 'warn',
            text: 'Chrome reported success, but the access does not appear in its list. Check Site access on chrome://extensions.',
          });
        } else {
          setAccessNotice({
            tone: 'warn',
            text: 'Chrome did not grant access, so the hover button stays off on those sites. You can try again at any time.',
          });
        }
      })
      .catch((error: unknown) => {
        setAccessNotice({
          tone: 'warn',
          text: `Chrome could not ask for access: ${error instanceof Error ? error.message : String(error)}`,
        });
      });
  };

  const allSites = hasAllSites(origins);
  const disabledSites = Object.entries(settings.sites).filter(([, v]) => !v.enabled);
  const repoUrl = configuredUrl(BRAND.repoUrl);
  const bugUrl = configuredUrl(BRAND.bugReportUrl);

  return (
    <div className="opt">
      <aside className="opt-nav">
        <div className="opt-brand">
          <Logo size={30} />
          <span>{BRAND.name}</span>
        </div>
        <nav aria-label="Settings sections">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        <div className="opt-nav__support">
          <SupportLink />
        </div>
      </aside>

      <main className="opt-main">
        {welcome && (
          <section className="opt-welcome" aria-labelledby="welcome-title">
            <h1 id="welcome-title">Welcome to {BRAND.name}</h1>
            <p className="opt-lead">
              Pop videos out into a floating window that stays on top while you work. FloatVideo is
              free, with no ads, accounts or tracking.
            </p>
            {welcomeDone ? (
              <div className="opt-welcome__done" role="status">
                <p>
                  <strong>All set.</strong> {welcomeDone} Hover over a video and click the pop-out
                  button at the top, or press{' '}
                  <kbd>
                    {commands.find((c) => c.name === 'toggle-pip')?.shortcut || 'your shortcut'}
                  </kbd>
                  .
                </p>
                <button className="fv-btn" type="button" onClick={() => setWelcome(false)}>
                  Close
                </button>
              </div>
            ) : (
              <>
                <p>
                  Where should the hover pop-out button appear? Chrome will ask you to confirm. You
                  can change this at any time.
                </p>
                <div className="opt-choices">
                  <button
                    className="opt-choice"
                    type="button"
                    onClick={() =>
                      request(POPULAR_SITE_PATTERNS, 'FloatVideo is active on popular video sites.')
                    }
                  >
                    <span className="opt-choice__title">Popular video sites</span>
                    <span className="opt-choice__desc">
                      {POPULAR_SITES.map((s) => s.label).join(', ')}
                    </span>
                    <span className="opt-choice__badge">Recommended</span>
                  </button>
                  <button
                    className="opt-choice"
                    type="button"
                    onClick={() =>
                      request([ALL_SITES_PATTERN], 'FloatVideo is active on all websites.')
                    }
                  >
                    <span className="opt-choice__title">All websites</span>
                    <span className="opt-choice__desc">
                      The button works everywhere. Chrome will say the extension can “read and
                      change” site data; FloatVideo only looks for video elements.
                    </span>
                  </button>
                  <button
                    className="opt-choice"
                    type="button"
                    onClick={() => {
                      setWelcomeDone(
                        'Open the FloatVideo toolbar button on any site to pop out a video or allow the hover button there.',
                      );
                      void update((s) => ({ ...s, onboardingCompleted: true }));
                    }}
                  >
                    <span className="opt-choice__title">I’ll choose per site</span>
                    <span className="opt-choice__desc">
                      No site access now. Use the toolbar button or shortcut on any page, and allow
                      the hover button site by site.
                    </span>
                  </button>
                </div>
                {accessNotice && (
                  <p className={`opt-notice opt-notice--${accessNotice.tone}`} role="status">
                    {accessNotice.text}
                  </p>
                )}
              </>
            )}
          </section>
        )}

        <Section id="general" title="General">
          <Toggle
            label="Enable FloatVideo"
            description="Turn off to pause FloatVideo everywhere without uninstalling it."
            checked={settings.enabled}
            onChange={(enabled) => void update((s) => ({ ...s, enabled }))}
          />
          <div className="fv-row">
            <div className="fv-row__text">
              <span className="fv-row__label">Playback mode</span>
              <span className="fv-row__desc">
                Chrome’s native Picture-in-Picture window. An enhanced player with custom controls
                is planned.
              </span>
            </div>
            <span className="opt-pill">Native</span>
          </div>
          <div className="fv-row">
            <div className="fv-row__text">
              <span className="fv-row__label">Reset preferences</span>
              <span className="fv-row__desc">
                Restore all settings to their defaults. Website access is kept.
              </span>
            </div>
            <button className="fv-btn" type="button" onClick={() => void reset()}>
              Reset
            </button>
          </div>
        </Section>

        <Section id="button" title="Pop-out button">
          <Toggle
            label="Show pop-out button on videos"
            checked={settings.overlay.enabled}
            onChange={(enabled) => setOverlay({ enabled })}
          />
          <Segmented<OverlayVisibility>
            label="Visibility"
            description="Show the button while hovering, or keep it visible on the main video."
            value={settings.overlay.visibility}
            disabled={!settings.overlay.enabled}
            options={[
              { value: 'hover', label: 'On hover' },
              { value: 'always', label: 'Always' },
            ]}
            onChange={(visibility) => setOverlay({ visibility })}
          />
          <Segmented<OverlayPosition>
            label="Position"
            value={settings.overlay.position}
            disabled={!settings.overlay.enabled}
            options={[
              { value: 'top-left', label: 'Top left' },
              { value: 'top-center', label: 'Top center' },
              { value: 'top-right', label: 'Top right' },
            ]}
            onChange={(position) => setOverlay({ position })}
          />
          <Segmented<OverlaySize>
            label="Size"
            value={settings.overlay.size}
            disabled={!settings.overlay.enabled}
            options={[
              { value: 'small', label: 'Small' },
              { value: 'medium', label: 'Medium' },
              { value: 'large', label: 'Large' },
            ]}
            onChange={(size) => setOverlay({ size })}
          />
          <div className="fv-row">
            <label className="fv-row__text" htmlFor="opacity">
              <span className="fv-row__label">Opacity</span>
              <span className="fv-row__desc">
                {Math.round(settings.overlay.opacity * 100)}% (full on hover)
              </span>
            </label>
            <input
              id="opacity"
              className="fv-range"
              type="range"
              min={OPACITY_MIN}
              max={OPACITY_MAX}
              step={0.05}
              value={settings.overlay.opacity}
              disabled={!settings.overlay.enabled}
              onChange={(e) => setOverlay({ opacity: Number(e.currentTarget.value) })}
            />
          </div>
          <Toggle
            label="Animations"
            description="Fade the button in and out. Your system’s reduced-motion setting is always respected."
            checked={settings.overlay.animations}
            disabled={!settings.overlay.enabled}
            onChange={(animations) => setOverlay({ animations })}
          />
          <Toggle
            label="Show in full screen"
            description="Off by default, so the button doesn't cover full-screen videos. The toolbar button and keyboard shortcut still work there."
            checked={settings.overlay.showInFullscreen}
            disabled={!settings.overlay.enabled}
            onChange={(showInFullscreen) => setOverlay({ showInFullscreen })}
          />
        </Section>

        <Section id="sites" title="Website access">
          <p className="opt-text">
            The hover button needs permission to run on a website. Without it, you can still pop out
            videos on any page with the toolbar button or keyboard shortcut. That uses temporary
            access to the current tab only.
          </p>
          <div className="opt-actions">
            <button className="fv-btn" type="button" onClick={() => request(POPULAR_SITE_PATTERNS)}>
              Allow popular video sites
            </button>
            {!allSites && (
              <button className="fv-btn" type="button" onClick={() => request([ALL_SITES_PATTERN])}>
                Allow all websites
              </button>
            )}
          </div>
          {!welcome && accessNotice && (
            <p className={`opt-notice opt-notice--${accessNotice.tone}`} role="status">
              {accessNotice.text}
            </p>
          )}
          <h3 className="opt-subtitle">Allowed websites</h3>
          {origins.length === 0 ? (
            <p className="opt-text fv-muted">None yet.</p>
          ) : (
            <ul className="opt-list">
              {origins.map((o) => (
                <li key={o}>
                  <span>{describePattern(o)}</span>
                  <button
                    className="fv-btn fv-btn--ghost"
                    type="button"
                    onClick={() => void browser.permissions.remove({ origins: [o] }).then(refresh)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h3 className="opt-subtitle">Turned off on</h3>
          {disabledSites.length === 0 ? (
            <p className="opt-text fv-muted">
              No websites. Turn FloatVideo off for a site from the toolbar popup.
            </p>
          ) : (
            <ul className="opt-list">
              {disabledSites.map(([host]) => (
                <li key={host}>
                  <span>{host}</span>
                  <button
                    className="fv-btn fv-btn--ghost"
                    type="button"
                    onClick={() => void update((s) => withSiteEnabled(s, host, true))}
                  >
                    Turn back on
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="shortcuts" title="Keyboard shortcuts">
          <ul className="opt-list">
            {commands
              .filter((c) => c.name && !c.name.startsWith('_'))
              .map((c) => (
                <li key={c.name}>
                  <span>{c.description}</span>
                  {c.shortcut ? <kbd>{c.shortcut}</kbd> : <span className="fv-muted">Not set</span>}
                </li>
              ))}
          </ul>
          <div className="opt-actions">
            <button
              className="fv-btn"
              type="button"
              onClick={() => void browser.tabs.create({ url: 'chrome://extensions/shortcuts' })}
            >
              Change shortcuts in Chrome
            </button>
          </div>
        </Section>

        <Section id="privacy" title="Privacy">
          <ul className="opt-checklist">
            <li>No analytics, telemetry or tracking.</li>
            <li>No accounts and no external servers.</li>
            <li>No video downloads or uploads; videos play from the website as usual.</li>
            <li>No browsing-history collection.</li>
            <li>Preferences are stored locally on this device.</li>
          </ul>
        </Section>

        <Section id="about" title="About">
          <p className="opt-text">
            <strong>
              {BRAND.name} {browser.runtime.getManifest().version}
            </strong>
            <br />
            {BRAND.description}
          </p>
          {(repoUrl || bugUrl) && (
            <div className="opt-actions">
              {repoUrl && (
                <a className="fv-btn" href={repoUrl} target="_blank" rel="noopener noreferrer">
                  Source code
                </a>
              )}
              {bugUrl && (
                <a className="fv-btn" href={bugUrl} target="_blank" rel="noopener noreferrer">
                  Report a bug
                </a>
              )}
            </div>
          )}
          <SupportLink variant="card" />
          <details className="opt-notices">
            <summary>Third-party notices</summary>
            <p>
              FloatVideo bundles React, React DOM and scheduler (MIT License, © Meta Platforms, Inc.
              and affiliates), and @wxt-dev/browser (MIT License). Full license texts are in
              THIRD_PARTY_NOTICES.md in the source repository.
            </p>
          </details>
        </Section>
      </main>
    </div>
  );
}
