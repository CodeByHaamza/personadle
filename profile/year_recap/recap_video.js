/**
 * profile/year_recap/recap_video.js — « Ton année » en vidéo, fabriquée dans le navigateur.
 *
 * Rien ne part au serveur : on filme un canvas (captureStream + MediaRecorder). C'est donc
 * en temps réel — 30 secondes de vidéo prennent 30 secondes. Pas de son : la musique de
 * Persona ferait retirer la vidéo des réseaux.
 */

import { drawPage } from "./recap_draw.js";

const PAGE_SECONDS = 2.7;
/** Un bilan complet a dix-huit pages : on accélère un peu plutôt que de dépasser. */
const MAX_SECONDS = 45;
const FINAL_SECONDS = 4.2;
/** Limite d'envoi de Discord sans Nitro : 10 Mo. On vise 8,5 pour la marge. */
const MAX_BITS = 8.5 * 8 * 1024 * 1024;
/** MP4 d'abord : c'est ce que lisent Discord, Instagram et les téléphones. */
const TYPES = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

export const videoType = () =>
  typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream
    ? null
    : (TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null);

/** Début de chaque page, et durée totale. */
export function timeline(count) {
  const page = Math.min(PAGE_SECONDS, (MAX_SECONDS - FINAL_SECONDS) / Math.max(1, count - 1));
  const starts = Array.from({ length: count }, (_, i) => i * page);
  return { starts, total: (count - 1) * page + FINAL_SECONDS };
}

/**
 * @param {object[]} pages
 * @param {object} images
 * @param {{ canvas: HTMLCanvasElement, onProgress: (ratio: number, page: number) => void, signal: AbortSignal }} opts
 *        `canvas` : celui qu'on filme, affiché au joueur pendant l'enregistrement
 * @returns {Promise<Blob>}
 */
export function recordRecap(pages, images, { canvas, onProgress, signal }) {
  const type = videoType();
  if (!type) return Promise.reject(new Error("MediaRecorder"));
  const { starts, total } = timeline(pages.length);
  const ctx = canvas.getContext("2d");
  const previous = document.createElement("canvas");
  previous.width = canvas.width;
  previous.height = canvas.height;

  return new Promise((resolve, reject) => {
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: Math.min(5_000_000, Math.floor(MAX_BITS / total)),
    });
    const chunks = [];
    let elapsed = 0;
    let last = null;
    let index = 0;
    let raf = 0;

    const stop = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onHide);
      if (recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
    };
    // Onglet caché : le navigateur ne dessine plus. On suspend au lieu de filmer du figé.
    const onHide = () => {
      last = null;
      if (document.hidden && recorder.state === "recording") recorder.pause();
      else if (!document.hidden && recorder.state === "paused") recorder.resume();
    };
    const frame = (now) => {
      if (signal.aborted) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      if (last !== null) elapsed += (now - last) / 1000;
      last = now;
      if (index < pages.length - 1 && elapsed >= starts[index + 1]) {
        previous.getContext("2d").drawImage(canvas, 0, 0);
        index++;
      }
      drawPage(ctx, pages[index], images, elapsed - starts[index], index ? previous : null);
      onProgress(Math.min(1, elapsed / total), index);
      if (elapsed >= total) stop();
    };

    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onerror = (e) => {
      stop();
      reject(e.error ?? new Error("MediaRecorder"));
    };
    recorder.onstop = () =>
      signal.aborted
        ? reject(new DOMException("aborted", "AbortError"))
        : resolve(new Blob(chunks, { type: type.split(";")[0] }));
    signal.addEventListener("abort", stop, { once: true });
    document.addEventListener("visibilitychange", onHide);
    drawPage(ctx, pages[0], images, 0);
    recorder.start(1000);
    raf = requestAnimationFrame(frame);
  });
}
