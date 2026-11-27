/**
 * Service worker. Stateless by design: anything that must survive a restart
 * lives in chrome.storage, and every listener is registered synchronously at
 * the top level as MV3 requires.
 */
import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { PipTabStore } from '../src/core/background/pipTabStore';
import {
  isContentToBackgroundMessage,
  type AccessRevokedMessage,
} from '../src/core/messaging/messages';
import { CONTENT_SCRIPT_FILE, PermissionManager } from '../src/core/permissions/PermissionManager';
import { isScriptableUrl, webPatterns } from '../src/core/permissions/patterns';
import { togglePipInTab } from '../src/core/pip/tabActions';

export default defineBackground(() => {
  const permissions = new PermissionManager(browser.permissions, browser.scripting);
  const pipTabs = new PipTabStore(browser.storage.session);

  const sync = () =>
    permissions.syncContentScripts().catch((error: unknown) => {
      console.error('[FloatVideo] content script sync failed', error);
    });

  /** Start the agent right away in already-open tabs of newly granted sites. */
  async function injectIntoOpenTabs(origins: string[]): Promise<void> {
    if (origins.length === 0) return;
    const tabs = await browser.tabs.query({ url: origins });
    await Promise.all(
      tabs.map(async (tab) => {
        if (tab.id === undefined || !isScriptableUrl(tab.url)) return;
        try {
          await browser.scripting.executeScript({
            target: { tabId: tab.id, allFrames: true },
            files: [CONTENT_SCRIPT_FILE as '/video-agent.js'],
          });
        } catch {
          /* tab navigated away or is not accessible */
        }
      }),
    );
  }

  async function broadcastRevoked(origins: string[]): Promise<void> {
    if (origins.length === 0) return;
    const message: AccessRevokedMessage = { type: 'floatvideo:access-revoked', origins };
    const tabs = await browser.tabs.query({});
    await Promise.all(
      tabs.map((tab) =>
        tab.id === undefined
          ? undefined
          : browser.tabs.sendMessage(tab.id, message).catch(() => {}),
      ),
    );
  }

  async function returnToVideoTab(): Promise<boolean> {
    const record = await pipTabs.get();
    if (!record) return false;
    try {
      await browser.tabs.update(record.tabId, { active: true });
      await browser.windows.update(record.windowId, { focused: true });
      return true;
    } catch {
      await pipTabs.clear();
      return false;
    }
  }

  browser.runtime.onInstalled.addListener((details) => {
    void sync();
    if (details.reason === 'install') {
      void browser.tabs.create({ url: browser.runtime.getURL('/options.html?welcome=1') });
    }
  });

  browser.runtime.onStartup.addListener(() => {
    void sync();
  });

  browser.permissions.onAdded.addListener((added) => {
    void sync().then(() => injectIntoOpenTabs(webPatterns(added.origins)));
  });

  browser.permissions.onRemoved.addListener((removed) => {
    void sync().then(() => broadcastRevoked(webPatterns(removed.origins)));
  });

  browser.commands.onCommand.addListener((command, tab?: Browser.tabs.Tab) => {
    switch (command) {
      case 'toggle-pip': {
        if (tab?.id === undefined) return;
        void togglePipInTab(tab.id, tab.url, { promptOnGestureError: true }).then((result) => {
          if (!result.ok && result.error !== 'needs-user-gesture') {
            console.info('[FloatVideo] toggle-pip:', result.error);
          }
        });
        return;
      }
      case 'return-to-video-tab':
        void returnToVideoTab();
        return;
      case 'open-settings':
        void browser.runtime.openOptionsPage();
        return;
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    // Only accept messages from our own content scripts / pages.
    if (sender.id !== browser.runtime.id || !isContentToBackgroundMessage(message)) return;
    switch (message.type) {
      case 'floatvideo:pip-state': {
        const tab = sender.tab;
        if (tab?.id === undefined) return;
        if (message.active) {
          void pipTabs.set({
            tabId: tab.id,
            windowId: tab.windowId,
            frameId: sender.frameId ?? 0,
            since: Date.now(),
          });
        } else {
          void pipTabs.clear(tab.id);
        }
        return;
      }
      case 'floatvideo:open-settings':
        void browser.runtime.openOptionsPage();
        return;
    }
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void pipTabs.clear(tabId);
  });
});
