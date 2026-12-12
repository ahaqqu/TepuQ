// Stage furniture shared by the play-kit games (TepuQ Hitung, TepuQ Musik):
// the back button, the play area the game draws into, the optional "listen
// again" button, the milestone celebration overlay and the empty state. The
// game loop owns the phase; src/styles/play-kit.css targets this DOM exactly,
// so the class names here are the stylesheet contract.

// Builds the furniture inside `container` and empties it first.
//   onBackToMenu()  called by the "‹ Menu" button
//   onReplay()      when given, a 🔊 "Dengar lagi" button is added (top-right)
// Returns a handle with the DOM references and the helpers below.
export function buildStage(container, { onBackToMenu, onReplay = null } = {}) {
  clearStage(container);
  container.classList.add('pk-stage');

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'pk-back-btn';
  backBtn.textContent = '‹ Menu';
  backBtn.addEventListener('click', () => onBackToMenu?.());

  // Where the game renders its own content.
  const play = document.createElement('div');
  play.className = 'pk-play';

  // Milestone celebration overlay (hidden between celebrations).
  const celebration = document.createElement('div');
  celebration.className = 'pk-celebration hidden';
  celebration.innerHTML = `
    <div class="pk-celebration__emoji">🎉</div>
    <div class="pk-celebration__text"><span class="pk-celebration__line">Kamu hebat!</span></div>
  `;
  const milestoneLine = celebration.querySelector('.pk-celebration__line');

  container.append(backBtn, play, celebration);

  if (onReplay) {
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'pk-replay';
    replayBtn.setAttribute('aria-label', 'Dengar lagi');
    replayBtn.textContent = '🔊';
    replayBtn.addEventListener('click', () => onReplay());
    container.appendChild(replayBtn);
  }

  return {
    stage: container,
    play,
    setPhase(phase) {
      container.dataset.phase = phase;
    },
    showMilestone(text = 'Kamu hebat!') {
      milestoneLine.textContent = text;
      celebration.classList.remove('hidden');
    },
    setMilestoneText(text) {
      milestoneLine.textContent = text;
    },
    hideMilestone() {
      celebration.classList.add('hidden');
    },
    // No usable content: a short hint with an admin link. The back button
    // stays so the parent can leave.
    showEmptyState(title, text) {
      const empty = document.createElement('div');
      empty.className = 'pk-empty';
      const heading = document.createElement('h2');
      heading.textContent = title;
      const hint = document.createElement('p');
      hint.textContent = text;
      const link = document.createElement('a');
      link.href = '?mode=admin';
      link.textContent = 'Buka Admin';
      empty.append(heading, hint, link);
      play.appendChild(empty);
    },
  };
}

// Empty a stage for good. The game revokes its own object URLs before this.
export function clearStage(container) {
  if (!container) return;
  container.innerHTML = '';
  container.removeAttribute('data-phase');
  container.classList.remove('pk-stage');
}
