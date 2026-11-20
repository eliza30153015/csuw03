import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { TOOLS } from './tools/registry';

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />
          {TOOLS.map((tool) => {
            const ToolComponent = tool.component;
            return (
              <Route
                key={tool.id}
                path={`/tools/${tool.id}`}
                element={
                  <ProtectedRoute>
                    <Layout title={tool.name} showBack>
                      <ToolComponent />
                    </Layout>
                  </ProtectedRoute>
                }
              />
            );
          })}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}

export default App;
