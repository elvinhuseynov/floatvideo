import { describe, expect, it } from 'vitest';
import {
  pickBest,
  scoreCandidate,
  type CandidateSignals,
  type RankedCandidate,
} from '../../src/core/detection/VideoCandidateRanker';

const base: CandidateSignals = {
  width: 960,
  height: 540,
  visibleRatio: 1,
  viewportWidth: 1440,
  viewportHeight: 900,
  hiddenByStyle: false,
  paused: true,
  ended: false,
  muted: false,
  loop: false,
  autoplay: false,
  readyState: 4,
  isFullscreen: false,
  isPictureInPicture: false,
  msSinceInteraction: null,
  isLikelyAd: false,
  isIgnored: false,
  isPrimary: false,
  pipDisabledBySite: false,
};

const s = (patch: Partial<CandidateSignals>) => ({ ...base, ...patch });

describe('scoreCandidate', () => {
  it('excludes hidden, zero-size, tiny and ignored videos', () => {
    expect(scoreCandidate(s({ hiddenByStyle: true }))).toMatchObject({
      eligible: false,
      reason: 'hidden',
    });
    expect(scoreCandidate(s({ width: 0 }))).toMatchObject({ eligible: false, reason: 'hidden' });
    expect(scoreCandidate(s({ width: 100, height: 60 }))).toMatchObject({
      eligible: false,
      reason: 'too-small',
    });
    expect(scoreCandidate(s({ isIgnored: true }))).toMatchObject({
      eligible: false,
      reason: 'ignored',
    });
  });

  it('prefers playing over paused', () => {
    expect(scoreCandidate(s({ paused: false })).score).toBeGreaterThan(scoreCandidate(s({})).score);
  });

  it('prefers visible and larger videos', () => {
    expect(scoreCandidate(s({ visibleRatio: 1 })).score).toBeGreaterThan(
      scoreCandidate(s({ visibleRatio: 0.1 })).score,
    );
    expect(scoreCandidate(s({ width: 1280, height: 720 })).score).toBeGreaterThan(
      scoreCandidate(s({ width: 320, height: 180 })).score,
    );
  });

  it('penalizes muted looping autoplay (thumbnail/background pattern)', () => {
    const thumb = scoreCandidate(s({ paused: false, muted: true, loop: true, autoplay: true }));
    const real = scoreCandidate(s({ paused: false }));
    expect(real.score - thumb.score).toBeGreaterThanOrEqual(25);
  });

  it('boosts fullscreen, primary player and recent interaction', () => {
    const plain = scoreCandidate(s({})).score;
    expect(scoreCandidate(s({ isFullscreen: true })).score).toBeGreaterThan(plain);
    expect(scoreCandidate(s({ isPrimary: true })).score).toBeGreaterThan(plain);
    expect(scoreCandidate(s({ msSinceInteraction: 500 })).score).toBeGreaterThan(plain);
    expect(scoreCandidate(s({ msSinceInteraction: 60_000 })).score).toBe(plain);
  });

  it('penalizes likely ads and site-disabled PiP', () => {
    const plain = scoreCandidate(s({})).score;
    expect(scoreCandidate(s({ isLikelyAd: true })).score).toBeLessThan(plain);
    expect(scoreCandidate(s({ pipDisabledBySite: true })).score).toBeLessThan(plain);
  });

  it('always ranks the current PiP video first', () => {
    expect(scoreCandidate(s({ isPictureInPicture: true, width: 0 })).score).toBe(1000);
  });
});

describe('pickBest', () => {
  const c = (signals: CandidateSignals): RankedCandidate => ({
    video: {} as HTMLVideoElement,
    signals,
    result: scoreCandidate(signals),
  });

  it('returns null when nothing is eligible', () => {
    expect(pickBest([c(s({ hiddenByStyle: true }))])).toBeNull();
    expect(pickBest([])).toBeNull();
  });

  it('picks the playing main video over a muted looping banner', () => {
    const banner = c(
      s({ paused: false, muted: true, loop: true, autoplay: true, width: 1440, height: 400 }),
    );
    const main = c(s({ paused: false, width: 960, height: 540 }));
    expect(pickBest([banner, main])).toBe(main);
  });

  it('prefers a paused main video over an autoplaying muted looping banner', () => {
    const banner = c(
      s({ paused: false, muted: true, loop: true, autoplay: true, width: 1232, height: 160 }),
    );
    const main = c(s({ paused: true, width: 720, height: 405 }));
    expect(pickBest([banner, main])).toBe(main);
  });

  it('keeps document order on ties', () => {
    const a = c(s({}));
    const b = c(s({}));
    expect(pickBest([a, b])).toBe(a);
  });
});
