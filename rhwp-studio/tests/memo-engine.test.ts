import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MemoEngineError,
  insertedMemoId,
  memoPathJson,
  normalizeMemoText,
  toMemoEngineError,
  toMemoEntries,
  type RawMemo,
} from '../src/memo/memo-engine.ts';

const raw = (over: Partial<RawMemo>): RawMemo => ({
  id: 7, index: 1, parentId: null, author: '홍길동', date: '2026-11-08T23:31:20Z', text: '확인',
  place: 'body', sectionIndex: 0, paraIndex: 3, startCharIdx: 2, endCharIdx: 5, path: null,
  page: 1, editable: true, readOnlyReason: null, ...over,
});

test('toMemoEntries 는 엔진 목록을 UI 항목으로 옮긴다(id→fieldId, index→number, date→createdAt)', () => {
  const [m] = toMemoEntries([raw({})]);
  assert.deepEqual(m, {
    fieldId: 7, number: 1, author: '홍길동', createdAt: '2026-11-08T23:31:20Z', text: '확인',
    editable: true, readOnlyReason: null, parentId: null,
    location: { sectionIndex: 0, paraIndex: 3 }, startCharIdx: 2, endCharIdx: 5,
  });
});

test('toMemoEntries 는 셀·글상자 경로를 location.path 로 싣고, 날짜가 없으면 빈 문자열로 둔다', () => {
  const path: RawMemo['path'] = [
    { type: 'cell', controlIndex: 0, cellIndex: 2, paraIndex: 1 },
    { type: 'textbox', controlIndex: 1, paraIndex: 0 },
  ];
  const [m] = toMemoEntries([raw({ path, date: null, place: 'cell', editable: false, readOnlyReason: 'protected', parentId: 4 })]);
  assert.deepEqual(m.location, { sectionIndex: 0, paraIndex: 3, path });
  assert.equal(m.createdAt, '');
  assert.equal(m.editable, false);
  assert.equal(m.readOnlyReason, 'protected');
  assert.equal(m.parentId, 4);
});

test('toMemoEntries 는 기준 글자 위치를 모르는 메모(머리말·각주 안 등)를 뺀다', () => {
  const out = toMemoEntries([
    raw({ id: 1 }),
    raw({ id: 2, place: 'header', paraIndex: null, startCharIdx: null, endCharIdx: null }),
    raw({ id: 3, startCharIdx: 4, endCharIdx: 4 }),
  ]);
  // 범위가 0 인 메모(id 3)는 남는다 — 지우는 것은 엔진의 몫이다
  assert.deepEqual(out.map((m) => m.fieldId), [1, 3]);
});

test('memoPathJson 은 셀 경로를 insertMemoByPath 의 path JSON 으로 바꾼다', () => {
  assert.equal(
    memoPathJson({ section: 0, para: 3, cellPath: [[0, 2, 1], [1, 0, 0]] }),
    '[{"controlIndex":0,"cellIndex":2,"cellParaIndex":1},{"controlIndex":1,"cellIndex":0,"cellParaIndex":0}]',
  );
  assert.equal(memoPathJson({ section: 0, para: 3, cellPath: [] }), '[]');
});

test('toMemoEngineError 는 엔진의 {ok:false,code,message} 를 코드가 있는 오류로 바꾼다', () => {
  const e = toMemoEngineError('{"ok":false,"code":"memo_overlap","message":"이미 메모가 있는 범위"}');
  assert.ok(e instanceof MemoEngineError);
  assert.equal(e.code, 'memo_overlap');
  assert.equal(e.message, '이미 메모가 있는 범위');
  assert.equal(toMemoEngineError(new Error('boom')).code, 'memo_unknown');
  assert.equal(toMemoEngineError('글자 그대로').message, '글자 그대로');
  assert.equal(toMemoEngineError(e), e);
});

test('insertedMemoId 는 {ok:true,id,index} 에서 id 를 꺼내고, 그 밖의 응답은 던진다', () => {
  assert.equal(insertedMemoId('{"ok":true,"id":12,"index":3}'), 12);
  assert.throws(() => insertedMemoId('{"ok":false}'), MemoEngineError);
});

test('normalizeMemoText 는 CR LF·CR 을 LF 로 맞춘다', () => {
  assert.equal(normalizeMemoText('a\r\nb\rc\nd'), 'a\nb\nc\nd');
});

test('다리는 엔진 메모 API 만 부르고, 입력 처리기는 실행 취소 snapshot 안에서 다리를 부른다', () => {
  const bridge = readFileSync(new URL('../src/core/wasm-bridge.ts', import.meta.url), 'utf8');
  assert.match(bridge, /this\.doc\.insertMemo\(section, para, opts\.start, opts\.end, input\)/);
  assert.match(bridge, /this\.doc\.insertMemoByPath\(section, para, memoPathJson\(opts\.target\)/);
  assert.match(bridge, /this\.doc\.setMemoText\(opts\.fieldId, opts\.text\)/);
  assert.match(bridge, /this\.doc\.removeMemo\(opts\.fieldId\)/);
  assert.doesNotMatch(bridge, /MemoEx\b/);
  const handler = readFileSync(new URL('../src/engine/input-handler-memo.ts', import.meta.url), 'utf8');
  assert.equal((handler.match(/kind: 'snapshot'/g) ?? []).length, 3);
  assert.match(handler, /e\.code === 'memo_overlap'/);
});

test('main 은 범위 0 메모를 따로 지우지 않는다 — 기준 글자가 지워진 메모는 엔진이 같은 편집에서 지운다', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /collapsedMemos|memoProtectedIds/);
  assert.match(main, /eventBus\.on\('history-jumped', memoRefresh\)/);
});
