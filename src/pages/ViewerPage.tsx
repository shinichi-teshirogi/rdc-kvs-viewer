import React from 'react';
import { EmbeddedKvs } from '../components/EmbeddedKvs';

export const ViewerPage: React.FC = () => {
  return (
    <div>
      <h2>Viewer</h2>
      <EmbeddedKvs />
      <p style={{ fontSize:12, color:'#777', marginTop:8 }}>
        ※ Start で視聴開始（ログイン必須）。Producer（Master）が接続中であることを確認してください。
      </p>
    </div>
  );
};
