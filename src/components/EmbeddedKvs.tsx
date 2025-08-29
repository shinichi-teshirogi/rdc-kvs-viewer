// src/components/EmbeddedKvs.tsx
import React, { use, useCallback, useRef } from 'react';
import { useKvs } from '../hooks/useKvs';
import { useAuth } from '../auth/AuthProvider';

type Props = {
  channelArn?: string;
  iceTransportPolicy?: RTCIceTransportPolicy;
};

const region = process.env.REACT_APP_REGION!;
const defaultArn = process.env.REACT_APP_CHANNEL_ARN!;

export const EmbeddedKvs: React.FC<Props> = ({ channelArn = defaultArn, iceTransportPolicy }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { state, getAwsCredentials } = useAuth();
  const onLog = useCallback((m: string) => {
    if (process.env.NODE_ENV !== 'production') console.debug('[KVS]', m);
  }, []);

  const { status, start, stop, attach } = useKvs({
    channelArn,
    region,
    getCredentials: getAwsCredentials,
    enabled: state.isAuthenticated,
    iceTransportPolicy,
    onLog,
  });

  const canStart = state.isAuthenticated && status !== 'streaming';
  const canStop  = status !== 'idle' && status !== 'stopped';

  return (
    <div style={{ width: '100%' }}>
      <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:8 }}>
        <button
          onClick={() => { if (videoRef.current) attach(videoRef.current); start(); }}
          disabled={!canStart}
        >
          Start
        </button>
        <button onClick={stop} disabled={!canStop}>Stop</button>
        <span style={{ fontSize:12, color:'#999' }}>KVS: {status}</span>
      </div>
      <video ref={videoRef} autoPlay playsInline muted controls style={{ width:'100%', background:'#000', borderRadius:8 }} />
    </div>
  );
};
