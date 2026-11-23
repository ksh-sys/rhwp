/**
 * 메모 작성 시각 표시 — 한글은 **현지 시각**에 `Z` 를 붙여 저장한다
 * (23:31 KST 에 만든 메모가 `2026-11-08T23:31:20Z`). 엔진도 같은 표기로 돌려주고, 새 메모의 시각은 엔진이 적는다.
 * `@/` 별칭 없음 — node:test 가 그대로 읽는다.
 */

/** 표시용 `YYYY/MM/DD HH:mm`. `Z` 는 떼고 현지 시각으로 읽는다. 비어 있거나 못 읽으면 빈 문자열. */
export function formatWhen(iso: string): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(iso) ? iso.slice(0, -1) : iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
