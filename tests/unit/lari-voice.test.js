import { describe, it, expect } from 'vitest';
import {
  LARI_LANG, HIT_WORDS, OBSTACLE_NAMES, hitSentences,
  CHEER_WORDS, cheerLine, cheerSentences,
  pickIndonesianVoice, buildUtterance,
} from '@/lari-game/voice.js';

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

describe('pickIndonesianVoice', () => {
  it('prefers the Indonesian voice over English ones', () => {
    const voices = [
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'id-ID', name: 'Google Indonesia' },
      { lang: 'en-GB', name: 'Google UK' },
    ];
    expect(pickIndonesianVoice(voices)).toBe(voices[1]);
  });

  it('accepts an id_ID voice code', () => {
    const voices = [{ lang: 'id_ID', name: 'Damayanti' }];
    expect(pickIndonesianVoice(voices)).toBe(voices[0]);
  });

  it('returns null when the device has no Indonesian voice', () => {
    expect(pickIndonesianVoice([{ lang: 'en-US' }, { lang: 'ja-JP' }])).toBeNull();
    expect(pickIndonesianVoice([])).toBeNull();
    expect(pickIndonesianVoice()).toBeNull();
  });

  it('ignores voices without a language', () => {
    const voices = [{ name: 'Mystery' }, { lang: 'id-ID', name: 'Indonesian' }];
    expect(pickIndonesianVoice(voices)).toBe(voices[1]);
  });
});

describe('buildUtterance', () => {
  it('always tells the browser the text is Indonesian', () => {
    expect(buildUtterance('Kucing', [], FakeUtterance).lang).toBe('id-ID');
    expect(buildUtterance('Kucing', [], FakeUtterance).lang).toBe(LARI_LANG);
  });

  it("uses the device's Indonesian voice when it has one", () => {
    const voices = [
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'id-ID', name: 'Google Indonesian' },
    ];
    expect(buildUtterance('Kucing', voices, FakeUtterance).voice).toBe(voices[1]);
  });

  it('leaves the voice to the browser when there is none', () => {
    expect(buildUtterance('Kucing', [{ lang: 'en-US' }], FakeUtterance).voice ?? null).toBeNull();
  });

  it('keeps the text and speaks slowly and brightly for a toddler', () => {
    const u = buildUtterance('Kucing', [], FakeUtterance);
    expect(u.text).toBe('Kucing');
    expect(u.rate).toBe(0.85);
    expect(u.pitch).toBe(1.3);
    expect(u.volume).toBe(1);
  });
});

describe('hitSentences', () => {
  it('names the obstacle in Indonesian for every obstacle type', () => {
    for (const [type, name] of Object.entries(OBSTACLE_NAMES)) {
      const sentences = hitSentences(type);
      expect(sentences).toHaveLength(3);
      expect(sentences[0]).toContain(name);
      expect(sentences[1]).toContain(name);
      expect(sentences[2]).toBe('Yuk, lompat atau ganti jalur!');
    }
  });

  it('still speaks Indonesian for an unknown obstacle', () => {
    expect(hitSentences('ufo')).toEqual([
      'Awas, ada halangan!',
      'Aduh! Kena sesuatu!',
      'Yuk, lompat atau ganti jalur!',
    ]);
  });
});

describe('the comic hit words', () => {
  it('gives every obstacle three short Indonesian shouts', () => {
    for (const type of ['puddle', 'block', 'balloon', 'cart']) {
      expect(HIT_WORDS[type]).toHaveLength(3);
      for (const word of HIT_WORDS[type]) {
        expect(word).toMatch(/^[A-Z]+!$/);
      }
    }
  });
});

describe('the cheer', () => {
  it('counts the items in Indonesian', () => {
    expect(cheerLine(23)).toBe('23 benda! Ayo lanjut!');
    expect(cheerLine(10.7)).toBe('10 benda! Ayo lanjut!');
  });

  it('offers four Indonesian sentences that mention the item count', () => {
    const sentences = cheerSentences(20);
    expect(sentences).toHaveLength(4);
    expect(sentences[0]).toBe('Hore! 20 benda!');
    expect(sentences[3]).toBe('Hebat! Kamu dapat 20 benda!');
  });

  it('has six short Indonesian cheers', () => {
    expect(CHEER_WORDS).toHaveLength(6);
  });
});

describe('no English call-out is left', () => {
  it('never shows or says the old English words', () => {
    let all = [
      ...CHEER_WORDS,
      cheerLine(10),
      ...cheerSentences(10),
      ...cheerSentences(25),
    ];
    for (const type of ['puddle', 'block', 'balloon', 'cart']) {
      all = [...all, ...HIT_WORDS[type], ...hitSentences(type)];
    }
    all = all.join(' ');
    expect(all).not.toMatch(
      /\b(splat|whoops|sploosh|bonk|oops|trip|wheee|pop|pow|bam|crash|yay|good job|amazing|super|hooray|items|keep going|watch out|great job|you found|things)\b/i
    );
  });
});
