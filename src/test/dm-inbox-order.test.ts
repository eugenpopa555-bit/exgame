import { describe, expect, it } from 'vitest';
import { compareInbox } from '@/lib/dm-inbox-order';

const older = '2026-12-09T10:00:00Z';
const newer = '2026-12-09T11:00:00Z';
const favorites = new Set(['favorite']);
describe('conversation priority', () => {
  it('puts the conversation with the newest outgoing message before unread senders and favorites', () => {
    const mine = {peer_id:'written', unread:0, last_at:newer, last_mine:true};
    expect(compareInbox(mine, {peer_id:'sender', unread:2, last_at:older}, favorites)).toBeLessThan(0);
    expect(compareInbox(mine, {peer_id:'favorite', unread:0, last_at:older}, favorites)).toBeLessThan(0);
  });
  it('puts a newly written conversation before an older outgoing favorite', () => {
    expect(compareInbox({peer_id:'written', unread:0, last_at:newer, last_mine:true}, {peer_id:'favorite', unread:0, last_at:older, last_mine:true}, favorites)).toBeLessThan(0);
  });
  it('does not let an older outgoing conversation overtake newer incoming activity', () => {
    expect(compareInbox({peer_id:'written', unread:0, last_at:older, last_mine:true}, {peer_id:'sender', unread:1, last_at:newer}, favorites)).toBeGreaterThan(0);
    expect(compareInbox({peer_id:'written', unread:0, last_at:older, last_mine:true}, {peer_id:'favorite', unread:0, last_at:newer}, favorites)).toBeGreaterThan(0);
  });
  it('puts an unread sender before a read favorite', () => {
    expect(compareInbox({peer_id:'sender', unread:1, last_at:older}, {peer_id:'favorite', unread:0, last_at:newer}, favorites)).toBeLessThan(0);
  });
  it('puts the latest unread message first regardless of favorites or count', () => {
    expect(compareInbox({peer_id:'sender', unread:1, last_at:newer}, {peer_id:'favorite', unread:5, last_at:older}, favorites)).toBeLessThan(0);
  });
  it('restores favorite priority after messages are read', () => {
    expect(compareInbox({peer_id:'sender', unread:0, last_at:newer}, {peer_id:'favorite', unread:0, last_at:older}, favorites)).toBeGreaterThan(0);
  });
  it('orders other read conversations by latest activity, with empty chats last', () => {
    expect(compareInbox({peer_id:'new', unread:0, last_at:newer}, {peer_id:'old', unread:0, last_at:older}, favorites)).toBeLessThan(0);
    expect(compareInbox({peer_id:'new', unread:0, last_at:newer}, {peer_id:'empty', unread:0, last_at:null}, favorites)).toBeLessThan(0);
  });
});