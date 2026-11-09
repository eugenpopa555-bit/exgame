export const RACE_FINISH_PHOTO_MAX_BYTES = 4 * 1024 * 1024;

/** The same deterministic private path is written by the finish trigger and the winner upload. */
export function raceFinishPhotoPath(roomId: string, startsAt: string, winnerId: string) {
  const milliseconds = Date.parse(startsAt);
  if (!/^[0-9a-f-]{36}$/i.test(roomId) || !/^[0-9a-f-]{36}$/i.test(winnerId) || !Number.isFinite(milliseconds)) return null;
  return `${roomId.toLowerCase()}/${Math.floor(milliseconds)}/${winnerId.toLowerCase()}.jpg`;
}

export function isRaceFinishJpeg(bytes: Uint8Array) {
  return bytes.length >= 2048
    && bytes.length <= RACE_FINISH_PHOTO_MAX_BYTES
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
}
