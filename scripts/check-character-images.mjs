// 네트워크 없이 이미지 파일, 원본 체크섬, 출처 기록과 빌드 결과를 검증합니다.
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const characters = JSON.parse(await readFile('src/data/characters.json', 'utf8'));
const manifest = JSON.parse(await readFile('docs/character-sources.json', 'utf8'));
const checkDist = process.argv.includes('--dist');
const seenIds = new Set();
const seenNames = new Set();
const seenImages = new Set();
let totalBytes = 0;

for (const character of characters) {
  assert(!seenIds.has(character.id), `중복 ID: ${character.id}`);
  assert(!seenNames.has(character.name), `중복 이름: ${character.name}`);
  seenIds.add(character.id);
  seenNames.add(character.name);
  assert(character.seasons.length && character.seasons.every((season) => Number.isInteger(season) && season > 0), `시즌: ${character.name}`);
  assert.equal(new Set(character.seasons).size, character.seasons.length, `중복 시즌: ${character.name}`);
  const source = manifest.characters.find((entry) => entry.id === character.id);
  assert(source, `출처 누락: ${character.name}`);
  assert.match(character.image, /^\/images\/characters\/[a-z0-9/.-]+\.(png|webp|jpg)$/);
  const publicRoot = resolve('public');
  const path = resolve('public', `.${character.image}`);
  assert(path.startsWith(publicRoot + sep), `이미지 경로 이탈: ${character.name}`);
  const bytes = await readFile(path);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert(!seenImages.has(hash), `다른 캐릭터가 같은 이미지를 사용함: ${character.name}`);
  seenImages.add(hash);
  assert(bytes.length > 1000, `비어 있거나 너무 작은 이미지: ${character.name}`);
  if (character.image.endsWith('.png')) {
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.toString('ascii', bytes.length - 8, bytes.length - 4), 'IEND');
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (source.resolutionException) {
      // 작은 공개 원본은 검수 당시의 정확한 크기와 사유를 기록한 경우에만 허용합니다.
      assert.equal(width, source.resolutionException.width);
      assert.equal(height, source.resolutionException.height);
      assert(source.resolutionException.reason && width >= 120 && height >= 120, `해상도 예외 확인 필요: ${character.name}`);
    } else {
      assert(width >= 200 && height >= 200, `해상도 부족: ${character.name}`);
    }
  } else if (character.image.endsWith('.webp')) {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  } else {
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    assert.equal(bytes.subarray(-2).toString('hex'), 'ffd9');
  }
  assert.equal(source.name, character.name);
  assert.equal(source.image, character.image);
  assert.equal(source.sha256, hash, `검수한 이미지와 파일이 달라짐: ${character.name}`);
  assert.equal(source.reviewed, true);
  assert(source.sourceLabel.includes(character.name), `출처 이름 불일치: ${character.name}`);
  assert.match(source.sourcePage, /^https:\/\//);
  assert.match(source.sourceImage, /^https:\/\//);
  if (checkDist) {
    const built = await readFile(resolve('dist', `.${character.image}`));
    assert(bytes.equals(built), `빌드 이미지 누락/불일치: ${character.name}`);
  }
  totalBytes += bytes.length;
}
assert.equal(manifest.characters.length, characters.length);
assert.equal(manifest.expectedNames.length, characters.length + manifest.excluded.length);
assert.equal(new Set(manifest.expectedNames).size, manifest.expectedNames.length, '수록 범위에 중복 이름이 있음');
for (const entry of manifest.excluded) {
  assert(!seenNames.has(entry.name) && entry.reason, `제외 목록 확인 필요: ${entry.name}`);
}
for (const name of manifest.expectedNames) {
  assert(seenNames.has(name) || manifest.excluded.some((entry) => entry.name === name), `목록 누락: ${name}`);
}
for (const [season, names] of Object.entries(manifest.seasonRosters ?? {})) {
  for (const name of names) {
    const character = characters.find((entry) => entry.name === name);
    assert(character?.seasons.includes(Number(season)) || manifest.excluded.some((entry) => entry.name === name && entry.seasons.includes(Number(season))), `시즌 ${season} 목록 누락: ${name}`);
  }
}
console.log(`${characters.length}종: 로컬 이미지·형식·이름·출처·SHA-256·중복 검사 통과 (${(totalBytes / 1024 / 1024).toFixed(2)} MiB)`);
if (checkDist) console.log(`dist 이미지 ${characters.length}개가 public 원본과 일치합니다.`);
