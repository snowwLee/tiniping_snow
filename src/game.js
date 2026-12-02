// Fisher–Yates: 원본 데이터는 바꾸지 않습니다.
export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function countError(value, max) {
  if (String(value).trim() === '') return '문제 수를 입력해 주세요.';
  const count = Number(value);
  if (!Number.isInteger(count)) return '소수 없이 숫자로 입력해 주세요.';
  if (count < 1 || count > max) return `1부터 ${max}까지 입력해 주세요.`;
  return '';
}

export function createRound(characters, count) {
  if (characters.length < 4) throw new Error('보기 4개를 만들려면 캐릭터가 4명 이상 필요합니다.');
  if (countError(count, characters.length)) throw new Error('문제 수가 올바르지 않습니다.');
  return shuffle(characters).slice(0, count).map((character) => ({
    character,
    options: shuffle([
      character,
      ...shuffle(characters.filter((other) => other.id !== character.id)).slice(0, 3),
    ]),
  }));
}
