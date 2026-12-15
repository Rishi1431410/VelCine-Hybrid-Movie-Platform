import { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Users,
  Send,
  Copy,
  Check,
  MessageSquare,
  Radio,
  Mic,
  MicOff,
  Video,
  VideoOff,
  ShieldAlert,
  Volume2,
  VolumeX,
  EyeOff,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { VelCinePlayer } from '../player/VelCinePlayer';
import { IVelCineLocalStore } from '@velcine/db';
import { AuthClient } from '../../services/authClient';
import { shareContent } from '../../native/nativeActions';
import { hapticLight } from '../../native/haptics';

export interface WatchPartyMember {
  id: string;
  name: string;
  role: 'host' | 'cohost' | 'viewer';
  micEnabled?: boolean;
  camEnabled?: boolean;
}

export interface WatchPartyMessage {
  id: string;
  senderName: string;
  content: string;
  timestamp: string;
  isSystem?: boolean;
}

export interface WatchPartyTheaterProps {
  movie: FeaturedMovie;
  roomCode: string;
  isHost?: boolean;
  localStore?: IVelCineLocalStore | null;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function RemotePeerMedia({
  peerId,
  peerName,
  stream,
  isAudioMuted,
  isVideoHidden,
  micEnabled,
  camEnabled,
  onToggleMuteAudio,
  onToggleHideVideo,
}: {
  peerId: string;
  peerName: string;
  stream?: MediaStream;
  isAudioMuted: boolean;
  isVideoHidden: boolean;
  micEnabled?: boolean;
  camEnabled?: boolean;
  onToggleMuteAudio: (id: string) => void;
  onToggleHideVideo: (id: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!stream) return;
    if (videoRef.current && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
    }
    if (audioRef.current && audioRef.current.srcObject !== stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = isAudioMuted;
  }, [isAudioMuted]);

  const hasVideoTrack = Boolean(stream && stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live'));

  return (
    <div
      data-testid={`party-peer-tile-${peerId}`}
      className="relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#0D0F14] border border-white/10 min-w-[164px] max-w-[200px] shrink-0"
    >
      <audio ref={audioRef} autoPlay playsInline />
      {hasVideoTrack && !isVideoHidden && camEnabled ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-16 h-11 rounded-lg object-cover bg-black border border-white/10 shrink-0"
        />
      ) : (
        <div className="w-11 h-11 rounded-lg bg-[#161A24] border border-white/10 flex items-center justify-center text-xs font-mono font-bold text-[#F4F1EA] shrink-0">
          {peerName.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-[#F4F1EA] truncate">{peerName}</p>
        <div className="flex items-center gap-1 mt-1">
          <span
            className={cn(
              'text-[9px] font-mono px-1.5 py-0.5 rounded',
              micEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-[#8E95A5]'
            )}
          >
            {micEnabled ? 'MIC ON' : 'MUTED'}
          </span>
          <button
            type="button"
            onClick={() => onToggleMuteAudio(peerId)}
            className="p-1 rounded hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
            title={isAudioMuted ? 'Unmute friend audio' : 'Mute friend audio'}
          >
            {isAudioMuted ? <VolumeX size={11} className="text-rose-400" /> : <Volume2 size={11} />}
          </button>
          {camEnabled && (
            <button
              type="button"
              onClick={() => onToggleHideVideo(peerId)}
              className="p-1 rounded hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
              title={isVideoHidden ? 'Show friend camera' : 'Hide friend camera'}
            >
              {isVideoHidden ? <EyeOff size={11} className="text-amber-400" /> : <Eye size={11} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function WatchPartyTheater({
  movie,
  roomCode,
  isHost = true,
  localStore,
  onClose,
}: WatchPartyTheaterProps) {
  const currentUser = AuthClient.getStoredUser();
  const userIdRef = useRef(
    currentUser?.id || `guest_${Math.random().toString(36).substring(2, 9)}`
  );
  const usernameRef = useRef(
    currentUser?.username ||
    currentUser?.email?.split('@')[0] ||
    (isHost ? 'Host' : `Guest ${Math.floor(100 + Math.random() * 900)}`)
  );

  const [members, setMembers] = useState<WatchPartyMember[]>([
    {
      id: userIdRef.current,
      name: usernameRef.current,
      role: isHost ? 'host' : 'viewer',
      micEnabled: false,
      camEnabled: false,
    },
  ]);
  const [messages, setMessages] = useState<WatchPartyMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<Array<{ id: number; emoji: string; x: number }>>([]);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'offline'>('connecting');
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const [railTab, setRailTab] = useState<'chat' | 'members'>('chat');
  const [currentMovie, setCurrentMovie] = useState<FeaturedMovie>(movie);

  // Voice & Camera state (Strictly OFF by default to prevent accidental camera/mic leaks)
  const [micEnabled, setMicEnabled] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [mutedPeerAudio, setMutedPeerAudio] = useState<Record<string, boolean>>({});
  const [hiddenPeerVideo, setHiddenPeerVideo] = useState<Record<string, boolean>>({});

  // Pre-Flight Safety Preview Modal state ("mistakenly started camera or audio" guard)
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [pendingMediaIntent, setPendingMediaIntent] = useState<{ audio: boolean; video: boolean }>({
    audio: false,
    video: false,
  });
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [goLiveCountdown, setGoLiveCountdown] = useState<number | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  localStreamRef.current = localStream;
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (movie && movie.title) {
      setCurrentMovie(movie);
    }
  }, [movie]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendWs = useCallback((payload: Record<string, any>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const stopStreamTracks = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  }, []);

  const ensurePeerConnection = useCallback(
    (remoteId: string): RTCPeerConnection | null => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      const existing = peerConnectionsRef.current.get(remoteId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current.set(remoteId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'rtc_ice_candidate',
            action: 'rtc_ice_candidate',
            targetId: remoteId,
            candidate: ev.candidate,
          });
        }
      };

      pc.ontrack = (ev) => {
        const remote = ev.streams?.[0];
        if (remote) {
          setRemoteStreams((prev) => ({ ...prev, [remoteId]: remote }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peerConnectionsRef.current.delete(remoteId);
          setRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[remoteId];
            return copy;
          });
        }
      };

      return pc;
    },
    [sendWs]
  );

  // Emergency 1-click kill switch for BOTH microphone & camera
  const killAllLocalMedia = useCallback(
    (reasonNotice?: string) => {
      setGoLiveCountdown(null);
      setSafetyModalOpen(false);
      stopStreamTracks(previewStream);
      setPreviewStream(null);
      stopStreamTracks(localStreamRef.current);
      setLocalStream(null);
      setMicEnabled(false);
      setCamEnabled(false);

      peerConnectionsRef.current.forEach((pc) => {
        pc.getSenders().forEach((sender) => {
          if (sender.track) {
            try {
              pc.removeTrack(sender);
            } catch {
              // ignore
            }
          }
        });
      });

      sendWs({
        type: 'media_state',
        action: 'media_state',
        micEnabled: false,
        camEnabled: false,
      });

      if (reasonNotice) {
        setMessages((prev) => [
          ...prev,
          {
            id: `sys_media_off_${Date.now()}`,
            senderName: 'System',
            content: reasonNotice,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isSystem: true,
          },
        ]);
      }
    },
    [previewStream, sendWs, stopStreamTracks]
  );

  // Sync tracks cleanly when live local stream updates
  const broadcastMediaOfferToPeers = useCallback(
    async (stream: MediaStream | null) => {
      for (const m of members) {
        if (m.id === userIdRef.current) continue;
        const pc = ensurePeerConnection(m.id);
        if (!pc) continue;

        pc.getSenders().forEach((s) => {
          try {
            pc.removeTrack(s);
          } catch {
            // ignore
          }
        });

        if (stream) {
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }

        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendWs({
            type: 'rtc_offer',
            action: 'rtc_offer',
            targetId: m.id,
            sdp: offer,
          });
        } catch {
          // ignore negotiation error
        }
      }
    },
    [ensurePeerConnection, members, sendWs]
  );

  // Open Pre-Flight Safety Preview Modal before enabling Mic or Cam
  const openMediaSafetyCheck = useCallback(
    async (wantAudio: boolean, wantVideo: boolean) => {
      setPreviewError(null);
      setGoLiveCountdown(null);
      setPendingMediaIntent({ audio: wantAudio, video: wantVideo });
      setSafetyModalOpen(true);
      stopStreamTracks(previewStream);
      setPreviewStream(null);

      if (!navigator?.mediaDevices?.getUserMedia) {
        setPreviewError('Camera/Microphone access is unavailable in this browser context (requires HTTPS or localhost).');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: wantAudio ? { echoCancellation: true, noiseSuppression: true } : false,
          video: wantVideo ? { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' } : false,
        });
        setPreviewStream(stream);
      } catch (err: any) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setPreviewError(
            'Permission blocked: Click the lock/camera icon in your browser address bar to allow Microphone or Camera access, then retry.'
          );
        } else if (name === 'NotFoundError') {
          setPreviewError('No camera or microphone hardware detected on this device.');
        } else {
          setPreviewError(err?.message || 'Unable to access camera/microphone.');
        }
      }
    },
    [previewStream, stopStreamTracks]
  );

  // Attach preview stream to video + measure live mic level
  useEffect(() => {
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = previewStream;
    }
    if (!previewStream || previewStream.getAudioTracks().length === 0) {
      setMicLevel(0);
      return;
    }
    let ctx: AudioContext | null = null;
    let raf = 0;
    try {
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(previewStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMicLevel(Math.min(100, Math.round(peak * 220)));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      setMicLevel(0);
    }
    return () => {
      cancelAnimationFrame(raf);
      if (ctx) void ctx.close().catch(() => { });
    };
  }, [previewStream]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, camEnabled]);

  const confirmGoLiveMedia = useCallback(async () => {
    setGoLiveCountdown(null);
    if (!previewStream) {
      setSafetyModalOpen(false);
      return;
    }

    // Merge with any already-active stream tracks (e.g. turning on camera while mic is already live)
    const combinedTracks: MediaStreamTrack[] = [];
    if (pendingMediaIntent.audio) {
      previewStream.getAudioTracks().forEach((t) => combinedTracks.push(t));
    } else if (localStreamRef.current && micEnabled) {
      localStreamRef.current.getAudioTracks().forEach((t) => combinedTracks.push(t));
    }

    if (pendingMediaIntent.video) {
      previewStream.getVideoTracks().forEach((t) => combinedTracks.push(t));
    } else if (localStreamRef.current && camEnabled) {
      localStreamRef.current.getVideoTracks().forEach((t) => combinedTracks.push(t));
    }

    const nextStream = new MediaStream(combinedTracks);
    const nextMic = nextStream.getAudioTracks().length > 0;
    const nextCam = nextStream.getVideoTracks().length > 0;

    setPreviewStream(null);
    setSafetyModalOpen(false);
    setLocalStream(nextStream);
    setMicEnabled(nextMic);
    setCamEnabled(nextCam);

    sendWs({
      type: 'media_state',
      action: 'media_state',
      micEnabled: nextMic,
      camEnabled: nextCam,
    });
    await broadcastMediaOfferToPeers(nextStream);
  }, [broadcastMediaOfferToPeers, camEnabled, micEnabled, pendingMediaIntent, previewStream, sendWs]);

  // 3-second cancellable countdown before going live
  useEffect(() => {
    if (goLiveCountdown === null) return;
    if (goLiveCountdown <= 0) {
      void confirmGoLiveMedia();
      return;
    }
    const timer = setTimeout(() => setGoLiveCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [goLiveCountdown, confirmGoLiveMedia]);

  const handleMicToggle = () => {
    if (micEnabled) {
      // Turn off mic immediately without friction
      const stream = localStreamRef.current;
      if (stream) {
        stream.getAudioTracks().forEach((t) => t.stop());
      }
      if (!camEnabled) {
        killAllLocalMedia();
      } else {
        const remaining = new MediaStream(stream ? stream.getVideoTracks() : []);
        setLocalStream(remaining);
        setMicEnabled(false);
        sendWs({ type: 'media_state', action: 'media_state', micEnabled: false, camEnabled });
        void broadcastMediaOfferToPeers(remaining);
      }
    } else {
      void openMediaSafetyCheck(true, camEnabled);
    }
  };

  const handleCamToggle = () => {
    if (camEnabled) {
      // Turn off camera immediately without friction
      const stream = localStreamRef.current;
      if (stream) {
        stream.getVideoTracks().forEach((t) => t.stop());
      }
      if (!micEnabled) {
        killAllLocalMedia();
      } else {
        const remaining = new MediaStream(stream ? stream.getAudioTracks() : []);
        setLocalStream(remaining);
        setCamEnabled(false);
        sendWs({ type: 'media_state', action: 'media_state', micEnabled, camEnabled: false });
        void broadcastMediaOfferToPeers(remaining);
      }
    } else {
      void openMediaSafetyCheck(micEnabled, true);
    }
  };

  // Keyboard 'M' shortcut for instant mute when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'm' && (micEnabled || camEnabled)) {
        e.preventDefault();
        killAllLocalMedia('Microphone & Camera turned off via [M] quick cut.');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [micEnabled, camEnabled, killAllLocalMedia]);

  // Connect to Watch Party WebSocket
  useEffect(() => {
    let unmounted = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/party/${encodeURIComponent(
      roomCode
    )}?userId=${encodeURIComponent(userIdRef.current)}&username=${encodeURIComponent(
      usernameRef.current
    )}&isHost=${isHost ? 'true' : 'false'}`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch {
      setConnectionStatus('offline');
      return;
    }

    ws.onopen = () => {
      if (unmounted) return;
      setConnectionStatus('connected');
      setMessages((prev) => [
        ...prev,
        {
          id: `sys_conn_${Date.now()}`,
          senderName: 'System',
          content: `Connected to party room ${roomCode} (${isHost ? 'Host Authority' : 'Viewer Sync'}).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isSystem: true,
        },
      ]);
    };

    ws.onmessage = async (event) => {
      if (unmounted) return;
      try {
        const data = JSON.parse(event.data);
        switch (data.type) {
          case 'room_state':
          case 'init': {
            if (data.room?.mediaItem && typeof data.room.mediaItem === 'object' && data.room.mediaItem.title) {
              setCurrentMovie(data.room.mediaItem);
            }
            const rawList = data.room?.participants || data.participants;
            if (Array.isArray(rawList)) {
              setMembers(
                rawList.map((p: any) => ({
                  id: p.id || p.userId,
                  name: p.name || p.username || 'Member',
                  role: p.role || (p.isHost ? 'host' : 'viewer'),
                  micEnabled: Boolean(p.micEnabled),
                  camEnabled: Boolean(p.camEnabled),
                }))
              );
            }
            const rawMsgs = data.room?.messages || data.messages;
            if (Array.isArray(rawMsgs) && rawMsgs.length > 0) {
              setMessages(
                rawMsgs.map((m: any) => ({
                  id: m.id || `msg_${Date.now()}_${Math.random()}`,
                  senderName: m.senderName || m.username || 'Member',
                  content: m.content,
                  timestamp: m.timestamp || '',
                  isSystem: m.senderId === 'system' || m.senderName === 'System',
                }))
              );
            }
            break;
          }
          case 'participant_joined': {
            if (Array.isArray(data.participants)) {
              setMembers(
                data.participants.map((p: any) => ({
                  id: p.id || p.userId,
                  name: p.name || p.username || 'Member',
                  role: p.role || (p.isHost ? 'host' : 'viewer'),
                  micEnabled: Boolean(p.micEnabled),
                  camEnabled: Boolean(p.camEnabled),
                }))
              );
            }
            const p = data.participant || { id: data.userId, name: data.username };
            const pName = p.name || p.username || 'Member';
            setMessages((prev) => [
              ...prev,
              {
                id: `join_${Date.now()}_${Math.random()}`,
                senderName: 'System',
                content: `${pName} joined the party.`,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                isSystem: true,
              },
            ]);
            // If we already have live local mic/cam, send WebRTC offer to newcomer
            if (p.id && p.id !== userIdRef.current && localStreamRef.current) {
              const pc = ensurePeerConnection(p.id);
              if (pc) {
                try {
                  const offer = await pc.createOffer();
                  await pc.setLocalDescription(offer);
                  ws.send(JSON.stringify({ type: 'rtc_offer', action: 'rtc_offer', targetId: p.id, sdp: offer }));
                } catch {
                  // ignore
                }
              }
            }
            break;
          }
          case 'participant_left': {
            const leftId = data.participantId || data.participant?.id || data.userId;
            if (Array.isArray(data.participants)) {
              setMembers(
                data.participants.map((p: any) => ({
                  id: p.id || p.userId,
                  name: p.name || p.username || 'Member',
                  role: p.role || (p.isHost ? 'host' : 'viewer'),
                  micEnabled: Boolean(p.micEnabled),
                  camEnabled: Boolean(p.camEnabled),
                }))
              );
            } else if (leftId) {
              setMembers((prev) => prev.filter((m) => m.id !== leftId));
            }
            if (leftId) {
              peerConnectionsRef.current.get(leftId)?.close();
              peerConnectionsRef.current.delete(leftId);
              setRemoteStreams((prev) => {
                const copy = { ...prev };
                delete copy[leftId];
                return copy;
              });
            }
            break;
          }
          case 'participant_media_state': {
            if (Array.isArray(data.participants)) {
              setMembers(
                data.participants.map((p: any) => ({
                  id: p.id || p.userId,
                  name: p.name || p.username || 'Member',
                  role: p.role || (p.isHost ? 'host' : 'viewer'),
                  micEnabled: Boolean(p.micEnabled),
                  camEnabled: Boolean(p.camEnabled),
                }))
              );
            }
            break;
          }
          case 'force_media_off': {
            if (!isHost) {
              killAllLocalMedia(`Host (${data.byHostName || 'Host'}) turned off room mics & cameras.`);
            }
            if (Array.isArray(data.participants)) {
              setMembers(
                data.participants.map((p: any) => ({
                  id: p.id || p.userId,
                  name: p.name || p.username || 'Member',
                  role: p.role || (p.isHost ? 'host' : 'viewer'),
                  micEnabled: Boolean(p.micEnabled),
                  camEnabled: Boolean(p.camEnabled),
                }))
              );
            }
            break;
          }
          case 'rtc_offer': {
            const senderId = String(data.senderId || '');
            if (!senderId || !data.sdp) break;
            const pc = ensurePeerConnection(senderId);
            if (!pc) break;
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(JSON.stringify({ type: 'rtc_answer', action: 'rtc_answer', targetId: senderId, sdp: answer }));
            break;
          }
          case 'rtc_answer': {
            const senderId = String(data.senderId || '');
            const pc = peerConnectionsRef.current.get(senderId);
            if (pc && data.sdp) {
              await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            }
            break;
          }
          case 'rtc_ice_candidate': {
            const senderId = String(data.senderId || '');
            const pc = peerConnectionsRef.current.get(senderId);
            if (pc && data.candidate) {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => { });
            }
            break;
          }
          case 'chat_message': {
            const msg = data.message || data;
            setMessages((prev) => [
              ...prev,
              {
                id: msg.id || `msg_${Date.now()}_${Math.random()}`,
                senderName: msg.senderName || msg.username || 'Member',
                content: msg.content,
                timestamp: msg.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                isSystem: msg.senderName === 'System' || msg.isSystem,
              },
            ]);
            break;
          }
          case 'reaction': {
            if (data.emoji) {
              const rxId = Date.now() + Math.random();
              const rxX = Math.floor(Math.random() * 60) + 20;
              setFloatingEmojis((prev) => [...prev, { id: rxId, emoji: data.emoji, x: rxX }]);
              setTimeout(() => {
                setFloatingEmojis((prev) => prev.filter((e) => e.id !== rxId));
              }, 2200);
            }
            break;
          }
          default:
            break;
        }
      } catch {
        // Non-fatal parse guard
      }
    };

    ws.onclose = () => {
      if (unmounted) return;
      setConnectionStatus('offline');
    };

    ws.onerror = () => {
      if (unmounted) return;
      setConnectionStatus('offline');
    };

    return () => {
      unmounted = true;
      stopStreamTracks(localStreamRef.current);
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      wsRef.current = null;
    };
  }, [roomCode, isHost, ensurePeerConnection, killAllLocalMedia, stopStreamTracks]);

  const sendMessage = useCallback(() => {
    const text = inputText.trim();
    if (!text) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat_message',
          action: 'chat_message',
          content: text,
        })
      );
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `local_${Date.now()}`,
          senderName: usernameRef.current,
          content: text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
    setInputText('');
  }, [inputText]);

  const triggerReaction = useCallback((emoji: string) => {
    const rxId = Date.now() + Math.random();
    const rxX = Math.floor(Math.random() * 60) + 20;
    setFloatingEmojis((prev) => [...prev, { id: rxId, emoji, x: rxX }]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((e) => e.id !== rxId));
    }, 2200);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'reaction',
          action: 'reaction',
          emoji,
        })
      );
    }
  }, []);

  const handleCopyInviteLink = useCallback(async () => {
    await hapticLight();
    const inviteUrl = `${window.location.origin}/party/${roomCode}`;
    const res = await shareContent({
      title: `Join VelCine Watch Party: ${roomCode}`,
      text: `Join my live synced cinema watch party on VelCine! Room code: ${roomCode}`,
      url: inviteUrl,
      dialogTitle: 'Invite to Watch Party',
    });
    if (res.method === 'clipboard' || res.success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  }, [roomCode]);

  const activeMediaPeers = members.filter(
    (m) => m.id !== userIdRef.current && (m.micEnabled || m.camEnabled || Boolean(remoteStreams[m.id]))
  );
  const showMediaStrip = micEnabled || camEnabled || activeMediaPeers.length > 0;

  return (
    <div
      data-testid="watch-party-theater"
      className="fixed inset-0 z-50 bg-[#08090C] flex flex-col lg:flex-row overflow-hidden select-none"
    >
      {/* Left / Main Cinema Stage */}
      <div className="relative flex-1 flex flex-col bg-[#050608] min-h-0">
        {/* Clean Distraction-Free Top Bar */}
        <div className="relative z-30 flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#0D0F14] border-b border-white/10 shrink-0 overflow-x-hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              data-testid="party-close-btn"
              onClick={() => {
                killAllLocalMedia();
                onClose();
              }}
              className="p-2 rounded-lg hover:bg-white/10 text-[#F4F1EA] transition-colors cursor-pointer shrink-0"
              title="Leave Room"
            >
              <X size={18} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-sm sm:text-base font-bold text-[#F4F1EA] truncate">
                  {currentMovie.title}
                </h2>
                <span
                  data-testid="party-room-code-badge"
                  className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono-numbers text-[11px] text-[#F59E0B] shrink-0"
                >
                  {roomCode}
                </span>
              </div>
              <p className="text-[11px] text-[#8E95A5] truncate">
                {members.length} {members.length === 1 ? 'viewer' : 'viewers'} •{' '}
                {isHost ? 'Host Authority' : 'Synced Playback'}
              </p>
            </div>
          </div>

          {/* Right Room Controls: Mic, Cam, Panic Cut, Invite, Sync Status */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
            {/* Voice Toggle (requires Pre-Flight confirmation to turn on) */}
            <button
              type="button"
              data-testid="party-mic-toggle"
              onClick={handleMicToggle}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors',
                micEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
              title={micEnabled ? 'Mute Microphone' : 'Turn On Microphone (with Safety Preview)'}
            >
              {micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
              <span className="hidden md:inline">{micEnabled ? 'Mic Live' : 'Mic'}</span>
            </button>

            {/* Camera Toggle (requires Pre-Flight confirmation to turn on) */}
            <button
              type="button"
              data-testid="party-cam-toggle"
              onClick={handleCamToggle}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors',
                camEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
              title={camEnabled ? 'Turn Off Camera' : 'Turn On Camera (with Safety Preview)'}
            >
              {camEnabled ? <Video size={14} /> : <VideoOff size={14} />}
              <span className="hidden md:inline">{camEnabled ? 'Cam Live' : 'Cam'}</span>
            </button>

            {/* Prominent Panic Kill Switch if Mic or Camera is currently live */}
            {(micEnabled || camEnabled) && (
              <button
                type="button"
                data-testid="party-panic-kill-btn"
                onClick={() => killAllLocalMedia('Microphone & Camera shut off immediately.')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                title="Shortcut: Press M to cut mic and camera immediately"
              >
                <ShieldAlert size={13} />
                <span>Cut Mic &amp; Cam</span>
              </button>
            )}

            {/* Mobile Chat Toggle */}
            <button
              type="button"
              data-testid="party-mobile-chat-toggle"
              onClick={() => setIsMobileChatOpen((prev) => !prev)}
              className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#F4F1EA] cursor-pointer text-xs"
            >
              <MessageSquare size={13} className="text-[#E11D48]" />
              <span>{isMobileChatOpen ? 'Video' : `Chat (${messages.length})`}</span>
            </button>

            {/* Invite Link */}
            <button
              type="button"
              data-testid="party-copy-link-btn"
              onClick={handleCopyInviteLink}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#F4F1EA] cursor-pointer font-mono text-[11px]"
              title="Copy invite link"
            >
              {copiedLink ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
            </button>

            {/* Connection Badge */}
            <div
              className={cn(
                'hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono',
                connectionStatus === 'connected'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                  : connectionStatus === 'connecting'
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/25'
              )}
            >
              <Radio size={11} />
              <span>
                {connectionStatus === 'connected'
                  ? 'Synced'
                  : connectionStatus === 'connecting'
                    ? 'Connecting'
                    : 'Offline'}
              </span>
            </div>
          </div>
        </div>

        {/* Friends Audio & Camera Strip (only rendered when someone turns on mic or cam) */}
        {showMediaStrip && (
          <div
            data-testid="party-media-strip"
            className="px-4 py-2 bg-[#0A0C10] border-b border-white/10 flex items-center gap-2.5 overflow-x-auto no-scrollbar shrink-0"
          >
            {(micEnabled || camEnabled) && (
              <div className="relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#12151C] border border-emerald-500/40 min-w-[164px] shrink-0">
                {camEnabled && localStream ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-16 h-11 rounded-lg object-cover bg-black border border-white/10 scale-x-[-1] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300 shrink-0">
                    <Mic size={16} />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#F4F1EA] truncate">You (Live)</p>
                  <p className="text-[9px] font-mono text-emerald-400">
                    {camEnabled ? 'CAM + ' : ''}
                    {micEnabled ? 'MIC ON' : 'MIC OFF'}
                  </p>
                </div>
              </div>
            )}

            {activeMediaPeers.map((peer) => (
              <RemotePeerMedia
                key={peer.id}
                peerId={peer.id}
                peerName={peer.name}
                stream={remoteStreams[peer.id]}
                isAudioMuted={Boolean(mutedPeerAudio[peer.id])}
                isVideoHidden={Boolean(hiddenPeerVideo[peer.id])}
                micEnabled={peer.micEnabled}
                camEnabled={peer.camEnabled}
                onToggleMuteAudio={(id) =>
                  setMutedPeerAudio((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                onToggleHideVideo={(id) =>
                  setHiddenPeerVideo((prev) => ({ ...prev, [id]: !prev[id] }))
                }
              />
            ))}
          </div>
        )}

        {/* Video Theater Viewport */}
        <div className="relative flex-1 w-full overflow-hidden bg-black flex items-center justify-center">
          <VelCinePlayer
            movie={currentMovie}
            watchPartyMode={true}
            localStore={localStore}
            onClose={() => {
              killAllLocalMedia();
              onClose();
            }}
          />

          {/* Subtle Floating Reactions */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
            {floatingEmojis.map((e) => (
              <div
                key={e.id}
                style={{ left: `${e.x}%` }}
                className="absolute bottom-14 text-3xl transition-transform duration-700"
              >
                {e.emoji}
              </div>
            ))}
          </div>
        </div>

        {/* Clean Bottom Reaction & Control Bar */}
        <div className="px-4 sm:px-6 py-2 bg-[#0D0F14] border-t border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#8E95A5] mr-1 hidden sm:inline">Reactions</span>
            {['🔥', '❤️', '😱', '😂', '🍿', '👏'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                data-testid={`reaction-btn-${emoji}`}
                onClick={() => triggerReaction(emoji)}
                className="text-base px-2 py-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#8E95A5] font-mono">
            {isHost && activeMediaPeers.length > 0 && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'host_mute_all', action: 'host_mute_all' })}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[#F4F1EA] border border-white/10 cursor-pointer"
              >
                Mute Room
              </button>
            )}
            <div className="flex items-center gap-1.5">
              <Users size={12} className="text-[#E11D48]" />
              <span>{members.length} watching</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Rail: Clean Tabbed Chat + Friends & Voice Controls */}
      <div
        className={cn(
          'w-full lg:w-84 bg-[#0D0F14] border-l border-white/10 flex flex-col justify-between shrink-0 relative z-30',
          isMobileChatOpen ? 'h-80 lg:h-auto' : 'hidden lg:flex lg:h-auto'
        )}
      >
        {/* Rail Header Tabs */}
        <div className="p-3 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1 bg-[#08090C] p-0.5 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setRailTab('chat')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors',
                railTab === 'chat' ? 'bg-white/10 text-[#F4F1EA]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setRailTab('members')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors',
                railTab === 'members' ? 'bg-white/10 text-[#F4F1EA]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              Friends ({members.length})
            </button>
          </div>
          <span data-testid="party-room-count" className="text-xs font-mono-numbers text-[#8E95A5]">
            {members.length} in room
          </span>
        </div>

        {railTab === 'members' ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-0">
            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 text-[11px] text-[#8E95A5] space-y-1">
              <p className="font-semibold text-[#F4F1EA]">Camera &amp; Mic Safety</p>
              <p>
                Mic and camera start off for everyone. Press <kbd className="px-1 py-0.5 rounded bg-white/10 font-mono">M</kbd> or tap <strong className="text-[#E11D48]">Cut Mic &amp; Cam</strong> at any time to disconnect immediately.
              </p>
            </div>
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#F4F1EA] truncate">
                    {m.name} {m.id === userIdRef.current ? '(You)' : ''}
                  </p>
                  <p className="text-[10px] font-mono text-[#8E95A5]">
                    {m.role === 'host' ? 'Host' : 'Viewer'} • {m.micEnabled ? 'Mic On' : 'Muted'}
                    {m.camEnabled ? ' • Cam On' : ''}
                  </p>
                </div>
                {m.id !== userIdRef.current && (
                  <button
                    type="button"
                    onClick={() => setMutedPeerAudio((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    title={mutedPeerAudio[m.id] ? 'Unmute user' : 'Mute user locally'}
                  >
                    {mutedPeerAudio[m.id] ? <VolumeX size={13} className="text-rose-400" /> : <Volume2 size={13} />}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Compact Member Pills */}
            <div className="px-4 py-2 border-b border-white/10 flex flex-wrap gap-1.5 max-h-16 overflow-y-auto shrink-0 bg-black/20">
              {members.map((m) => (
                <span
                  key={m.id}
                  className={cn(
                    'text-[10px] font-mono px-2 py-0.5 rounded border inline-flex items-center gap-1',
                    m.role === 'host'
                      ? 'bg-[#E11D48]/15 text-[#E11D48] border-[#E11D48]/30 font-semibold'
                      : 'bg-white/5 text-[#8E95A5] border-white/10'
                  )}
                >
                  {m.micEnabled && <Mic size={9} className="text-emerald-400" />}
                  {m.camEnabled && <Video size={9} className="text-emerald-400" />}
                  {m.name} {m.role === 'host' ? '(Host)' : ''}
                </span>
              ))}
            </div>

            {/* Chat Messages */}
            <div
              data-testid="party-chat-messages"
              className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-0"
            >
              {messages.length === 0 ? (
                <div className="m-auto text-center py-6 text-xs text-[#8E95A5]">
                  No messages yet. Say hello to everyone in the room!
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="flex flex-col text-xs leading-relaxed">
                    <div className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'font-semibold',
                          m.isSystem
                            ? 'text-[#F59E0B]'
                            : m.senderName === usernameRef.current
                              ? 'text-emerald-400'
                              : 'text-[#E11D48]'
                        )}
                      >
                        {m.senderName}
                      </span>
                      <span className="text-[10px] text-[#8E95A5] font-mono-numbers">{m.timestamp}</span>
                    </div>
                    <p className="text-[#F4F1EA]/90 mt-0.5 break-words">{m.content}</p>
                  </div>
                ))
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Input */}
            <div className="p-3 border-t border-white/10 flex items-center gap-2 shrink-0">
              <input
                type="text"
                data-testid="party-chat-input"
                placeholder="Say something to the room..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                className="flex-1 px-3 py-2 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
              />
              <button
                type="button"
                data-testid="party-chat-send"
                onClick={sendMessage}
                disabled={!inputText.trim()}
                className="p-2 rounded-xl bg-[#E11D48] hover:bg-[#be123c] disabled:opacity-40 text-white transition-colors cursor-pointer"
              >
                <Send size={14} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Pre-Flight Camera & Audio Safety Preview Modal (prevents accidental mic/cam exposure) */}
      {safetyModalOpen && (
        <div
          data-testid="party-media-preview-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#12151C] border border-white/15 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                  Camera &amp; Voice Safety Check
                </h3>
                <p className="text-xs text-[#8E95A5] mt-0.5">
                  Preview yourself privately before anyone else in the room can see or hear you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGoLiveCountdown(null);
                  stopStreamTracks(previewStream);
                  setPreviewStream(null);
                  setSafetyModalOpen(false);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {previewError ? (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5">
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-400" />
                <span>{previewError}</span>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingMediaIntent.video && (
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#08090C] border border-white/10">
                    <video
                      ref={previewVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#F4F1EA]">
                      PRIVATE PREVIEW ONLY
                    </span>
                  </div>
                )}

                {pendingMediaIntent.audio && (
                  <div className="p-3 rounded-xl bg-[#08090C] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#8E95A5]">
                      <span>Microphone Test Level</span>
                      <span className="text-emerald-400">{micLevel > 5 ? 'Signal Detected' : 'Speak to test'}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${micLevel}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {goLiveCountdown !== null ? (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between">
                <span className="text-xs font-mono text-amber-200">
                  Going live to room in <strong>{goLiveCountdown}s</strong>...
                </span>
                <button
                  type="button"
                  onClick={() => setGoLiveCountdown(null)}
                  className="px-3 py-1 rounded-lg bg-[#E11D48] text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopStreamTracks(previewStream);
                    setPreviewStream(null);
                    setSafetyModalOpen(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-[#F4F1EA] cursor-pointer"
                >
                  Stay Muted / Off
                </button>
                {!previewError && previewStream && (
                  <>
                    <button
                      type="button"
                      onClick={() => setGoLiveCountdown(3)}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      Go Live (3s Delay)
                    </button>
                    <button
                      type="button"
                      data-testid="party-confirm-golive-btn"
                      onClick={() => void confirmGoLiveMedia()}
                      className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Go Live Now
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
