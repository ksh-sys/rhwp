/**
 * InputHandler 의 메모(검토 주석) 편집 — 넣기·본문 변경·삭제. 모두 executeOperation snapshot 으로
 * 실행 취소에 들어간다. input-handler-table.ts 와 같은 `function f(this: any, …)` 분리 패턴.
 */
import { hyperlinkTarget } from '@/core/hyperlink';
import type { DocumentPosition } from '@/core/types';
import { resolveMemoRange } from '@/memo/memo-range';
import { MemoEngineError, normalizeMemoText } from '@/memo/memo-engine';
import type { MemoEntry } from '@/memo/memo-types';

export type InsertMemoResult =
  | { ok: true; fieldId: number; clamped: boolean }
  | { ok: false; reason: 'no-range' | 'overlap' | 'unsupported' | string };

/** 현재 선택(없으면 캐럿 낱말)에 빈 메모를 단다. */
export function insertMemoAtSelection(this: any, author: string): InsertMemoResult {
  if (!this.canEditHyperlink()) return { ok: false, reason: 'unsupported' };
  const selection = this.hasSelection() ? structuredClone(this.getSelection()) : null;
  const caret: DocumentPosition = this.getCursorPosition();
  const wasm = this.wasm;
  let range;
  try {
    range = resolveMemoRange(selection, caret, (pos) => wasm.getHyperlinkContext(hyperlinkTarget(pos)).text);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'unsupported' };
  }
  if (!range) return { ok: false, reason: 'no-range' };
  let target;
  try {
    target = hyperlinkTarget(range.anchor);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'unsupported' };
  }
  const { start, end, anchor, clampedToFirstParagraph } = range;
  let fieldId = 0;
  let error: string | null = null;
  let overlap = false;
  try {
    this.executeOperation({
      kind: 'snapshot',
      operationType: 'insertMemo',
      selectionBefore: selection ? { ...selection, blockPhase: null } : null,
      operation: (wasm: any) => {
        try {
          fieldId = wasm.insertMemo({ target, start, end, author, text: '' });
        } catch (e) {
          overlap = e instanceof MemoEngineError && e.code === 'memo_overlap';
          error = e instanceof Error ? e.message : String(e);
          return null;
        }
        return { ...anchor, charOffset: end };
      },
    });
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  if (error) return { ok: false, reason: overlap ? 'overlap' : error };
  if (!fieldId) return { ok: false, reason: 'unsupported' };
  return { ok: true, fieldId, clamped: clampedToFirstParagraph };
}

/** 메모 본문 교체. 같은 내용이거나 고칠 수 없는 메모면 기록하지 않고 false. */
export function updateMemoText(this: any, entry: MemoEntry, text: string): boolean {
  if (!entry.editable) return false;
  // 엔진은 줄바꿈을 LF 로 담는다 — 같은 내용이면 실행 취소 기록을 남기지 않는다
  if (normalizeMemoText(text) === normalizeMemoText(entry.text)) return false;
  let changed = false;
  try {
    this.executeOperation({
      kind: 'snapshot',
      operationType: 'updateMemoText',
      operation: (wasm: any) => {
        try {
          wasm.updateMemoText({ fieldId: entry.fieldId, text });
        } catch (e) {
          console.warn('[memo] 본문 변경 실패:', e);
          return null;
        }
        changed = true;
        return this.cursor.getPosition();
      },
    });
  } catch (e) {
    console.warn('[memo] 본문 변경 실패:', e);
  }
  return changed;
}

/** 메모 삭제 — 대상 글자는 남는다. */
export function removeMemo(this: any, entry: MemoEntry): boolean {
  let removed = false;
  try {
    this.executeOperation({
      kind: 'snapshot',
      operationType: 'removeMemo',
      operation: (wasm: any) => {
        wasm.removeMemo({ fieldId: entry.fieldId });
        removed = true;
        return this.cursor.getPosition();
      },
    });
  } catch (e) {
    console.warn('[memo] 삭제 실패:', e);
  }
  return removed;
}
