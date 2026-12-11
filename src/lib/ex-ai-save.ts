/** Hands a picture to the phone: the share sheet where it can save files, otherwise a normal download. */
export async function saveAiPicture(url: string): Promise<void> {
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], 'ex-ai.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = 'ex-ai.jpg'; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  } catch { /* The player closed the share sheet. */ }
}
