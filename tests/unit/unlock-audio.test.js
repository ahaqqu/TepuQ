import { describe, it, expect, vi, afterEach } from 'vitest';

// A browser that refuses to resume the AudioContext (autoplay policy, no user
// gesture on the page) and never settles the resume() promise — Chrome does
// this when a deep link like /tepuq/bebas boots a game with no gesture.
class NeverResumingAudioContext {
  constructor() {
    this.state = 'suspended';
  }

  resume() {
    return new Promise(() => {});
  }
}

class ResumingAudioContext {
  constructor() {
    this.state = 'suspended';
  }

  resume() {
    this.resumed = true;
    return Promise.resolve();
  }
}

// speech.js keeps the AudioContext in module state, so each test gets a fresh
// module with its own stubbed browser audio.
async function loadUnlockAudioContext(Ctx) {
  vi.stubGlobal('AudioContext', Ctx);
  const speech = await import('@/speech.js');
  return speech.unlockAudioContext;
}

describe('unlockAudioContext', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('resolves even when the browser never settles resume()', async () => {
    const unlockAudioContext = await loadUnlockAudioContext(NeverResumingAudioContext);
    const started = Date.now();
    await unlockAudioContext();
    // Capped by the safety timeout, not left pending forever.
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('still resumes before playing when the browser allows it', async () => {
    const created = [];
    class ResumingAudioContext {
      constructor() {
        this.state = 'suspended';
        this.resumed = false;
        created.push(this);
      }

      resume() {
        this.resumed = true;
        return Promise.resolve();
      }
    }
    const unlockAudioContext = await loadUnlockAudioContext(ResumingAudioContext);
    await unlockAudioContext();
    expect(created).toHaveLength(1);
    expect(created[0].resumed).toBe(true);
  });
});
