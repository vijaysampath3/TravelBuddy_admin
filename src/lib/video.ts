export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

const UNPLAYABLE = 'This video cannot be played. Save it as an MP4 with H.264 video and try again.';

/** Checks that a video plays and takes a picture from it to use as the cover. */
export async function readVideo(url: string): Promise<{ cover: File; seconds: number }> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const next = (event: string) => new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(UNPLAYABLE)), 20000);
    const settle = (finish: () => void) => () => {
      window.clearTimeout(timer);
      finish();
    };
    video.addEventListener(event, settle(resolve), { once: true });
    video.addEventListener('error', settle(() => reject(new Error(UNPLAYABLE))), { once: true });
  });

  try {
    const loaded = next('loadeddata');
    video.src = url;
    await loaded;
    // Zero width means that the browser plays only the sound.
    if (!video.videoWidth) throw new Error(UNPLAYABLE);
    const seeked = next('seeked');
    video.currentTime = Math.min(1, video.duration / 2);
    await seeked;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error(UNPLAYABLE);
    return { cover: new File([blob], 'cover.jpg', { type: 'image/jpeg' }), seconds: video.duration };
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
