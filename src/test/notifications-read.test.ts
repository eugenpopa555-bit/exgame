import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { markRaceInvitationRead, markNotificationsRead, setNotificationsReadCache } from '@/lib/notifications';

const userId = '11111111-1111-4111-8111-111111111111';
const roomId = '33333333-3333-4333-8333-333333333333';
const rows = [
  { id: 'race', read: false, race_room_id: roomId },
  { id: 'friend', read: false, race_room_id: null },
  { id: 'old', read: true, race_room_id: null },
];

function client() {
  const qc = new QueryClient();
  qc.setQueryData(['notifications', userId], rows);
  return qc;
}

describe('notification read state', () => {
  it('marks only the selected invitation read immediately', () => {
    const qc = client();
    setNotificationsReadCache(qc, userId, ['race']);
    expect(qc.getQueryData(['notifications', userId])).toEqual([{ ...rows[0], read: true }, rows[1], rows[2]]);
  });

  it('marks every unread row read for Citește tot without touching already-read rows', () => {
    const qc = client();
    setNotificationsReadCache(qc, userId);
    expect(qc.getQueryData(['notifications', userId])).toEqual([{ ...rows[0], read: true }, { ...rows[1], read: true }, rows[2]]);
  });

  it('an empty selection never turns into mark-all', async () => {
    const qc = client();
    await expect(markNotificationsRead(qc, userId, [])).resolves.toBe(true);
    expect(qc.getQueryData(['notifications', userId])).toEqual(rows);
  });

  it('an accepted race popup clears only that room, not friend alerts', async () => {
    const qc = client();
    await markRaceInvitationRead(qc, userId, '99999999-9999-4999-8999-999999999999');
    expect(qc.getQueryData(['notifications', userId])).toEqual(rows);
  });
});
