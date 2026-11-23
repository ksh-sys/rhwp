/**
 * 캐럿 위치 → 메모 location 변환 — 순수 함수.
 *
 * 기준 글자가 모두 지워진 메모의 삭제는 엔진이 같은 편집에서 한다. 이 파일은 위치 변환만 맡는다.
 */
import type { DocumentPosition } from '../core/types.ts';
import type { MemoLocation } from './memo-types.ts';

/** DocumentPosition → `getMemoList` 의 location 모양(본문·셀·중첩 셀·글상자) */
export function positionToMemoLocation(pos: DocumentPosition): MemoLocation {
  if (pos.parentParaIndex === undefined) {
    return { sectionIndex: pos.sectionIndex, paraIndex: pos.paragraphIndex };
  }
  const path: NonNullable<MemoLocation['path']> = [];
  if (pos.cellPath && pos.cellPath.length > 0) {
    for (const e of pos.cellPath) {
      path.push({ type: 'cell', controlIndex: e.controlIndex, cellIndex: e.cellIndex, paraIndex: e.cellParaIndex });
    }
  } else if (pos.isTextBox) {
    path.push({ type: 'textbox', controlIndex: pos.controlIndex ?? 0, paraIndex: pos.cellParaIndex ?? 0 });
  } else {
    path.push({
      type: 'cell',
      controlIndex: pos.controlIndex ?? 0,
      cellIndex: pos.cellIndex ?? 0,
      paraIndex: pos.cellParaIndex ?? 0,
    });
  }
  return { sectionIndex: pos.sectionIndex, paraIndex: pos.parentParaIndex, path };
}
