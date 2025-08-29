import React, { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLocation, useNavigate } from 'react-router-dom';

export const LoginPage: React.FC = () => {
  const { signIn, ready } = useAuth();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const nav = useNavigate();
  const loc = useLocation() as any;
  const from = loc.state?.from?.pathname || '/';

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await signIn(email, pw);
      nav(from, { replace: true });
    } catch (e: any) {
      setErr(e?.message || 'Sign-in failed');
    }
  };

  if (!ready) return <div>Loading…</div>;

  return (
    <div style={{ maxWidth: 420, margin: '40px auto' }}>
      <h2>Sign in</h2>
      <form onSubmit={onSubmit} style={{ display:'grid', gap:12 }}>
        <label>
          Email
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" required style={{ width:'100%' }}/>
        </label>
        <label>
          Password
          <input value={pw} onChange={e => setPw(e.target.value)} type="password" required style={{ width:'100%' }}/>
        </label>
        <button type="submit">Sign in</button>
        {err && <div style={{ color:'crimson' }}>{err}</div>}
      </form>
    </div>
  );
};
