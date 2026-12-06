/** Shown in the settings and credits screens. Keep in sync with package.json. */
export const APP_VERSION = '0.2.0';

export interface ChangelogEntry {
  version: string;
  date: string;
  /** Short, child-friendly lines shown in game. */
  changes: readonly string[];
}

/** Newest first. Only the latest few are shown in game; CHANGELOG.md keeps them all. */
export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    version: '0.2.0',
    date: '2026-12-06',
    changes: [
      'マウスで うえしたを みるときの うごきを ゆっくりにしたよ',
      'マウスを よこに うごかしても、しせんが うえしたに ぶれにくく なったよ',
      'やじるしキーでも あるけるように なったよ',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-08',
    changes: ['さいしょの バージョン（4たい4の たいせん、にんじゃ 10にん、あそびかた）'],
  },
];
