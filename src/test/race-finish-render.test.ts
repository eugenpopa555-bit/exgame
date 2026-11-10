import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  download: vi.fn(),
  decode: vi.fn(),
  draw: vi.fn(),
}));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { storage: { from: () => ({ download: mocks.download }) } } }));
vi.mock('@tanstack/react-start/server', () => ({ getRequest: () => ({ url: 'https://exgame.app/' }) }));
vi.mock('opentype.js', () => ({ parse: () => ({ getKerningValue: () => 0 }) }));
vi.mock('pureimage', () => ({
  registerFont: () => ({}),
  decodeJPEGFromStream: mocks.decode,
  make: (width: number, height: number) => ({ width, height, getContext: () => ({
    fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    fillText: vi.fn(), measureText: () => ({ width: 40 }), drawImage: mocks.draw,
  }) }),
  encodeJPEGToStream: async (_image: unknown, stream: { write: (bytes: Uint8Array) => void }) => { stream.write(new Uint8Array([255, 216, 255, 217])); },
}));
import { renderRaceResultImage } from '@/lib/race-result-image.server';

const winnerId = '22222222-2222-4222-8222-222222222222';
const path = `11111111-1111-4111-8111-111111111111/1234/${winnerId}.jpg`;
const players = [{ user_id: winnerId, nickname: 'Winner', avatar: null, finished: true }];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))));
});

describe('Telegram real finish capture', () => {
  it('does not generate an avatar-only result when the car screenshot is missing', async () => {
    mocks.download.mockResolvedValue({ data: null, error: { message: 'Not found' } });
    await expect(renderRaceResultImage({ winnerId, players, finishImagePath: path })).rejects.toThrow('Finish photo not yet available');
    expect(mocks.draw).not.toHaveBeenCalled();
  });

  it('draws the actual private winner screenshot into the gold frame', async () => {
    const capture = { width: 844, height: 390 };
    mocks.download.mockResolvedValue({ data: { arrayBuffer: async () => new Uint8Array([255, 216, 255, 217]).buffer }, error: null });
    mocks.decode.mockResolvedValue(capture);
    const jpeg = await renderRaceResultImage({ winnerId, players, finishImagePath: path });
    expect(mocks.download).toHaveBeenCalledWith(path);
    expect(mocks.draw).toHaveBeenCalledWith(capture, expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number), 40, 144, 480, 320);
    expect(jpeg.slice(0, 2)).toEqual(new Uint8Array([255, 216]));
  });
});