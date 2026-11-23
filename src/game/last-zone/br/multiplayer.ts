import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { CharacterGender, RemotePlayerPacket } from './types';

export interface DamagePacket {
  targetId: string;
  attackerId: string;
  attackerName: string;
  weapon: string;
  amount: number;
  headshot: boolean;
}

export interface ShotPacket {
  shooterId: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
}

export interface MultiplayerCallbacks {
  onRemoteState: (packet: RemotePlayerPacket) => void;
  onRemoteLeave: (playerId: string) => void;
  onDamageReceived: (packet: DamagePacket) => void;
  onRemoteShot: (packet: ShotPacket) => void;
}

/**
 * Real-time multiplayer sync over Lovable Cloud Realtime (Presence + Broadcast).
 * Players joining the same mode room see each other's positions, animations,
 * shots and damage in real time (supports 2+ players testing together).
 */
export class BrMultiplayerRoom {
  private channel: RealtimeChannel | null = null;
  private lastSendAt = 0;
  public readonly localId: string;
  public readonly localName: string;

  constructor(
    private readonly roomKey: string,
    localId: string,
    localName: string,
    private readonly callbacks: MultiplayerCallbacks,
  ) {
    this.localId = localId;
    this.localName = localName;
  }

  connect(gender: CharacterGender) {
    const ch = supabase.channel(`exg-last-zone-${this.roomKey}`, {
      config: { presence: { key: this.localId } },
    });

    ch.on('broadcast', { event: 'state' }, ({ payload }) => {
      const p = payload as RemotePlayerPacket | undefined;
      if (!p || p.id === this.localId) return;
      this.callbacks.onRemoteState(p);
    });

    ch.on('broadcast', { event: 'shot' }, ({ payload }) => {
      const p = payload as ShotPacket | undefined;
      if (!p || p.shooterId === this.localId) return;
      this.callbacks.onRemoteShot(p);
    });

    ch.on('broadcast', { event: 'damage' }, ({ payload }) => {
      const p = payload as DamagePacket | undefined;
      if (!p || p.targetId !== this.localId) return;
      this.callbacks.onDamageReceived(p);
    });

    ch.on('presence', { event: 'leave' }, ({ key }) => {
      if (key && key !== this.localId) {
        this.callbacks.onRemoteLeave(key);
      }
    });

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track({ id: this.localId, name: this.localName, gender, joinedAt: Date.now() });
      }
    });

    this.channel = ch;
  }

  sendState(packet: RemotePlayerPacket, force = false) {
    if (!this.channel) return;
    const now = performance.now();
    if (!force && now - this.lastSendAt < 65) return; // ~15 Hz
    this.lastSendAt = now;
    void this.channel.send({ type: 'broadcast', event: 'state', payload: packet });
  }

  sendShot(packet: ShotPacket) {
    if (!this.channel) return;
    void this.channel.send({ type: 'broadcast', event: 'shot', payload: packet });
  }

  sendDamage(packet: DamagePacket) {
    if (!this.channel) return;
    void this.channel.send({ type: 'broadcast', event: 'damage', payload: packet });
  }

  disconnect() {
    if (this.channel) {
      void supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }
}