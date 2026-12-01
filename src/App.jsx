import { useCallback, useEffect, useRef, useState } from 'react';
import GameCanvas from './components/GameCanvas.jsx';
import Hud from './components/Hud.jsx';
import Overlay from './components/Overlay.jsx';
import QuizOverlay from './components/QuizOverlay.jsx';
import { createTriviaDeck } from './game/trivia.js';
import { H } from './game/engine.js';

const BEST_KEY = 'cc_best';
const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};
const saveBest = (v) => {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* storage unavailable */
  }
};

// Fill the whole window: height is always H logical units, and the world
// width stretches to match the window's shape.
function useViewport() {
  const calc = () => {
    const scale = window.innerHeight / H;
    return { scale, width: Math.round(window.innerWidth / scale) };
  };
  const [view, setView] = useState(calc);
  useEffect(() => {
    let t;
    // debounce: the cliff texture is regenerated when the width changes
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => setView(calc()), 120);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return view;
}

export default function App() {
  const engineRef = useRef(null);
  const { scale, width } = useViewport();
  const [hud, setHud] = useState({ phase: 'title', height: 0, maxHeight: 0, catches: 0 });
  const [best, setBest] = useState(readBest);
  const [question, setQuestion] = useState(null);
  const nextQuestion = useRef(createTriviaDeck());
  const phaseRef = useRef('title');

  const onHud = useCallback((next) => {
    // the rope just caught a fall: pull a fresh trivia question
    if (next.phase === 'quiz' && phaseRef.current !== 'quiz') setQuestion(nextQuestion.current());
    phaseRef.current = next.phase;
    setHud(next);
    if (next.phase === 'over') {
      setBest((b) => {
        const nb = Math.max(b, next.maxHeight);
        if (nb !== b) saveBest(nb);
        return nb;
      });
    }
  }, []);

  const start = useCallback(() => engineRef.current?.start(), []);
  const answerQuiz = useCallback((correct) => engineRef.current?.answerQuiz(correct), []);

  // keyboard controls
  useEffect(() => {
    const handle = (down) => (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        engineRef.current?.setKey('left', down);
        e.preventDefault();
      } else if (k === 'arrowright' || k === 'd') {
        engineRef.current?.setKey('right', down);
        e.preventDefault();
      } else if (down && (k === ' ' || k === 'enter') && ['title', 'over'].includes(engineRef.current?.phase)) {
        e.preventDefault();
        start();
      }
    };
    const kd = handle(true);
    const ku = handle(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [start]);

  // touch / mouse: hold left or right half of the screen
  const padProps = (dir) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      engineRef.current?.setKey(dir, true);
    },
    onPointerUp: () => engineRef.current?.setKey(dir, false),
    onPointerCancel: () => engineRef.current?.setKey(dir, false),
    onPointerLeave: () => engineRef.current?.setKey(dir, false),
  });

  return (
    <div className="stage">
      <GameCanvas engineRef={engineRef} onHud={onHud} scale={scale} width={width} />

      {['play', 'falling', 'quiz', 'dropping'].includes(hud.phase) && (
        <Hud height={hud.height} best={best} catches={hud.catches} />
      )}

      {hud.phase === 'play' && (
        <>
          <div className="pads">
            <div className="pad" {...padProps('left')}>
              <span>◀</span>
            </div>
            <div className="pad" {...padProps('right')}>
              <span>▶</span>
            </div>
          </div>
        </>
      )}

      {hud.phase === 'quiz' && question && (
        <QuizOverlay key={question.q} question={question} catchesLeft={hud.catches} onDone={answerQuiz} />
      )}

      {hud.phase === 'title' && (
        <Overlay
          title="Climbing Club"
          lines={[
            'Climb as high as you can and dodge the falling rocks',
            'Pass close to bolts to clip a quickdraw',
            'If a rock hits you, your highest quickdraw catches you: get the climbing question wrong and it comes out',
            'Hit with no quickdraws clipped = game over',
            '← → or A / D · hold left / right on touch',
          ]}
          buttonLabel="Start climbing"
          onStart={start}
        />
      )}

      {hud.phase === 'over' && (
        <Overlay
          title="Rockfall!"
          lines={['A rock got you with no quickdraw to catch you!', `You climbed ${hud.maxHeight} m`, `Best: ${best} m`]}
          buttonLabel="Climb again"
          onStart={start}
        />
      )}
    </div>
  );
}
