/**
 * In-page agent (content script).
 *
 * Built as an *unlisted* script so it is not declared in the manifest. The
 * service worker registers it dynamically, only for sites the user granted
 * access to, and the popup / shortcut inject it on demand via `activeTab`.
 * It is safe to inject repeatedly: an existing live agent is reused.
 */
import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { VideoAgent } from '../src/core/agent/VideoAgent';
import { AGENT_GLOBAL, type AgentApi } from '../src/core/messaging/agentApi';
import { isBackgroundToContentMessage, type PipStateMessage } from '../src/core/messaging/messages';
import { urlMatchesAny } from '../src/core/permissions/patterns';
import { SettingsRepository } from '../src/core/storage/SettingsRepository';

type AgentGlobal = typeof globalThis & { [AGENT_GLOBAL]?: AgentApi | Promise<AgentApi | null> };

function extensionAlive(): boolean {
  try {
    return Boolean(browser.runtime?.id);
  } catch {
    return false;
  }
}

async function boot(): Promise<AgentApi | null> {
  const g = globalThis as AgentGlobal;
  const existing = await g[AGENT_GLOBAL];
  if (existing?.isAlive()) return existing;
  existing?.destroy(); // orphan from a previous extension version

  if (!extensionAlive() || !document.documentElement) return null;

  const repo = new SettingsRepository(browser.storage.local, browser.storage.onChanged);
  const settings = await repo.get();

  const onMessage = (message: unknown) => {
    if (!isBackgroundToContentMessage(message)) return;
    if (
      message.type === 'floatvideo:access-revoked' &&
      urlMatchesAny(location.href, message.origins)
    ) {
      agent.destroy();
    }
  };

  const agent = new VideoAgent(
    {
      isAlive: extensionAlive,
      reportPipState(active) {
        const message: PipStateMessage = { type: 'floatvideo:pip-state', active };
        browser.runtime.sendMessage(message).catch(() => {
          /* service worker may be restarting; state is re-derived on demand */
        });
      },
      subscribeSettings: (cb) => repo.subscribe(cb),
    },
    settings,
  );

  browser.runtime.onMessage.addListener(onMessage);
  const originalDestroy = agent.destroy.bind(agent);
  agent.destroy = () => {
    try {
      browser.runtime.onMessage.removeListener(onMessage);
    } catch {
      /* context invalidated */
    }
    originalDestroy();
    if (g[AGENT_GLOBAL] === agent) delete g[AGENT_GLOBAL];
  };
  return agent;
}

export default defineUnlistedScript(() => {
  const g = globalThis as AgentGlobal;
  const pending = boot()
    .then((agent) => {
      if (agent) g[AGENT_GLOBAL] = agent;
      else if (g[AGENT_GLOBAL] === pending) delete g[AGENT_GLOBAL];
      return agent;
    })
    .catch((error: unknown) => {
      console.error('[FloatVideo] failed to start', error);
      if (g[AGENT_GLOBAL] === pending) delete g[AGENT_GLOBAL];
      return null;
    });
  // Expose the pending boot so callers (and concurrent injections) can await it.
  // `boot()` already captured the previous value synchronously above.
  g[AGENT_GLOBAL] = pending;
});
