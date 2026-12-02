import { useEffect, useRef, useState } from "react";
import characters from "./data/characters.json";
import { imageUrl } from "./assets.js";
import { countError, createRound } from "./game.js";
import { useSpeechAnswer } from "./speech.js";

// 시작 화면의 이름 학습용 목록을 숨기려면 false로 바꾸세요.
const SHOW_CHARACTER_GALLERY = true;

function Sparkle({ className = "" }) {
  return (
    <span aria-hidden="true" className={`sparkle ${className}`}>
      ✦
    </span>
  );
}

function CharacterImage({ character, revealName = false, ...props }) {
  return (
    <img
      src={imageUrl(character.image)}
      alt={revealName ? character.name : "이 친구의 이름은 무엇일까요?"}
      {...props}
    />
  );
}

function CharacterGallery() {
  return (
    <details className="sample-gallery">
      <summary>
        캐릭터 보기{" "}
        <span className="summary-hint">등록된 친구 {characters.length}명</span>
      </summary>
      <p className="sample-note">시즌 1~7 티니핑 친구들의 이름을 먼저 익혀요.</p>
      <div className="sample-grid">
        {characters.map((character) => (
          <figure key={character.id}>
            <CharacterImage character={character} revealName loading="lazy" />
            <figcaption>{character.name}</figcaption>
          </figure>
        ))}
      </div>
    </details>
  );
}

function Microphone() {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
    </svg>
  );
}

function Quiz({ round, index, roundId, onAnswer, onNext }) {
  const question = round[index];
  const questionKey = `${roundId}:${index}`;
  const [selectedId, setSelectedId] = useState(null);
  const [answered, setAnswered] = useState(false);
  const locked = useRef(false);
  const heading = useRef(null);

  function selectAnswer(id, sourceKey = questionKey) {
    if (
      locked.current ||
      sourceKey !== questionKey ||
      !question.options.some((option) => option.id === id)
    )
      return;
    speech.stop();
    setSelectedId(id);
  }

  function confirmAnswer() {
    if (locked.current || selectedId === null) return;
    locked.current = true;
    speech.stop();
    setAnswered(true);
    onAnswer(selectedId === question.character.id);
  }

  const speech = useSpeechAnswer({
    questionKey,
    options: question.options,
    onAnswer: selectAnswer,
  });
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const correct = selectedId === question.character.id;
  const selectedName = question.options.find((option) => option.id === selectedId)?.name;

  return (
    <section className="quiz-screen" aria-label="티니핑 퀴즈">
      <div className="progress-heading">
        <span className="eyebrow">이름을 맞혀 봐!</span>
        <span className="count">
          <strong>{index + 1}</strong> / {round.length}
        </span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-label="문제 진행"
        aria-valuemin={0}
        aria-valuemax={round.length}
        aria-valuenow={index + 1}
      >
        <span style={{ width: `${((index + 1) / round.length) * 100}%` }} />
      </div>
      <h1 ref={heading} tabIndex={-1}>
        나는 누구일까요?
      </h1>
      <div className="portrait-stage">
        <Sparkle className="portrait-sparkle" />
        <CharacterImage character={question.character} />
      </div>
      <div className="options" aria-label="이름 보기">
        {question.options.map((option, optionIndex) => {
          const isAnswer = answered && option.id === question.character.id;
          const isWrong = answered && option.id === selectedId && !correct;
          const isSelected = !answered && option.id === selectedId;
          return (
            <button
              key={option.id}
              type="button"
              className={`option ${isSelected ? "is-selected" : ""} ${isAnswer ? "is-correct" : ""} ${isWrong ? "is-wrong" : ""}`}
              aria-pressed={option.id === selectedId}
              disabled={answered}
              onClick={() => selectAnswer(option.id)}
            >
              <span className="option-number">{optionIndex + 1}</span>
              <span>{option.name}</span>
              {isSelected && <span className="option-status">✓ 선택</span>}
              {isAnswer && <span className="option-status">✓ 정답</span>}
              {isWrong && <span className="option-status">✕ 선택</span>}
            </button>
          );
        })}
      </div>
      <div className="speech-area">
        <button
          className={`speech-button ${speech.listening ? "is-listening" : ""}`}
          type="button"
          disabled={answered || !speech.supported || speech.listening}
          onClick={speech.start}
        >
          <Microphone />
          {speech.listening ? "듣고 있어요" : "말하기"}
        </button>
        <p className="speech-hint">
          {speech.supported
            ? "이름이나 보기 번호를 말해 주세요."
            : "이 브라우저는 음성을 지원하지 않아요. 보기 버튼을 눌러 주세요."}
        </p>
        <div className="speech-status" role="status" aria-live="polite">
          {speech.listening && <p>듣고 있어요. 천천히 말해 주세요!</p>}
          {speech.transcript && (
            <p className="transcript">들은 말: “{speech.transcript}”</p>
          )}
          {speech.message && <p>{speech.message}</p>}
        </div>
      </div>
      {!answered && (
        <div className="confirm-area">
          <p className="selection-hint" role="status">
            {selectedName
              ? `${selectedName}을 선택했어요. 확인을 눌러 주세요.`
              : "답을 고른 뒤 확인을 눌러 주세요."}
          </p>
          <button
            className="primary-button"
            type="button"
            disabled={selectedId === null}
            onClick={confirmAnswer}
          >
            확인
          </button>
        </div>
      )}
      {answered && (
        <div className={`feedback ${correct ? "correct" : "wrong"}`}>
          <div role="status">
            <strong>
              {correct
                ? "정답이에요! 참 잘했어요 ✨"
                : "아쉬워요! 다음엔 맞힐 수 있어요."}
            </strong>
            {!correct && (
              <p>
                정답은 <b>{question.character.name}</b>이에요.
              </p>
            )}
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              speech.stop();
              onNext();
            }}
          >
            {index === round.length - 1 ? "결과 보기" : "다음 문제"}
          </button>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [screen, setScreen] = useState("start");
  const [count, setCount] = useState("5");
  const [round, setRound] = useState([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [roundId, setRoundId] = useState(0);
  const screenHeading = useRef(null);
  const error = countError(count, characters.length);
  useEffect(() => {
    screenHeading.current?.focus();
  }, [screen]);

  function startGame(event) {
    event.preventDefault();
    if (error) return;
    setRound(createRound(characters, Number(count)));
    setScore(0);
    setIndex(0);
    setRoundId((value) => value + 1);
    setScreen("quiz");
  }

  function goHome() {
    setScreen("start");
    setRound([]);
    setIndex(0);
    setScore(0);
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand-home" type="button" onClick={goHome} title="메인 화면으로 돌아가기">
          <img className="brand-mark" src={imageUrl(characters[0].image)} alt="" />
          <span>티니핑 놀이터</span>
        </button>
      </header>
      <main>
        {screen === "start" && (
          <section className="start-screen">
            <div className="intro">
              <span className="eyebrow intro-badge">
                작은 친구들과 함께하는 퀴즈
              </span>
              <h1 ref={screenHeading} tabIndex={-1}>
                반가워, <span>티니핑!</span>
              </h1>
              <p className="game-title">티니핑 맞추기</p>
              <p className="intro-copy">
                그림을 보고 이름을 골라요.
                <br />
                목소리로 이름을 불러 줘도 좋아요!
              </p>
            </div>
            <div className="friends-stage" aria-hidden="true">
              <Sparkle className="sparkle-left" />
              <img
                className="friend side-friend left-friend"
                src={imageUrl(characters[3].image)}
                alt=""
              />
              <img
                className="friend center-friend"
                src={imageUrl(characters[0].image)}
                alt=""
              />
              <img
                className="friend side-friend right-friend"
                src={imageUrl(characters[1].image)}
                alt=""
              />
              <Sparkle className="sparkle-right" />
            </div>
            <form className="start-form" onSubmit={startGame} noValidate>
              <div className="count-field">
                <label htmlFor="question-count">몇 문제를 풀어 볼까요?</label>
                <div className="count-input-row">
                  <div className="number-input">
                    <input
                      id="question-count"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max={characters.length}
                      step="1"
                      value={count}
                      onChange={(event) => setCount(event.target.value)}
                      aria-invalid={Boolean(error)}
                      aria-describedby="count-range count-error"
                    />
                    <span>문제</span>
                  </div>
                  <span id="count-range">
                    현재 최대 {characters.length}문제
                  </span>
                </div>
              </div>
              <p className="input-error" id="count-error" aria-live="polite">
                {error || "준비됐나요? 함께 시작해요!"}
              </p>
              <button
                className="primary-button"
                type="submit"
                disabled={Boolean(error)}
              >
                게임 시작 <span aria-hidden="true">✦</span>
              </button>
              <p className="form-caption">천천히 생각해도 괜찮아요.</p>
            </form>
            {SHOW_CHARACTER_GALLERY && <CharacterGallery />}
          </section>
        )}
        {screen === "quiz" && (
          <Quiz
            key={`${roundId}:${index}`}
            round={round}
            index={index}
            roundId={roundId}
            onAnswer={(correct) => {
              if (correct) setScore((value) => value + 1);
            }}
            onNext={() => {
              if (index + 1 === round.length) setScreen("result");
              else setIndex((value) => value + 1);
            }}
          />
        )}
        {screen === "result" && (
          <section className="result-screen">
            <span className="eyebrow intro-badge">
              오늘의 이름 맞히기 완료!
            </span>
            <div className="result-art" aria-hidden="true">
              <Sparkle />
              <img src={imageUrl(characters[5].image)} alt="" />
              <Sparkle />
            </div>
            <h1 ref={screenHeading} tabIndex={-1}>
              {round.length}문제 중<br />
              <span>{score}문제 정답!</span>
            </h1>
            <p className="result-copy">
              {score === round.length
                ? "모두 맞혔어요! 티니핑을 정말 잘 아는군요."
                : "함께해서 즐거웠어요. 한 번 더 만나 볼까요?"}
            </p>
            <div className="score-card">
              <span>내가 맞힌 티니핑</span>
              <strong>
                {score}
                <small> / {round.length}</small>
              </strong>
              <span aria-hidden="true">✦</span>
            </div>
            <button
              className="primary-button"
              type="button"
              onClick={goHome}
            >
              다시 하기
            </button>
            <p className="form-caption">문제 수를 바꿔서 또 놀 수 있어요.</p>
          </section>
        )}
      </main>
      <footer></footer>
    </div>
  );
}
