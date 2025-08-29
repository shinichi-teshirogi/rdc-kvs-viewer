import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { ViewerPage } from './pages/ViewerPage';
import { useAuth } from './auth/AuthProvider';

const App: React.FC = () => {
  const { state, signOut } = useAuth();

  return (
    <div style={{ maxWidth: 900, margin: '24px auto', padding: 16 }}>
      <header style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
        <Link to="/" style={{ textDecoration:'none', fontWeight:700 }}>KVS Viewer</Link>
        <div style={{ display:'flex', gap:12, fontSize:14 }}>
          {state.isAuthenticated ? (
            <>
              <span>{state.userEmail}</span>
              <button onClick={signOut}>Sign out</button>
            </>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
        </div>
      </header>

      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <ViewerPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
};

export default App;
