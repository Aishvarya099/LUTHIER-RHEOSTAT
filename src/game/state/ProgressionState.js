const STORAGE_KEY = 'g1605_luthier_rheostat_progress_v1';

/**
 * Manages level unlocking and best scores across sessions.
 * Level 1 starts unlocked; Level 2 unlocks upon completing Level 1.
 */
export class ProgressionState {
  constructor() {
    this.data = this.load();
  }

  getDefaultData() {
    return {
      highestUnlockedLevel: 1,
      completedLevels: [],
      bestScores: {}
    };
  }

  load() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const completedLevels = Array.isArray(parsed.completedLevels)
            ? [...new Set(parsed.completedLevels.map(Number).filter((id) => Number.isFinite(id) && id >= 1))]
            : [];
          const maxCompleted =
            completedLevels.length > 0 ? Math.max(...completedLevels) : 0;
          const highestUnlockedLevel = Math.max(
            1,
            Number(parsed.highestUnlockedLevel) || 1,
            maxCompleted + 1
          );
          const bestScores = {};
          if (parsed.bestScores && typeof parsed.bestScores === 'object') {
            for (const [key, value] of Object.entries(parsed.bestScores)) {
              const numericKey = Number(key);
              const numericValue = Number(value);
              if (
                Number.isFinite(numericKey) &&
                numericKey >= 1 &&
                Number.isFinite(numericValue) &&
                numericValue >= 0
              ) {
                bestScores[numericKey] = numericValue;
              }
            }
          }
          return {
            highestUnlockedLevel,
            completedLevels,
            bestScores
          };
        }
      }
    } catch {
      // Ignore storage restrictions in headless/private environments.
    }
    return this.getDefaultData();
  }

  save() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch {
      // Ignore storage quota or security errors.
    }
  }

  isLevelUnlocked(levelId) {
    const numericId = Number(levelId);
    if (!Number.isFinite(numericId) || numericId <= 1) {
      return true;
    }
    return (
      numericId <= this.data.highestUnlockedLevel ||
      this.isLevelCompleted(numericId - 1)
    );
  }

  isLevelCompleted(levelId) {
    return this.data.completedLevels.includes(Number(levelId));
  }

  getBestScore(levelId) {
    return this.data.bestScores[Number(levelId)] ?? 0;
  }

  getCompletedCount() {
    return this.data.completedLevels.length;
  }

  recordLevelCompletion(levelId, score) {
    const numericId = Number(levelId);
    if (!Number.isFinite(numericId) || numericId < 1) {
      return;
    }
    const numericScore = Number(score);
    const validScore =
      Number.isFinite(numericScore) && numericScore >= 0 ? numericScore : 0;
    if (!this.data.completedLevels.includes(numericId)) {
      this.data.completedLevels.push(numericId);
    }
    if (numericId + 1 > this.data.highestUnlockedLevel) {
      this.data.highestUnlockedLevel = numericId + 1;
    }
    const previousBest = this.data.bestScores[numericId] ?? 0;
    if (validScore > previousBest) {
      this.data.bestScores[numericId] = validScore;
    }
    this.save();
  }

  resetProgress() {
    this.data = this.getDefaultData();
    this.save();
  }
}

export const progressionState = new ProgressionState();
