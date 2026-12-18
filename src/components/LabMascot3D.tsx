import { useEffect, useRef, useState, type CSSProperties } from 'react';

type MascotMode = 'chill' | 'mix' | 'glow';

interface LabMascot3DProps {
  src?: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

interface ModelViewerElement extends HTMLElement {
  timeScale?: number;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': Record<string, unknown>;
    }
  }
}

const MODE_OPTIONS: Array<{ id: MascotMode; label: string }> = [
  { id: 'chill', label: '悠閒冒泡' },
  { id: 'mix', label: '搖勻混和' },
  { id: 'glow', label: '星光發亮' },
];

export function LabMascot3D({
  src = './models/lab-mascot.glb',
  alt = '莫蘭迪可愛實驗室 3D 小天地',
  className,
  style,
}: LabMascot3DProps) {
  const [mode, setMode] = useState<MascotMode>('chill');
  const viewerRef = useRef<ModelViewerElement | null>(null);

  useEffect(() => {
    void import('@google/model-viewer');
  }, []);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    if (mode === 'mix') {
      el.timeScale = 2.6;
    } else if (mode === 'glow') {
      el.timeScale = 0.65;
    } else {
      el.timeScale = 1.0;
    }
  }, [mode]);

  const exposure = mode === 'glow' ? '0.78' : mode === 'mix' ? '1.16' : '1.08';

  return (
    <div className={`mascot-3d-wrap mode-${mode}`}>
      <model-viewer
        ref={viewerRef}
        src={src}
        alt={alt}
        camera-controls
        disable-zoom
        autoplay
        auto-rotate={mode === 'mix' ? true : undefined}
        rotation-per-second={mode === 'mix' ? '75deg' : '0deg'}
        shadow-intensity="0"
        exposure={exposure}
        environment-image="neutral"
        camera-orbit="0deg 76deg 108%"
        interaction-prompt="none"
        class={className}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: 'transparent',
          outline: 'none',
          cursor: 'grab',
          ...style,
        }}
      />

      <div className="mascot-mode-bar" role="group" aria-label="切換 3D 動畫互動模式">
        {MODE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`mascot-mode-btn ${mode === opt.id ? 'active' : ''}`}
            onClick={() => setMode(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
