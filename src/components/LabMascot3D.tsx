import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

interface LabMascot3DProps {
  src?: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  variant?: 'home' | 'login';
}

interface ModelViewerElement extends HTMLElement {
  timeScale?: number;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  symbol: string;
  color: string;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': Record<string, unknown>;
    }
  }
}

const HOME_QUOTES = [
  '今天也要實驗順利喔！',
  '13C 回收率記得看 40%–130% 唷！',
  'R² ≥ 0.995 才是乖寶寶 ✨',
  'QC 前 20 筆基準線建好了嗎？',
  '累了喝口水再繼續分析吧～',
  '有疑問隨時可以問小助手喔！',
];

const LOGIN_QUOTES = [
  '嗨！登入就能進實驗室囉～',
  '顯微鏡已經準備好幫你把關了！',
  '今天要算戴奧辛還是畫管制圖？',
  '歡迎回來！祝你實驗一次過 ✨',
];

const PARTICLE_SYMBOLS = ['♥', '✦', '●', '✿', '○'];
const PARTICLE_COLORS = ['#e08a89', '#f2cf7e', '#8bb0c9', '#88b39c', '#b7a6c9'];

function playPopSound(audioCtxRef: React.MutableRefObject<AudioContext | null>) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {
    // 瀏覽器阻擋音效時靜默略過
  }
}

export function LabMascot3D({
  src = './models/lab-mascot.glb',
  alt = '莫蘭迪可愛實驗室 3D 小天地',
  className,
  style,
  variant = 'home',
}: LabMascot3DProps) {
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const quoteIdxRef = useRef<number>(0);

  const [bouncing, setBouncing] = useState(false);
  const [quote, setQuote] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [soundOn, setSoundOn] = useState(true);
  const [orbit, setOrbit] = useState('0deg 76deg 108%');

  const quoteTimerRef = useRef<number | null>(null);
  const bounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void import('@google/model-viewer');
    return () => {
      if (quoteTimerRef.current) window.clearTimeout(quoteTimerRef.current);
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    };
  }, []);

  function triggerSurprise(clientX: number, clientY: number) {
    const quotes = variant === 'login' ? LOGIN_QUOTES : HOME_QUOTES;
    const nextQuote = quotes[quoteIdxRef.current % quotes.length];
    quoteIdxRef.current += 1;
    setQuote(nextQuote);

    if (quoteTimerRef.current) window.clearTimeout(quoteTimerRef.current);
    quoteTimerRef.current = window.setTimeout(() => setQuote(null), 3200);

    // 彈跳＋短暫加速動畫
    setBouncing(false);
    window.requestAnimationFrame(() => setBouncing(true));
    if (viewerRef.current) {
      viewerRef.current.timeScale = 2.4;
    }
    if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    bounceTimerRef.current = window.setTimeout(() => {
      setBouncing(false);
      if (viewerRef.current) {
        viewerRef.current.timeScale = 1.0;
      }
    }, 750);

    // 產生 9 顆愛心／星星／泡泡粒子
    const rect = wrapRef.current?.getBoundingClientRect();
    const originX = rect ? clientX - rect.left : 140;
    const originY = rect ? clientY - rect.top : 120;

    const batchId = Date.now();
    const newParticles: Particle[] = Array.from({ length: 9 }).map((_, idx) => {
      const angle = (-Math.PI / 2) + ((idx - 4) * 0.34);
      const dist = 48 + Math.random() * 48;
      return {
        id: batchId + idx,
        x: originX,
        y: originY,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 18,
        symbol: PARTICLE_SYMBOLS[idx % PARTICLE_SYMBOLS.length],
        color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
      };
    });

    setParticles((prev) => [...prev, ...newParticles]);
    window.setTimeout(() => {
      const ids = new Set(newParticles.map((p) => p.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 850);

    if (soundOn) {
      playPopSound(audioCtxRef);
    }
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  }

  function handlePointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!pointerDownPos.current) return;
    const dx = e.clientX - pointerDownPos.current.x;
    const dy = e.clientY - pointerDownPos.current.y;
    pointerDownPos.current = null;
    // 移動距離小於 6px 視為點擊（大於 6px 則是 360° 拖曳旋轉）
    if (Math.hypot(dx, dy) < 6) {
      triggerSurprise(e.clientX, e.clientY);
    }
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    // 拖曳旋轉中不覆蓋角度
    if (e.buttons !== 0 || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1 ~ 1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1 ~ 1
    const theta = (-nx * 18).toFixed(1);
    const phi = (76 - ny * 8).toFixed(1);
    setOrbit(`${theta}deg ${phi}deg 108%`);
  }

  function handlePointerLeave() {
    setOrbit('0deg 76deg 108%');
  }

  return (
    <div
      ref={wrapRef}
      className={`mascot-3d-wrap ${bouncing ? 'is-bouncing' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* 對話語錄氣泡 */}
      {quote && (
        <div className="mascot-speech-bubble" role="status">
          {quote}
        </div>
      )}

      {/* 靜音切換小按鈕 */}
      <button
        type="button"
        className="mascot-sound-btn"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setSoundOn((prev) => !prev);
        }}
        title={soundOn ? '關閉「啵」互動音效' : '開啟「啵」互動音效'}
        aria-label={soundOn ? '關閉互動音效' : '開啟互動音效'}
      >
        {soundOn ? '🔊' : '🔇'}
      </button>

      {/* 噴發愛心／星星／泡泡粒子 */}
      {particles.map((p) => (
        <span
          key={p.id}
          className="mascot-particle"
          style={
            {
              left: `${p.x}px`,
              top: `${p.y}px`,
              color: p.color,
              '--dx': `${p.dx}px`,
              '--dy': `${p.dy}px`,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          {p.symbol}
        </span>
      ))}

      <model-viewer
        ref={viewerRef}
        src={src}
        alt={alt}
        camera-controls
        disable-zoom
        autoplay
        shadow-intensity="0.55"
        shadow-softness="0.8"
        tone-mapping="commerce"
        exposure="1.18"
        environment-image="neutral"
        camera-orbit={orbit}
        interpolation-decay="140"
        interaction-prompt="none"
        class={className}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: 'transparent',
          outline: 'none',
          cursor: 'pointer',
          ...style,
        }}
      />
    </div>
  );
}
