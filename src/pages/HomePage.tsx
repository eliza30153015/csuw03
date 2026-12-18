import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LabMascot3D } from '../components/LabMascot3D';
import { TOOLS } from '../tools/registry';

interface ToolVisualMeta {
  category: string;
  accent: string;
  accentBg: string;
  tags: string[];
  icon: ReactNode;
}

const TOOL_VISUAL_META: Record<string, ToolVisualMeta> = {
  units: {
    category: '數據換算',
    accent: '#6b8299',
    accentBg: '#edf2f6',
    tags: ['Excel / CSV', '濃度換算'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 3h6" />
        <path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
        <path d="M8.5 14h7" />
      </svg>
    ),
  },
  'icp-ms-calibration': {
    category: '儀器校正',
    accent: '#667b8c',
    accentBg: '#eceff3',
    tags: ['檢量線', '內標校正'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v18h18" />
        <path d="M7 16l10-10" />
        <circle cx="8" cy="14.5" r="1.5" fill="currentColor" />
        <circle cx="12" cy="11.5" r="1.5" fill="currentColor" />
        <circle cx="16.5" cy="6.5" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
  merge: {
    category: '批次稽核',
    accent: '#867891',
    accentBg: '#f1eef4',
    tags: ['多批彙整', '超標檢核'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 2 7 12 12 22 7 12 2" />
        <polyline points="2 12 12 17 22 12" />
        <polyline points="2 17 12 22 22 17" />
      </svg>
    ),
  },
  teq: {
    category: '毒性評估',
    accent: '#638272',
    accentBg: '#edf3ef',
    tags: ['WHO 2005', 'LB / MB / UB'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="8 6 12 4 16 6 16 11 12 13 8 11" />
        <polygon points="4 13 8 11 12 13 12 18 8 20 4 18" />
        <polygon points="12 13 16 11 20 13 20 18 16 20 12 18" />
      </svg>
    ),
  },
  qc: {
    category: '品質管制',
    accent: '#a67f5c',
    accentBg: '#f6efe8',
    tags: ['±2SD / ±3SD', 'PNG / SVG'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v18h18" />
        <path d="M5 12h16" strokeDasharray="3 3" opacity="0.55" />
        <polyline points="5 14 9 11 13 13 17 7 20 10" />
        <circle cx="17" cy="7" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
  assistant: {
    category: 'AI 導覽',
    accent: '#738290',
    accentBg: '#eff2f4',
    tags: ['Gemini AI', '操作問答'],
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M9.5 9h.01" />
        <path d="M14.5 9h.01" />
        <path d="M9.5 13a3.5 3.5 0 0 0 5 0" />
      </svg>
    ),
  },
};

const FALLBACK_META: ToolVisualMeta = {
  category: '實驗室工具',
  accent: '#6b8299',
  accentBg: '#eef2f5',
  tags: ['數據分析'],
  icon: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 12h8" />
      <path d="M12 8v8" />
    </svg>
  ),
};

export function HomePage() {
  const [activeCategory, setActiveCategory] = useState<string>('全部');

  const categories = useMemo(() => {
    const set = new Set<string>(['全部']);
    for (const tool of TOOLS) {
      const meta = TOOL_VISUAL_META[tool.id] ?? FALLBACK_META;
      set.add(meta.category);
    }
    return Array.from(set);
  }, []);

  const visibleTools = useMemo(() => {
    if (activeCategory === '全部') return TOOLS;
    return TOOLS.filter((tool) => {
      const meta = TOOL_VISUAL_META[tool.id] ?? FALLBACK_META;
      return meta.category === activeCategory;
    });
  }, [activeCategory]);

  return (
    <Layout>
      {/* 莫蘭迪主題視覺橫幅 */}
      <section className="morandi-hero">
        <div className="morandi-hero-content">
          <div className="morandi-hero-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" />
              <path d="M8.5 2h7" />
            </svg>
            <span>LAB TOOLBOX WORKSPACE</span>
          </div>
          <h1 className="morandi-hero-title">我的實驗室工具箱</h1>
          <p className="morandi-hero-desc">
            整合數據換算、檢量線擬合、多批次稽核、戴奧辛 TEQ 計算與 QC 品管管制圖，安全保存紀錄並一鍵匯出報告。
          </p>
          <div className="morandi-hero-stats">
            <div className="morandi-stat-box">
              <div className="morandi-stat-num">{TOOLS.length}</div>
              <div className="morandi-stat-label">可用分析工具</div>
            </div>
            <div className="morandi-stat-box">
              <div className="morandi-stat-num">{categories.length - 1}</div>
              <div className="morandi-stat-label">實驗室領域</div>
            </div>
          </div>
        </div>
        <div className="morandi-hero-visual">
          <LabMascot3D className="morandi-hero-mascot" />
        </div>
      </section>

      {/* 分類篩選標籤 */}
      {categories.length > 2 && (
        <div className="category-tabs" role="tablist" aria-label="工具分類篩選">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`category-tab ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* 莫蘭迪卡片式工具列表 */}
      {visibleTools.length === 0 ? (
        <div className="empty-state">
          <p>此分類目前尚未加入任何實驗室小工具。</p>
        </div>
      ) : (
        <div className="tool-grid">
          {visibleTools.map((tool) => {
            const meta = TOOL_VISUAL_META[tool.id] ?? FALLBACK_META;
            const cardStyle = {
              '--card-accent': meta.accent,
              '--card-accent-bg': meta.accentBg,
            } as CSSProperties;

            return (
              <Link
                key={tool.id}
                to={`/tools/${tool.id}`}
                className="tool-card"
                style={cardStyle}
              >
                <div>
                  <div className="tool-card-top">
                    <span className="tool-card-icon" aria-hidden="true">
                      {meta.icon}
                    </span>
                    <span className="tool-category-pill">{meta.category}</span>
                  </div>
                  <h2 className="tool-card-title">{tool.name}</h2>
                  <p className="tool-card-desc">{tool.description}</p>
                </div>

                <div className="tool-card-footer">
                  <div className="tool-tags">
                    {meta.tags.map((tag) => (
                      <span key={tag} className="tool-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <span className="tool-card-cta">
                    <span>開啟工具</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </Layout>
  );
}
