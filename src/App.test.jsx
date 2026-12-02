import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { existsSync } from 'node:fs';
import App from './App.jsx';
import characters from './data/characters.json';
import { countError, createRound } from './game.js';
import { matchSpokenOption } from './speech.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function start(count = 1) {
  fireEvent.change(screen.getByLabelText('몇 문제를 풀어 볼까요?'), { target: { value: String(count) } });
  fireEvent.click(screen.getByRole('button', { name: /게임 시작/ }));
}
function currentCharacter() {
  const image = screen.getByAltText('이 친구의 이름은 무엇일까요?');
  return characters.find((character) => character.image === image.getAttribute('src'));
}
function answerCorrectly() {
  const character = currentCharacter();
  fireEvent.click(screen.getByRole('button', { name: new RegExp(character.name) }));
  fireEvent.click(screen.getByRole('button', { name: '확인' }));
  return character.id;
}
function emitResult(callback, transcript) {
  const result = [{ transcript }];
  result.isFinal = true;
  act(() => callback({ resultIndex: 0, results: [result] }));
}

describe('데이터와 문제 구성', () => {
  it('중복 ID/이름이 없고 모든 로컬 그림이 존재한다', () => {
    expect(new Set(characters.map((c) => c.id)).size).toBe(characters.length);
    expect(new Set(characters.map((c) => c.name)).size).toBe(characters.length);
    for (const character of characters) {
      expect(character.seasons.length).toBeGreaterThan(0);
      expect(existsSync(`public${character.image}`)).toBe(true);
      expect(character.image).toMatch(/^\/images\/characters\/[a-z0-9/.-]+\.(png|webp|jpg)$/);
    }
  });
  it('최대 라운드를 반복 생성해도 문제/보기 중복 없이 정답이 정확히 하나다', () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const round = createRound(characters, characters.length);
      expect(new Set(round.map((q) => q.character.id)).size).toBe(characters.length);
      for (const question of round) {
        expect(question.options).toHaveLength(4);
        expect(new Set(question.options.map((c) => c.id)).size).toBe(4);
        expect(question.options.filter((c) => c.id === question.character.id)).toHaveLength(1);
      }
    }
  });
  it('시즌 1~7을 포함하고 재등장 캐릭터는 한 항목으로 관리한다', () => {
    expect([...new Set(characters.flatMap((c) => c.seasons))].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const [name, seasons] of [['하츄핑', [1, 2, 3, 4, 5, 6, 7]], ['해핑', [1, 6]], ['포실핑', [4, 6]], ['깡총핑', [5, 6]]]) {
      const matching = characters.filter((c) => c.name === name);
      expect(matching).toHaveLength(1);
      expect(matching[0].seasons).toEqual(seasons);
    }
  });
  it.each(['', ' ', '0', '-1', '1.5', String(characters.length + 1), 'abc'])('잘못된 문제 수 %j를 거부한다', (value) => {
    expect(countError(value, characters.length)).not.toBe('');
  });
  it('새 JSON 항목이 추가되면 최대 수와 출제에 포함된다', () => {
    const expanded = [...characters, { id: 'new', name: '새친구핑', seasons: [2, 3], image: '/images/characters/new.png' }];
    expect(countError(String(expanded.length), expanded.length)).toBe('');
    expect(createRound(expanded, expanded.length).some((q) => q.character.id === 'new')).toBe(true);
  });
});

describe('화면과 라운드', () => {
  it('기본 5문제이며 잘못된 입력은 시작할 수 없다', () => {
    render(<App />);
    const input = screen.getByLabelText('몇 문제를 풀어 볼까요?');
    expect(input.value).toBe('5');
    expect(input.max).toBe(String(characters.length));
    expect(screen.getByText(`현재 최대 ${characters.length}문제`)).toBeTruthy();
    for (const value of ['', '0', '-1', '2.5', String(characters.length + 1)]) {
      fireEvent.change(input, { target: { value } });
      expect(screen.getByRole('button', { name: /게임 시작/ }).disabled).toBe(true);
    }
  });
  it('1문제 라운드, 선택 잠금, 결과, 다시 하기, 새 점수를 확인한다', () => {
    render(<App />);
    start();
    answerCorrectly();
    expect(screen.getByText(/정답이에요/)).toBeTruthy();
    expect(within(screen.getByLabelText('이름 보기')).getAllByRole('button').every((button) => button.disabled)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1문제 중1문제 정답!');
    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }));
    start();
    const correct = currentCharacter();
    const wrong = within(screen.getByLabelText('이름 보기')).getAllByRole('button').find((button) => !button.textContent.includes(correct.name));
    fireEvent.click(wrong);
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByText(/정답은/).textContent).toContain(correct.name);
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1문제 중0문제 정답!');
  });
  it('등록된 전체 캐릭터 수만큼 중복 없이 끝까지 진행한다', () => {
    render(<App />);
    const max = characters.length;
    start(max);
    const seen = new Set();
    for (let index = 0; index < max; index += 1) {
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(index + 1));
      seen.add(answerCorrectly());
      fireEvent.click(screen.getByRole('button', { name: index === max - 1 ? '결과 보기' : '다음 문제' }));
    }
    expect(seen.size).toBe(max);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${max}문제 중${max}문제 정답!`);
  }, 30000);
  it('캐릭터 목록은 등록된 실제 이미지와 이름을 보여준다', () => {
    render(<App />);
    const gallery = screen.getByText('캐릭터 보기').closest('details');
    fireEvent.click(gallery.querySelector('summary'));
    expect(gallery.open).toBe(true);
    const images = within(gallery).getAllByRole('img');
    expect(images).toHaveLength(characters.length);
    for (const character of characters) {
      expect(within(gallery).getByAltText(character.name).getAttribute('src')).toBe(character.image);
    }
    expect(screen.queryByText(/임시 그림/)).toBeNull();
  });
  it('답을 바꿀 수 있고 확인 버튼을 눌러야 한 번만 채점한다', () => {
    render(<App />); start();
    const confirm = screen.getByRole('button', { name: '확인' });
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(screen.queryByText(/정답이에요/)).toBeNull();
    const correct = currentCharacter();
    const options = within(screen.getByLabelText('이름 보기')).getAllByRole('button');
    const wrong = options.find((button) => !button.textContent.includes(correct.name));
    fireEvent.click(wrong);
    expect(wrong.getAttribute('aria-pressed')).toBe('true');
    expect(confirm.disabled).toBe(false);
    expect(screen.queryByText(/정답은/)).toBeNull();
    const correctButton = screen.getByRole('button', { name: new RegExp(correct.name) });
    fireEvent.click(correctButton);
    expect(wrong.getAttribute('aria-pressed')).toBe('false');
    expect(correctButton.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: '결과 보기' })).toBeNull();
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(options.every((button) => button.disabled)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1문제 중1문제 정답!');
  });
  it('상단 제목으로 퀴즈와 결과에서 메인으로 돌아간다', () => {
    render(<App />);
    expect(screen.queryByText('이름 맞히기 놀이')).toBeNull();
    const home = screen.getByRole('button', { name: '티니핑 놀이터' });
    expect(home.querySelector('img').getAttribute('src')).toBe(characters[0].image);
    start();
    expect(screen.queryByText('반가워, 내 이름을 불러 줘!')).toBeNull();
    fireEvent.click(home);
    expect(screen.getByRole('button', { name: /게임 시작/ })).toBeTruthy();
    start(); answerCorrectly();
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    fireEvent.click(home);
    expect(screen.getByLabelText('몇 문제를 풀어 볼까요?')).toBeTruthy();
    start();
    expect(screen.getByRole('button', { name: '확인' }).disabled).toBe(true);
  });
});

describe('음성 파싱', () => {
  const options = [characters[1], characters[0], characters[2], characters[3]];
  it.each(['하츄핑', '하 츄 핑!', '2번', '이 번', '２번'])('%s는 두 번째 보기에만 대응한다', (text) => {
    expect(matchSpokenOption(text, options)?.id).toBe('hachuping');
  });
  it.each(['하추핑', '하츄핑인 것 같아', '5번', '아무거나', ''])('%s는 임의로 선택하지 않는다', (text) => {
    expect(matchSpokenOption(text, options)).toBeNull();
  });
});

describe('음성 세션 모의 검증 (실제 마이크 아님)', () => {
  let instances;
  beforeEach(() => {
    instances = [];
    class MockRecognition {
      start = vi.fn();
      abort = vi.fn();
      constructor() { instances.push(this); }
    }
    vi.stubGlobal('SpeechRecognition', MockRecognition);
  });
  it('음성으로 선택한 답도 확인 버튼을 눌러야 채점한다', () => {
    render(<App />); start();
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    expect(screen.getByRole('button', { name: '듣고 있어요' })).toBeTruthy();
    expect(instances[0].lang).toBe('ko-KR');
    emitResult(instances[0].onresult, '모르는 친구');
    expect(screen.getByText(/들은 말/).textContent).toContain('모르는 친구');
    expect(screen.queryByRole('button', { name: '결과 보기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    emitResult(instances[1].onresult, currentCharacter().name);
    expect(screen.queryByText(/정답이에요/)).toBeNull();
    expect(screen.getByRole('button', { name: '확인' }).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByText(/정답이에요/)).toBeTruthy();
  });
  it('버튼 선택 뒤와 다음 문제에서 도착한 이전 음성 결과를 무시한다', () => {
    render(<App />); start(2);
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    const lateResult = instances[0].onresult;
    const oldName = currentCharacter().name;
    answerCorrectly();
    emitResult(lateResult, oldName);
    fireEvent.click(screen.getByRole('button', { name: '다음 문제' }));
    emitResult(lateResult, currentCharacter().name);
    expect(screen.queryByRole('button', { name: '결과 보기' })).toBeNull();
    answerCorrectly();
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2문제 중2문제 정답!');
  });
  it('마이크 권한 거부 후에도 버튼으로 끝까지 플레이한다', () => {
    render(<App />); start();
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    act(() => instances[0].onerror({ error: 'not-allowed' }));
    expect(screen.getByText(/마이크 권한이 필요해요/)).toBeTruthy();
    answerCorrectly();
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(screen.getByRole('button', { name: '다시 하기' })).toBeTruthy();
  });
  it('선택 직후와 메인으로 돌아간 뒤 늦게 온 음성은 선택을 바꾸지 않는다', () => {
    render(<App />); start();
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    const lateResult = instances[0].onresult;
    const options = within(screen.getByLabelText('이름 보기')).getAllByRole('button');
    fireEvent.click(options[0]);
    emitResult(lateResult, '2번');
    expect(options[0].getAttribute('aria-pressed')).toBe('true');
    expect(options[1].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: '말하기' }));
    const afterHome = instances[1].onresult;
    fireEvent.click(screen.getByRole('button', { name: '티니핑 놀이터' }));
    expect(instances[1].abort).toHaveBeenCalled();
    start();
    emitResult(afterHome, '1번');
    expect(screen.getByRole('button', { name: '확인' }).disabled).toBe(true);
  });
  it('미지원 브라우저에서도 버튼으로 플레이한다', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    render(<App />); start();
    expect(screen.getByRole('button', { name: '말하기' }).disabled).toBe(true);
    expect(screen.getByText(/이 브라우저는 음성을 지원하지 않아요/)).toBeTruthy();
    answerCorrectly();
    expect(screen.getByRole('button', { name: '결과 보기' })).toBeTruthy();
  });
});
