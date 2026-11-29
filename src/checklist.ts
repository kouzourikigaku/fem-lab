/** 補足「点検表」のチェックの保存(この端末の localStorage)。読み書きの形だけをここに置く */

export const CHECK_KEY = 'fem-lab-check-v1';
export const VERDICTS = ['妥当と判断', '条件付きで採用', '追加の検討・再解析'] as const;

export interface Checks {
  checked: Record<string, true>;
  verdict: string;
  memo: string;
}
export const EMPTY_CHECKS: Checks = { checked: {}, verdict: '', memo: '' };

/** 保存した文字列を読む。空・壊れた値・型の違う中身は既定に戻す */
export function parseChecks(raw: string | null): Checks {
  if (!raw) return { ...EMPTY_CHECKS, checked: {} };
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return { ...EMPTY_CHECKS, checked: {} };
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...EMPTY_CHECKS, checked: {} };
  const o = v as Record<string, unknown>;
  const checked: Record<string, true> = {};
  if (o.checked && typeof o.checked === 'object' && !Array.isArray(o.checked)) {
    for (const [k, b] of Object.entries(o.checked as Record<string, unknown>)) if (b === true) checked[k] = true;
  }
  const verdict = typeof o.verdict === 'string' && (VERDICTS as readonly string[]).includes(o.verdict) ? o.verdict : '';
  const memo = typeof o.memo === 'string' ? o.memo : '';
  return { checked, verdict, memo };
}

export function serializeChecks(s: Checks): string {
  return JSON.stringify(s);
}

export function loadChecks(): Checks {
  try {
    return parseChecks(localStorage.getItem(CHECK_KEY));
  } catch {
    return { ...EMPTY_CHECKS, checked: {} };
  }
}

/** 保存できたら true。保存できない端末(容量・設定)では false を返し、画面で知らせる */
export function saveChecks(s: Checks): boolean {
  try {
    localStorage.setItem(CHECK_KEY, serializeChecks(s));
    return true;
  } catch {
    return false;
  }
}
