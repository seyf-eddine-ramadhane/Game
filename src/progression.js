const STORAGE_KEY = 'rematch_box_progression_v1';

const DAILY_POOL = [
  { id: 'daily_passes', label: 'Complete 5 passes', target: 5, stat: 'passes' },
  { id: 'daily_goals', label: 'Score 3 team goals', target: 3, stat: 'goals' },
  { id: 'daily_saves', label: 'Make 2 keeper saves', target: 2, stat: 'saves' },
];

export class ProgressionManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    const today = new Date().toISOString().slice(0, 10);
    const defaults = {
      xp: 0,
      level: 1,
      records: {
        bestChain: 0,
        fastestGoalSec: null,
        longestShotDist: 0,
      },
      achievements: [],
      unlocks: {
        kits: ['stripes', 'chevron'],
        boots: [0x45ffdf],
      },
      equipped: {
        kitPattern: 'stripes',
        headStyle: 'spiky',
        bootGlow: 0x45ffdf,
      },
      dailyDate: today,
      dailyProgress: { passes: 0, goals: 0, saves: 0 },
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = { ...defaults, ...JSON.parse(raw) };
      if (parsed.dailyDate !== today) {
        parsed.dailyDate = today;
        parsed.dailyProgress = { passes: 0, goals: 0, saves: 0 };
      }
      return parsed;
    } catch {
      return defaults;
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors
    }
  }

  addXp(amount) {
    this.data.xp += amount;
    const newLevel = Math.floor(this.data.xp / 150) + 1;
    if (newLevel > this.data.level) {
      this.data.level = newLevel;
      if (newLevel >= 2 && !this.data.unlocks.kits.includes('sash')) this.data.unlocks.kits.push('sash');
      if (newLevel >= 3 && !this.data.unlocks.boots.includes(0xff4df0)) this.data.unlocks.boots.push(0xff4df0);
      if (newLevel >= 4 && !this.data.unlocks.kits.includes('hoops')) this.data.unlocks.kits.push('hoops');
      if (newLevel >= 5 && !this.data.unlocks.boots.includes(0xffd166)) this.data.unlocks.boots.push(0xffd166);
    }
    this._save();
  }

  unlockAchievement(id) {
    if (!this.data.achievements.includes(id)) {
      this.data.achievements.push(id);
      this.addXp(50);
    }
  }

  recordPass(chainCount) {
    this.data.dailyProgress.passes += 1;
    if (chainCount > this.data.records.bestChain) {
      this.data.records.bestChain = chainCount;
    }
    if (chainCount >= 3) this.unlockAchievement('Tiki-Taka (3+ Pass Chain)');
    this.addXp(10);
  }

  recordGoal({ timeElapsed = 999, shotDist = 0 } = {}) {
    this.data.dailyProgress.goals += 1;
    if (
      this.data.records.fastestGoalSec === null ||
      timeElapsed < this.data.records.fastestGoalSec
    ) {
      this.data.records.fastestGoalSec = timeElapsed;
    }
    if (shotDist > this.data.records.longestShotDist) {
      this.data.records.longestShotDist = Math.round(shotDist * 10) / 10;
    }
    this.unlockAchievement('First Goal');
    if (shotDist >= 14) this.unlockAchievement('Long Ranger (14m+)');
    this.addXp(40);
  }

  recordSave() {
    this.data.dailyProgress.saves += 1;
    if (this.data.dailyProgress.saves >= 3) this.unlockAchievement('Brick Wall (3 Saves)');
    this.addXp(30);
  }

  getEquippedCosmetics() {
    return { ...(this.data.equipped || { kitPattern: 'stripes', headStyle: 'spiky', bootGlow: 0x45ffdf }) };
  }

  setEquippedCosmetics(partial) {
    const cur = this.getEquippedCosmetics();
    if (partial.kitPattern && (this.data.unlocks.kits.includes(partial.kitPattern) || partial.kitPattern === 'solid')) {
      cur.kitPattern = partial.kitPattern;
    }
    if (partial.headStyle) {
      cur.headStyle = partial.headStyle;
    }
    if (partial.bootGlow !== undefined && this.data.unlocks.boots.includes(Number(partial.bootGlow))) {
      cur.bootGlow = Number(partial.bootGlow);
    }
    this.data.equipped = cur;
    this._save();
    return { ...cur };
  }

  getSummary() {
    return {
      level: this.data.level,
      xp: this.data.xp,
      xpToNext: 150 - (this.data.xp % 150),
      records: { ...this.data.records },
      achievements: [...this.data.achievements],
      dailies: DAILY_POOL.map((d) => ({
        ...d,
        current: Math.min(d.target, this.data.dailyProgress[d.stat] || 0),
      })),
    };
  }
}
