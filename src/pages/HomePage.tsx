import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { TOOLS } from '../tools/registry';

export function HomePage() {
  return (
    <Layout>
      <div className="page-header-block">
        <div>
          <h1 className="page-title">工具列表</h1>
          <p className="page-subtitle">實驗室日常數據換算、檢量線擬合與批次彙整工具</p>
        </div>
        <span className="count-pill mono">{TOOLS.length} 個工具</span>
      </div>

      {TOOLS.length === 0 ? (
        <div className="empty-state">
          <p>目前尚未加入任何實驗室小工具。</p>
          <p className="muted">
            之後每週新增工具時，請將工具放進 <code>src/tools/&lt;tool-id&gt;/</code> 並於{' '}
            <code>src/tools/registry.ts</code> 註冊。
          </p>
        </div>
      ) : (
        <ul className="tool-list">
          {TOOLS.map((tool, index) => (
            <li key={tool.id} className="tool-list-item">
              <Link to={`/tools/${tool.id}`} className="tool-link">
                <span className="tool-link-main">
                  <span className="tool-icon-badge">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="tool-text">
                    <span className="tool-name">{tool.name}</span>
                    <span className="tool-desc">{tool.description}</span>
                  </span>
                </span>
                <span className="tool-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
