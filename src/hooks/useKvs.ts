// src/hooks/useKvs.ts
import { use, useCallback, useEffect, useRef, useState } from 'react';
import AWS from 'aws-sdk';
import { SignalingClient, Role } from 'amazon-kinesis-video-streams-webrtc';

type KvsStatus = 'idle' | 'resolving' | 'connecting' | 'streaming' | 'stopped' | 'error';

type UseKvsParams = {
  channelArn: string;
  region: string;
  getCredentials: () => Promise<AWS.Credentials>;
  onLog?: (line: string) => void;
  enabled?: boolean;
  iceTransportPolicy?: RTCIceTransportPolicy; // 'all' | 'relay'
};

export function useKvs(params: UseKvsParams) {
  const { channelArn, region, getCredentials, onLog, enabled = true, iceTransportPolicy } = params;

  const [status, setStatus] = useState<KvsStatus>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [clientId, setClientId] = useState<string>('');

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const signalingRef = useRef<SignalingClient | null>(null);

  const onLogRef = useRef<((line: string) => void) | null>(onLog ?? null);
  useEffect(() => { onLogRef.current = onLog ?? null; }, [onLog]);
  const log = useCallback((m: string) => {
    const line = `[${new Date().toLocaleTimeString()}] ${m}`;
    setLogs((prev) => [...prev, line]);
    onLogRef.current?.(m);
  }, []);

  const attach = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
  }, []);

  const stop = useCallback(() => {
    try {
      signalingRef.current?.close();
    } catch {}
    signalingRef.current = null;

    try {
      const pc = pcRef.current;
      if (pc) {
        pc.getSenders().forEach(s => s.track && s.track.stop());
        pc.getReceivers().forEach(r => r.track && r.track.stop?.());
        pc.close();
      }
    } catch {}
    pcRef.current = null;

    if (videoElRef.current?.srcObject) {
      (videoElRef.current.srcObject as MediaStream)?.getTracks().forEach(t => t.stop());
      videoElRef.current.srcObject = null;
    }
    setStatus('stopped');
    log('Stopped.');
  }, [log]);

  useEffect(() => () => { stop(); }, [stop]);
  const prevEnabled = useRef(enabled);
  useEffect(() => {
    if (prevEnabled.current && !enabled) {
      if (status !== 'idle' && status !== 'stopped') {
        stop();
      }
    }
    prevEnabled.current = enabled;
  }, [enabled, status, stop]);

  const start = useCallback(async () => {
    try {
      setStatus('resolving');
      setLogs([]);
      log('Acquiring AWS credentials…');
      const creds = await getCredentials();

      log('Resolving endpoints…');
      const kvs = new AWS.KinesisVideo({ region, credentials: creds });
      const ep = await kvs.getSignalingChannelEndpoint({
        ChannelARN: channelArn,
        SingleMasterChannelEndpointConfiguration: { Protocols: ['WSS', 'HTTPS'], Role: 'VIEWER' },
      }).promise();

      const wss = ep.ResourceEndpointList?.find(e => e.Protocol === 'WSS')?.ResourceEndpoint!;
      const https = ep.ResourceEndpointList?.find(e => e.Protocol === 'HTTPS')?.ResourceEndpoint!;
      log(`WSS: ${wss} / HTTPS: ${https}`);

      const kvsSig = new AWS.KinesisVideoSignalingChannels({ region, endpoint: https, credentials: creds });
      const iceResp = await kvsSig.getIceServerConfig({ ChannelARN: channelArn }).promise();
      const iceServers: RTCIceServer[] = (iceResp.IceServerList || []).map(s => ({
        urls: s.Uris as string[],
        username: s.Username,
        credential: s.Password,
      }));

      const pc = new RTCPeerConnection({
        iceServers,
        ...(iceTransportPolicy ? { iceTransportPolicy } as RTCConfiguration : {}),
      });
      pcRef.current = pc;

      pc.ontrack = (ev) => {
        if (videoElRef.current && ev.streams[0]) {
          videoElRef.current.srcObject = ev.streams[0];
        }
      };

      const cId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
        ? crypto.randomUUID().replace(/-/g, '')
        : `viewer${Math.random().toString(36).slice(2, 10)}`;
      setClientId(cId);

      const signaling = new SignalingClient({
        role: Role.VIEWER,
        channelARN: channelArn,
        channelEndpoint: wss,
        region,
        credentials: creds,
        systemClockOffset: AWS.config.systemClockOffset,
        clientId: cId,
      });
      signalingRef.current = signaling;

      signaling.on('open', async () => {
        log('Signaling open. Creating offer…');
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true } as any);
        await pc.setLocalDescription(offer);
        signaling.sendSdpOffer(offer as unknown as RTCSessionDescription);
        setStatus('connecting');
      });

      signaling.on('sdpAnswer', async (answer) => {
        await pc.setRemoteDescription(answer);
        log('Remote description set.');
      });

      signaling.on('iceCandidate', (candidate) => {
        pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => log('addIceCandidate error: ' + (e as any)?.message));
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) signaling.sendIceCandidate(ev.candidate);
      };

      signaling.on('error', (e) => log('Signaling error: ' + String(e)));
      signaling.on('close', () => log('Signaling closed.'));

      signaling.open();

      const t = setInterval(() => {
        const v = videoElRef.current as HTMLVideoElement | null;
        if (v && (v as any).readyState >= 2) {
          setStatus('streaming');
          clearInterval(t);
        }
      }, 500);
    } catch (e: any) {
      log('ERROR: ' + (e?.message ?? String(e)));
      setStatus('error');
    }
  }, [channelArn, region, getCredentials, log, iceTransportPolicy]);

  return { status, logs, clientId, start, stop, attach };
}
