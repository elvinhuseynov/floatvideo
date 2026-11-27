import { browser } from 'wxt/browser';
import { SettingsRepository } from './SettingsRepository';

/** The settings repository bound to `chrome.storage.local`. */
export function createSettingsRepository(): SettingsRepository {
  return new SettingsRepository(browser.storage.local, browser.storage.onChanged);
}
