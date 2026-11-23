/**
 * 엔진 메모 API(getMemoList·insertMemo·insertMemoByPath·setMemoText·removeMemo) 와
 * 메모 UI 사이의 순수 변환 — wasm·DOM 에 의존하지 않는다.
 *
 * `@/` 별칭을 쓰지 않는다: node:test 가 `.ts` 를 그대로 읽는 시험에서 import 한다.
 */
import type { FieldTargetJson, MemoEntry, MemoLocation } from './memo-types.ts';

/** 엔진 `getMemoList` 항목 그대로 */
export interface RawMemo {
  id: number;
  /** 메모 번호(문서 안 순번) */
  index: number;
  /** 댓글이면 부모 메모 id */
  parentId: number | null;
  author: string;
  /** 현지 시각 + `Z`. 모르면 null */
  date: string | null;
  text: string;
  /** body·cell·textbox·header·footnote 등 */
  place: string;
  sectionIndex: number;
  /** 고칠 수 없는 자리(머리말·각주 등)는 null */
  paraIndex: number | null;
  startCharIdx: number | null;
  endCharIdx: number | null;
  path: NonNullable<MemoLocation['path']> | null;
  page: number;
  editable: boolean;
  readOnlyReason: string | null;
}

/**
 * 엔진 목록 → UI 항목. 기준 글자 위치를 모르는 메모(머리말·각주 안 등)는 풍선을 놓을 자리가 없어 뺀다 —
 * 그 메모는 문서에 그대로 남고 저장에도 그대로 실린다.
 */
export function toMemoEntries(raw: readonly RawMemo[]): MemoEntry[] {
  const out: MemoEntry[] = [];
  for (const m of raw) {
    if (m.paraIndex === null || m.startCharIdx === null || m.endCharIdx === null) continue;
    const location: MemoLocation = { sectionIndex: m.sectionIndex, paraIndex: m.paraIndex };
    if (m.path && m.path.length > 0) location.path = m.path;
    out.push({
      fieldId: m.id,
      number: m.index,
      author: m.author,
      createdAt: m.date ?? '',
      text: m.text,
      editable: m.editable,
      readOnlyReason: m.readOnlyReason,
      parentId: m.parentId,
      location,
      startCharIdx: m.startCharIdx,
      endCharIdx: m.endCharIdx,
    });
  }
  return out;
}

/** 범위 필드 대상의 셀 경로 → `insertMemoByPath` 의 path JSON */
export function memoPathJson(target: FieldTargetJson): string {
  return JSON.stringify(
    target.cellPath.map(([controlIndex, cellIndex, cellParaIndex]) => ({ controlIndex, cellIndex, cellParaIndex })),
  );
}

/** 엔진이 거절한 메모 요청 — `code` 는 `memo_overlap` 같은 엔진 코드 */
export class MemoEngineError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'MemoEngineError';
    this.code = code;
  }
}

/** 엔진이 던진 값(`{ok:false,code,message}` JSON 문자열)을 오류 객체로 */
export function toMemoEngineError(thrown: unknown): MemoEngineError {
  if (thrown instanceof MemoEngineError) return thrown;
  const text = thrown instanceof Error ? thrown.message : String(thrown);
  try {
    const parsed = JSON.parse(text) as { code?: unknown; message?: unknown };
    if (typeof parsed.code === 'string') {
      return new MemoEngineError(parsed.code, typeof parsed.message === 'string' ? parsed.message : parsed.code);
    }
  } catch {
    /* JSON 이 아니면 글자 그대로 */
  }
  return new MemoEngineError('memo_unknown', text);
}

/** `{ok:true,id,index}` 응답에서 새 메모 id */
export function insertedMemoId(response: string): number {
  const parsed = JSON.parse(response) as { ok?: boolean; id?: number };
  if (!parsed.ok || typeof parsed.id !== 'number') throw new MemoEngineError('memo_insert_failed', response);
  return parsed.id;
}

/** 엔진은 본문의 CR LF·CR 을 LF 로 바꿔 담는다 — 같은 내용인지 견줄 때 쓴다 */
export function normalizeMemoText(text: string): string {
  return text.split('\r\n').join('\n').split('\r').join('\n');
}
