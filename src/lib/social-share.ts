import { decodeRepostPreview } from "./social-repost";

export function socialShareUrl(kind: "story" | "postare", id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Invalid post");
  return `https://exgame.app/stiri/${kind}/${id}`;
}

/** Attach the frame itself, not an expiring private storage URL. */
export function socialShareData(kind: "story" | "postare", id: string, preview?: string): ShareData {
  const url = socialShareUrl(kind, id);
  const text = kind === "story" ? "Uită-te la acest story pe EX GAMING" : "Uită-te la această postare pe EX GAMING";
  const data: ShareData = { title: "EX GAMING", text: `${text}\n${url}`, url };
  if (preview) {
    const bytes = decodeRepostPreview(preview);
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    data.files = [new File([buffer], `exgame-${id}.jpg`, { type: "image/jpeg" })];
  }
  return data;
}