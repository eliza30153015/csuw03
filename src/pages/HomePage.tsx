import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { TOOLS } from '../tools/registry';

export function HomePage() {
  return (
    <Layout title="工具列表">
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
          {TOOLS.map((tool) => (
            <li key={tool.id} className="tool-list-item">
              <Link to={`/tools/${tool.id}`} className="tool-link">
                <span className="tool-name">{tool.name}</span>
                <span className="tool-desc">{tool.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
