import { createVoiceRecorder } from './reflection-voice.js';

export function createIdeaRecorder({ save, ...options }) {
  return createVoiceRecorder({
    ...options,
    id: 'idea-voice-dialog',
    label: 'Ghi âm ý tưởng',
    sendAtLimit: false,
    async processTranscript({ capture, original, progress, request, active }) {
      progress.title ??= await request('title', original);
      if (active()) save(capture, { title: progress.title, note: original });
    },
  });
}
