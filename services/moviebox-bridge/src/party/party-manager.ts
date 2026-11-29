import { WebSocket, WebSocketServer } from 'ws';
import { IncomingMessage } from 'node:http';
import crypto from 'node:crypto';

export interface WatchPartyParticipant {
  id: string;
  name: string;
  role: 'host' | 'viewer';
  joinedAt: string;
  micEnabled?: boolean;
  camEnabled?: boolean;
}

export interface WatchPartyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  timestamp: string;
}

export interface WatchPartyPlaybackState {
  playing: boolean;
  positionSec: number;
  updatedAt: string;
}

export interface LiveWatchPartyRoom {
  id: string;
  roomCode: string;
  hostId: string;
  hostName: string;
  movieTitle: string;
  mediaId: string;
  mediaItem?: any;
  isPrivate: boolean;
  season: number;
  episode: number;
  playbackState: WatchPartyPlaybackState;
  participants: WatchPartyParticipant[];
  messages: WatchPartyChatMessage[];
  viewers: number;
  createdAt: string;
}

interface SocketClient {
  ws: WebSocket;
  participant: WatchPartyParticipant;
  roomCode: string;
}

export class WatchPartyManager {
  private roomsById = new Map<string, LiveWatchPartyRoom>();
  private roomsByCode = new Map<string, LiveWatchPartyRoom>();
  private clientsByRoom = new Map<string, Set<SocketClient>>();

  constructor() { }

  public generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  public createRoom(params: {
    roomCode?: string;
    hostId?: string;
    hostName?: string;
    movieTitle: string;
    mediaId?: string;
    mediaItem?: any;
    isPrivate?: boolean;
    season?: number;
    episode?: number;
  }): LiveWatchPartyRoom {
    let cleanCode = (params.roomCode || this.generateRoomCode()).trim().toUpperCase();
    if (cleanCode.length < 4) cleanCode = this.generateRoomCode();

    const hostId = params.hostId || `user_${crypto.randomUUID().slice(0, 8)}`;
    const hostName = (params.hostName || 'Host').trim();

    const existing = this.roomsByCode.get(cleanCode);
    if (existing) {
      if (params.movieTitle) existing.movieTitle = params.movieTitle;
      if (params.mediaId) existing.mediaId = params.mediaId;
      if (params.mediaItem) existing.mediaItem = params.mediaItem;
      if (params.hostName) existing.hostName = hostName;
      if (typeof params.isPrivate === 'boolean') existing.isPrivate = params.isPrivate;
      if (typeof params.season === 'number') existing.season = params.season;
      if (typeof params.episode === 'number') existing.episode = params.episode;
      this.broadcast(cleanCode, {
        type: 'room_state',
        room: {
          id: existing.id,
          roomCode: existing.roomCode,
          hostId: existing.hostId,
          hostName: existing.hostName,
          movieTitle: existing.movieTitle,
          mediaId: existing.mediaId,
          mediaItem: existing.mediaItem,
          season: existing.season,
          episode: existing.episode,
          playbackState: existing.playbackState,
          participants: existing.participants,
          messages: existing.messages,
          viewers: existing.viewers,
        },
      });
      return existing;
    }

    const id = `party_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const room: LiveWatchPartyRoom = {
      id,
      roomCode: cleanCode,
      hostId,
      hostName,
      movieTitle: params.movieTitle,
      mediaId: params.mediaId || (params.mediaItem?.id ? String(params.mediaItem.id) : `m_${Date.now()}`),
      mediaItem: params.mediaItem || null,
      isPrivate: Boolean(params.isPrivate),
      season: typeof params.season === 'number' ? params.season : 0,
      episode: typeof params.episode === 'number' ? params.episode : 0,
      playbackState: {
        playing: false,
        positionSec: 0,
        updatedAt: now,
      },
      participants: [],
      messages: [
        {
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'System',
          content: `Welcome to watch party ${cleanCode}! Playback sync is active.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
      viewers: 1,
      createdAt: now,
    };

    this.roomsById.set(id, room);
    this.roomsByCode.set(cleanCode, room);
    return room;
  }

  public getRoomByCode(code: string): LiveWatchPartyRoom | undefined {
    return this.roomsByCode.get(code.trim().toUpperCase());
  }

  public getRoomById(id: string): LiveWatchPartyRoom | undefined {
    return this.roomsById.get(id);
  }

  public listRooms(query?: string, includePrivate = false): LiveWatchPartyRoom[] {
    const cleanQ = (query || '').trim().toLowerCase();
    return Array.from(this.roomsById.values()).filter((r) => {
      if (!includePrivate && r.isPrivate) return false;
      if (!cleanQ) return true;
      return (
        r.roomCode.toLowerCase().includes(cleanQ) ||
        r.movieTitle.toLowerCase().includes(cleanQ) ||
        r.hostName.toLowerCase().includes(cleanQ)
      );
    });
  }

  public deleteRoom(id: string): boolean {
    const room = this.roomsById.get(id);
    if (!room) return false;
    this.roomsById.delete(id);
    this.roomsByCode.delete(room.roomCode);

    // Disconnect any active sockets
    const clients = this.clientsByRoom.get(room.roomCode);
    if (clients) {
      for (const client of clients) {
        try {
          client.ws.send(JSON.stringify({ type: 'room_closed', reason: 'Party terminated' }));
          client.ws.close();
        } catch {
          // ignore
        }
      }
      this.clientsByRoom.delete(room.roomCode);
    }
    return true;
  }

  public handleConnection(ws: WebSocket, req: IncomingMessage, roomCode: string) {
    const cleanCode = roomCode.trim().toUpperCase();
    let room = this.getRoomByCode(cleanCode);

    const url = new URL(req.url || '', 'http://127.0.0.1');
    const qUserId = url.searchParams.get('userId') || `user_${crypto.randomUUID().slice(0, 8)}`;
    const qUsername = url.searchParams.get('username') || 'Guest';
    const isHost = url.searchParams.get('isHost') === 'true' || (room && room.hostId === qUserId);

    if (!room) {
      // Auto-create room if joining by code directly
      const qTitle = url.searchParams.get('title') || 'Cinema Stream';
      room = this.createRoom({
        roomCode: cleanCode,
        hostId: qUserId,
        hostName: qUsername,
        movieTitle: qTitle,
      });
    }

    const participant: WatchPartyParticipant = {
      id: qUserId,
      name: qUsername,
      role: isHost ? 'host' : 'viewer',
      joinedAt: new Date().toISOString(),
      micEnabled: false,
      camEnabled: false,
    };

    // Upsert participant into room
    const existingIdx = room.participants.findIndex((p) => p.id === participant.id);
    if (existingIdx >= 0) {
      room.participants[existingIdx] = participant;
    } else {
      room.participants.push(participant);
    }
    room.viewers = room.participants.length;

    let roomClients = this.clientsByRoom.get(cleanCode);
    if (!roomClients) {
      roomClients = new Set();
      this.clientsByRoom.set(cleanCode, roomClients);
    }

    const client: SocketClient = { ws, participant, roomCode: cleanCode };
    roomClients.add(client);

    // Send immediate initial room state
    this.send(ws, {
      type: 'room_state',
      room: {
        id: room.id,
        roomCode: room.roomCode,
        hostId: room.hostId,
        hostName: room.hostName,
        movieTitle: room.movieTitle,
        mediaId: room.mediaId,
        mediaItem: room.mediaItem,
        season: room.season,
        episode: room.episode,
        playbackState: room.playbackState,
        participants: room.participants,
        messages: room.messages,
        viewers: room.viewers,
      },
      client: participant,
    });

    // Broadcast participant joined to all in room
    this.broadcast(cleanCode, {
      type: 'participant_joined',
      participant,
      participantsCount: room.participants.length,
      participants: room.participants,
    });

    ws.on('message', (raw) => {
      try {
        const payload = JSON.parse(raw.toString());
        if (!payload || typeof payload !== 'object') return;

        const actionType = payload.type || payload.action;
        switch (actionType) {
          case 'playback_sync': {
            if (typeof payload.positionSec === 'number') {
              room.playbackState = {
                playing: Boolean(payload.playing),
                positionSec: payload.positionSec,
                updatedAt: new Date().toISOString(),
              };
              // Relay sync to all OTHER clients in room
              this.broadcast(cleanCode, {
                type: 'playback_sync',
                playbackState: room.playbackState,
                senderId: participant.id,
              }, client);
            }
            break;
          }

          case 'chat_message': {
            const content = String(payload.content || '').trim();
            if (!content) return;
            const chatMsg: WatchPartyChatMessage = {
              id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: participant.id,
              senderName: participant.name,
              content,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            room.messages.push(chatMsg);
            if (room.messages.length > 100) room.messages.shift();
            this.broadcast(cleanCode, {
              type: 'chat_message',
              message: chatMsg,
            });
            break;
          }

          case 'reaction': {
            const emoji = String(payload.emoji || '🔥');
            const x = typeof payload.x === 'number' ? payload.x : Math.floor(Math.random() * 60) + 20;
            this.broadcast(cleanCode, {
              type: 'reaction',
              emoji,
              x,
              senderName: participant.name,
            });
            break;
          }

          case 'request_sync': {
            this.send(ws, {
              type: 'playback_sync',
              playbackState: room.playbackState,
              senderId: 'server',
            });
            break;
          }

          case 'ping': {
            this.send(ws, { type: 'pong' });
            break;
          }

          case 'media_state': {
            participant.micEnabled = Boolean(payload.micEnabled);
            participant.camEnabled = Boolean(payload.camEnabled);
            this.broadcast(cleanCode, {
              type: 'participant_media_state',
              participantId: participant.id,
              micEnabled: participant.micEnabled,
              camEnabled: participant.camEnabled,
              participants: room.participants,
            });
            break;
          }

          case 'rtc_offer':
          case 'rtc_answer':
          case 'rtc_ice_candidate': {
            const targetId = String(payload.targetId || '');
            if (!targetId) break;
            this.sendToParticipant(cleanCode, targetId, {
              type: actionType,
              senderId: participant.id,
              senderName: participant.name,
              sdp: payload.sdp,
              candidate: payload.candidate,
            });
            break;
          }

          case 'host_mute_all': {
            if (participant.role !== 'host') break;
            for (const p of room.participants) {
              if (p.id !== participant.id) {
                p.micEnabled = false;
                p.camEnabled = false;
              }
            }
            this.broadcast(
              cleanCode,
              {
                type: 'force_media_off',
                byHostName: participant.name,
                participants: room.participants,
              },
              client
            );
            break;
          }
        }
      } catch {
        // Ignore malformed socket message
      }
    });

    ws.on('close', () => {
      roomClients.delete(client);
      const stillConnected = Array.from(roomClients).some((c) => c.participant.id === participant.id);
      if (!stillConnected) {
        // Remove participant from room only when their last active socket closes
        room.participants = room.participants.filter((p) => p.id !== participant.id);
        room.viewers = room.participants.length;

        this.broadcast(cleanCode, {
          type: 'participant_left',
          participantId: participant.id,
          participantsCount: room.participants.length,
          participants: room.participants,
        });
      }

      if (roomClients.size === 0) {
        // Keep room available in memory for rejoining
      }
    });

    ws.on('error', () => {
      // Non-fatal socket error
    });
  }

  private send(ws: WebSocket, data: any) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(data));
      } catch {
        // ignore
      }
    }
  }

  private sendToParticipant(roomCode: string, targetId: string, data: any) {
    const clients = this.clientsByRoom.get(roomCode);
    if (!clients) return;
    const json = JSON.stringify(data);
    for (const c of clients) {
      if (c.participant.id === targetId && c.ws.readyState === WebSocket.OPEN) {
        try {
          c.ws.send(json);
        } catch {
          // ignore
        }
      }
    }
  }

  private broadcast(roomCode: string, data: any, excludeClient?: SocketClient) {
    const clients = this.clientsByRoom.get(roomCode);
    if (!clients) return;
    const json = JSON.stringify(data);
    for (const c of clients) {
      if (excludeClient && c === excludeClient) continue;
      if (c.ws.readyState === WebSocket.OPEN) {
        try {
          c.ws.send(json);
        } catch {
          // ignore
        }
      }
    }
  }
}
