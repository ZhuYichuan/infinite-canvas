import voicesData from "@/data/system-presets/voices.json";

export const audioVoiceOptions = (
    voicesData.assets as Array<{ id: string; name: string; subtitle?: string; lang?: string }>
).map((item) => ({
    value: item.id,
    label: item.subtitle ? `${item.name} (${item.subtitle})` : item.name,
    title: item.name,
    lang: item.lang,
}));

export const DEFAULT_AUDIO_VOICE = audioVoiceOptions[0]?.value || "zh-confident-young-male";

export const audioFormatOptions = [
    { value: "mp3", label: "MP3" },
    { value: "wav", label: "WAV" },
    { value: "opus", label: "Opus" },
    { value: "aac", label: "AAC" },
    { value: "flac", label: "FLAC" },
    { value: "pcm", label: "PCM" },
];

export function normalizeAudioVoiceValue(value: string) {
    return audioVoiceOptions.some((item) => item.value === value) ? value : DEFAULT_AUDIO_VOICE;
}

export function normalizeAudioFormatValue(value: string) {
    return audioFormatOptions.some((item) => item.value === value) ? value : "mp3";
}

export function normalizeAudioSpeedValue(value: string) {
    const speed = Number(value);
    if (!Number.isFinite(speed)) return "1";
    return String(Math.max(0.25, Math.min(4, Number(speed.toFixed(2)))));
}

export function audioVoiceLabel(value: string) {
    const voice = normalizeAudioVoiceValue(value);
    return audioVoiceOptions.find((item) => item.value === voice)?.label || voice;
}

export function audioFormatLabel(value: string) {
    const format = normalizeAudioFormatValue(value);
    return audioFormatOptions.find((item) => item.value === format)?.label || format;
}

export function audioSpeedLabel(value: string) {
    return `${normalizeAudioSpeedValue(value)}x`;
}

export function audioMimeType(format: string) {
    if (format === "wav") return "audio/wav";
    if (format === "opus") return "audio/opus";
    if (format === "aac") return "audio/aac";
    if (format === "flac") return "audio/flac";
    if (format === "pcm") return "audio/pcm";
    return "audio/mpeg";
}

/** 根据 URL、文件路径或 MIME 类型推断标准音频扩展名 ('wav' | 'mp3' | 'opus' | 'aac' | 'flac') */
export function resolveAudioExtension(urlOrMime?: string): string {
    if (!urlOrMime) return "mp3";
    const lower = urlOrMime.toLowerCase();
    if (lower.includes(".wav") || lower.includes("audio/wav")) return "wav";
    if (lower.includes(".ogg") || lower.includes("audio/ogg") || lower.includes(".opus") || lower.includes("audio/opus")) return "opus";
    if (lower.includes(".aac") || lower.includes("audio/aac")) return "aac";
    if (lower.includes(".flac") || lower.includes("audio/flac")) return "flac";
    return "mp3";
}

/** 根据 URL、文件路径或扩展名推断标准音频 MIME 类型 */
export function resolveAudioMimeType(urlOrExt?: string): string {
    const ext = resolveAudioExtension(urlOrExt);
    return audioMimeType(ext);
}
