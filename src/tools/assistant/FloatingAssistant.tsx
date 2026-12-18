import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AssistantChat } from './AssistantChat';
import { resolveContextFromPath } from './knowledge';

export function FloatingAssistant() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // 未登入、在登入頁、或已經在「實驗室小助手」專屬頁面時，不顯示右下角懸浮球
  if (
    !user ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/tools/assistant')
  ) {
    return null;
  }

  const context = resolveContextFromPath(location.pathname);

  return (
    <div className="floating-assistant-root">
      {open && (
        <div
          className="floating-assistant-drawer"
          role="dialog"
          aria-label="實驗室小助手"
        >
          <div className="floating-assistant-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="floating-assistant-dot" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: '14.5px', lineHeight: 1.2 }}>
                  實驗室小助手
                </div>
                <div style={{ fontSize: '11.5px', opacity: 0.88 }}>
                  目前頁面：{context.toolName}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="floating-close-btn"
              onClick={() => setOpen(false)}
              aria-label="收合小助手"
            >
              ✕
            </button>
          </div>

          <div className="floating-assistant-body">
            <AssistantChat
              key={context.toolId}
              currentToolId={context.toolId}
              currentToolName={context.toolName}
              quickPrompts={context.prompts}
              compact
            />
          </div>
        </div>
      )}

      <button
        type="button"
        className="floating-assistant-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? '收合實驗室小助手' : '開啟實驗室小助手'}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M9.5 9h.01" />
          <path d="M14.5 9h.01" />
          <path d="M9.5 13a3.5 3.5 0 0 0 5 0" />
        </svg>
        <span>{open ? '收合小助手' : '問小助手'}</span>
      </button>
    </div>
  );
}
