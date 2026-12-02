import { useCallback, useEffect, useRef, useState } from 'react';

export function normalizeSpeech(text) {
  return text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
}

// 이름은 정리 후 완전 일치만 허용합니다. 유사 발음/부분 일치는 사용하지 않습니다.
export function matchSpokenOption(transcript, options) {
  const normalized = normalizeSpeech(transcript);
  const nameMatch = options.find((option) => normalizeSpeech(option.name) === normalized);
  if (nameMatch) return nameMatch;
  const numbers = [
    ['1', '1번', '일', '일번', '한번', '하나', '첫번째'],
    ['2', '2번', '이', '이번', '두번', '둘', '두번째'],
    ['3', '3번', '삼', '삼번', '세번', '셋', '세번째'],
    ['4', '4번', '사', '사번', '네번', '넷', '네번째'],
  ];
  const index = numbers.findIndex((aliases) => aliases.includes(normalized));
  return index >= 0 ? options[index] ?? null : null;
}

const getRecognition = () => typeof window === 'undefined' ? null
  : window.SpeechRecognition || window.webkitSpeechRecognition;

// 세션 토큰과 문제 토큰을 각각 검사해 늦게 도착한 결과가 채점되지 않게 합니다.
export function useSpeechAnswer({ questionKey, options, onAnswer }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [message, setMessage] = useState('');
  const session = useRef(0);
  const recognition = useRef(null);
  const currentQuestion = useRef(questionKey);
  currentQuestion.current = questionKey;
  const supported = Boolean(getRecognition());

  const stop = useCallback(() => {
    session.current += 1;
    const active = recognition.current;
    recognition.current = null;
    if (active) {
      active.onresult = null;
      active.onerror = null;
      active.onend = null;
      try { active.abort(); } catch { /* 이미 종료된 인식은 무시 */ }
    }
    setListening(false);
  }, []);

  useEffect(() => {
    stop();
    setTranscript('');
    setMessage('');
    return stop;
  }, [questionKey, stop]);

  function start() {
    stop();
    setTranscript('');
    setMessage('');
    const Recognition = getRecognition();
    if (!Recognition) {
      setMessage('이 브라우저는 음성을 지원하지 않아요. 보기 버튼을 눌러 주세요.');
      return;
    }
    const token = session.current;
    const key = questionKey;
    const isCurrent = () => token === session.current && key === currentQuestion.current;
    let received = false;
    let failed = false;
    try {
      const active = new Recognition();
      recognition.current = active;
      active.lang = 'ko-KR';
      active.continuous = false;
      active.interimResults = false;
      active.maxAlternatives = 1;
      active.onresult = (event) => {
        if (!isCurrent()) return;
        const result = event.results[event.resultIndex ?? 0];
        if (!result?.isFinal) return;
        received = true;
        const text = result[0].transcript;
        setTranscript(text);
        const selected = matchSpokenOption(text, options);
        stop();
        if (selected) onAnswer(selected.id, key);
        else setMessage('보기와 일치하지 않아요. 다시 말하거나 버튼을 눌러 주세요.');
      };
      active.onerror = (event) => {
        if (!isCurrent()) return;
        failed = true;
        const errors = {
          'not-allowed': '마이크 권한이 필요해요. 보기 버튼으로 계속할 수 있어요.',
          'service-not-allowed': '음성 인식을 사용할 수 없어요. 보기 버튼을 눌러 주세요.',
          'audio-capture': '마이크를 찾지 못했어요. 보기 버튼을 눌러 주세요.',
          'no-speech': '목소리를 듣지 못했어요. 다시 말하거나 버튼을 눌러 주세요.',
          network: '음성 서비스에 연결하지 못했어요. 보기 버튼을 눌러 주세요.',
        };
        setMessage(errors[event.error] || '음성 인식이 중단됐어요. 다시 말하거나 버튼을 눌러 주세요.');
        stop();
      };
      active.onend = () => {
        if (!isCurrent()) return;
        if (!received && !failed) setMessage('목소리를 듣지 못했어요. 다시 말하거나 버튼을 눌러 주세요.');
        stop();
      };
      setListening(true);
      active.start();
    } catch {
      stop();
      setMessage('음성 인식을 시작하지 못했어요. 보기 버튼을 눌러 주세요.');
    }
  }

  return { supported, listening, transcript, message, start, stop };
}
