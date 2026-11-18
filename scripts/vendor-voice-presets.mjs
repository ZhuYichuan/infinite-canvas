#!/usr/bin/env node
/**
 * 内置系统预设声音资产（Voice Preset Assets）同步与构建脚本。
 *
 * 职责：
 * 1. 从指定源目录扫描 17 个 WAV 音频样本；
 * 2. 拷贝至 web/public/presets/voices/ 静态资源目录；
 * 3. 解析 WAV 文件头提取精确采样率、声道数与播放时长（毫秒）；
 * 4. 提取角色音色元数据（语言、性别、年龄段、性格标签、提示词描述）；
 * 5. 生成 web/src/data/system-presets/voices.json 静态预设索引。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_SOURCE_DIR =
    process.env.VOICE_PRESETS_DIR ||
    (fs.existsSync(path.resolve(REPO_ROOT, "voices"))
        ? path.resolve(REPO_ROOT, "voices")
        : "/Users/group/Documents/coder/agentwork/test/director/voices");
const TARGET_AUDIO_DIR = path.resolve(REPO_ROOT, "web/public/presets/voices");
const TARGET_JSON_PATH = path.resolve(REPO_ROOT, "web/src/data/system-presets/voices.json");

/**
 * 解析 WAV 头部的 "fmt " 与 "data" chunk，计算无损音频精确时长（毫秒）。
 */
function readWavMetadata(filePath) {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
        throw new Error(`Invalid WAV file header: ${filePath}`);
    }

    let sampleRate = 48000;
    let byteRate = 192000;
    let channels = 2;
    let bitsPerSample = 16;
    let dataSize = 0;

    let pos = 12;
    while (pos < buf.length - 8) {
        const chunkId = buf.toString("ascii", pos, pos + 4);
        const chunkSize = buf.readUInt32LE(pos + 4);
        if (chunkId === "fmt ") {
            channels = buf.readUInt16LE(pos + 10);
            sampleRate = buf.readUInt32LE(pos + 12);
            byteRate = buf.readUInt32LE(pos + 16);
            bitsPerSample = buf.readUInt16LE(pos + 22);
        } else if (chunkId === "data") {
            dataSize = chunkSize;
            break;
        }
        pos += 8 + chunkSize;
    }

    const durationSeconds = byteRate > 0 && dataSize > 0 ? dataSize / byteRate : 0;
    return {
        sampleRate,
        channels,
        bitsPerSample,
        dataSize,
        durationMs: Math.round(durationSeconds * 1000),
    };
}

/**
 * 音色元数据预设字典
 */
const VOICE_PROFILES = {
    "English-Bright-High-Pitched-Teenage-Female-v1.wav": {
        id: "en-bright-high-pitched-teenage-female",
        name: "Bright High-Pitched Teenage Female",
        series: "en",
        group: "female",
        subtitle: "Teenage / High-Pitched",
        promptText: "Clear bright high-pitched teenage female voice",
        lang: "en",
        gender: "female",
        tags: ["Bright", "High-Pitched", "Teenage", "Female"],
    },
    "English-Bright-High-Pitched-Teenage-Male-v1.wav": {
        id: "en-bright-high-pitched-teenage-male",
        name: "Bright High-Pitched Teenage Male",
        series: "en",
        group: "male",
        subtitle: "Teenage / Energetic",
        promptText: "Clear bright high-pitched teenage male voice",
        lang: "en",
        gender: "male",
        tags: ["Bright", "High-Pitched", "Teenage", "Male"],
    },
    "English-Exhausted-Weak-Young-Male-v1.wav": {
        id: "en-exhausted-weak-young-male",
        name: "Exhausted Weak Young Male",
        series: "en",
        group: "male",
        subtitle: "Young / Tired",
        promptText: "Exhausted breathless weak young male voice",
        lang: "en",
        gender: "male",
        tags: ["Exhausted", "Weak", "Young", "Male"],
    },
    "English-Ultra-High-Pitched-Teenage-Male-v1.wav": {
        id: "en-ultra-high-pitched-teenage-male",
        name: "Ultra High-Pitched Teenage Male",
        series: "en",
        group: "male",
        subtitle: "Teenage / Ultra High-Pitched",
        promptText: "Ultra high-pitched excited teenage male voice",
        lang: "en",
        gender: "male",
        tags: ["Ultra High-Pitched", "Teenage", "Male"],
    },
    "冷硬自信青年男声-v1.wav": {
        id: "zh-confident-young-male",
        name: "冷硬自信青年男声",
        series: "zh",
        group: "male",
        subtitle: "青年 / 冷硬自信",
        promptText: "冷硬坚定、充满自信的青年男声",
        lang: "zh",
        gender: "male",
        tags: ["冷硬", "自信", "青年", "男声"],
    },
    "冷静知性成年女声-v1.wav": {
        id: "zh-calm-intellectual-adult-female",
        name: "冷静知性成年女声",
        series: "zh",
        group: "female",
        subtitle: "成年 / 冷静知性",
        promptText: "从容克制、知性干练的成年女声",
        lang: "zh",
        gender: "female",
        tags: ["冷静", "知性", "成年", "女声"],
    },
    "慈祥睿智老年男声-v1.wav": {
        id: "zh-kind-wise-elderly-male",
        name: "慈祥睿智老年男声",
        series: "zh",
        group: "male",
        subtitle: "老年 / 慈祥睿智",
        promptText: "阅历丰富、慈祥温和的老年长者男声",
        lang: "zh",
        gender: "male",
        tags: ["慈祥", "睿智", "老年", "男声"],
    },
    "明亮高亢青年音-v2.wav": {
        id: "zh-bright-resonant-young-male",
        name: "明亮高亢青年音",
        series: "zh",
        group: "male",
        subtitle: "青年 / 明亮高亢",
        promptText: "清澈饱满、高亢明亮的青年音",
        lang: "zh",
        gender: "male",
        tags: ["明亮", "高亢", "青年", "男声"],
    },
    "沉静青年男声-v1.wav": {
        id: "zh-quiet-composed-young-male",
        name: "沉静青年男声",
        series: "zh",
        group: "male",
        subtitle: "青年 / 沉静内敛",
        promptText: "低调沉静、舒缓柔和的青年男声",
        lang: "zh",
        gender: "male",
        tags: ["沉静", "内敛", "青年", "男声"],
    },
    "清冷疏离年轻女声-v1.wav": {
        id: "zh-aloof-distant-young-female",
        name: "清冷疏离年轻女声",
        series: "zh",
        group: "female",
        subtitle: "年轻 / 清冷疏离",
        promptText: "语调冷淡、带有些许疏离感的年轻女声",
        lang: "zh",
        gender: "female",
        tags: ["清冷", "疏离", "年轻", "女声"],
    },
    "清澈自然少年音-v1.wav": {
        id: "zh-clear-natural-teenage-male",
        name: "清澈自然少年音",
        series: "zh",
        group: "male",
        subtitle: "少年 / 清澈自然",
        promptText: "干净纯粹、自然生动的少年音",
        lang: "zh",
        gender: "male",
        tags: ["清澈", "自然", "少年", "男声"],
    },
    "清透克制年轻女声-v1.wav": {
        id: "zh-crisp-restrained-young-female",
        name: "清透克制年轻女声",
        series: "zh",
        group: "female",
        subtitle: "年轻 / 清透克制",
        promptText: "清脆通透、平缓克制的年轻女声",
        lang: "zh",
        gender: "female",
        tags: ["清透", "克制", "年轻", "女声"],
    },
    "温厚沉稳青年男声-v1.wav": {
        id: "zh-warm-steady-young-male",
        name: "温厚沉稳青年男声",
        series: "zh",
        group: "male",
        subtitle: "青年 / 温厚沉稳",
        promptText: "温和厚重、给人安全感的沉稳青年男声",
        lang: "zh",
        gender: "male",
        tags: ["温厚", "沉稳", "青年", "男声"],
    },
    "温柔治愈成年女声-v1.wav": {
        id: "zh-gentle-healing-adult-female",
        name: "温柔治愈成年女声",
        series: "zh",
        group: "female",
        subtitle: "成年 / 温柔治愈",
        promptText: "柔和细腻、温暖治愈的成年女声",
        lang: "zh",
        gender: "female",
        tags: ["温柔", "治愈", "成年", "女声"],
    },
    "灵动活泼年轻女声-v1.wav": {
        id: "zh-lively-cheerful-young-female",
        name: "灵动活泼年轻女声",
        series: "zh",
        group: "female",
        subtitle: "年轻 / 灵动活泼",
        promptText: "轻快俏皮、生动富有朝气的年轻女声",
        lang: "zh",
        gender: "female",
        tags: ["灵动", "活泼", "年轻", "女声"],
    },
    "磁性沧桑中年男声-v1.wav": {
        id: "zh-magnetic-weathered-middle-aged-male",
        name: "磁性沧桑中年男声",
        series: "zh",
        group: "male",
        subtitle: "中年 / 磁性沧桑",
        promptText: "低沉沙哑、历经沧桑的磁性中年男声",
        lang: "zh",
        gender: "male",
        tags: ["磁性", "沧桑", "中年", "男声"],
    },
    "童真自然女童声-v1.wav": {
        id: "zh-innocent-natural-child-female",
        name: "童真自然女童声",
        series: "zh",
        group: "child",
        subtitle: "童声 / 童真自然",
        promptText: "稚嫩清脆、充满童真天性的女童音",
        lang: "zh",
        gender: "child",
        tags: ["童真", "自然", "童声", "女声"],
    },
};

function main() {
    const sourceDir = process.argv[2] || DEFAULT_SOURCE_DIR;
    if (!fs.existsSync(sourceDir)) {
        console.error(`Source directory not found: ${sourceDir}`);
        process.exit(1);
    }

    fs.mkdirSync(TARGET_AUDIO_DIR, { recursive: true });
    fs.mkdirSync(path.dirname(TARGET_JSON_PATH), { recursive: true });

    const files = fs.readdirSync(sourceDir).filter((file) => file.endsWith(".wav"));
    console.log(`Found ${files.length} voice WAV files in ${sourceDir}`);

    const assets = [];

    for (const file of files) {
        const srcPath = path.join(sourceDir, file);
        const destPath = path.join(TARGET_AUDIO_DIR, file);

        fs.copyFileSync(srcPath, destPath);

        const wavMeta = readWavMetadata(srcPath);
        const profile = VOICE_PROFILES[file] || {
            id: file.replace(/\.wav$/i, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-"),
            name: file.replace(/\.wav$/i, ""),
            series: file.startsWith("English") ? "en" : "zh",
            group: "other",
            subtitle: "Voice Reference",
            promptText: file.replace(/\.wav$/i, ""),
            lang: file.startsWith("English") ? "en" : "zh",
            gender: "other",
            tags: ["Voice"],
        };

        assets.push({
            id: profile.id,
            series: profile.series,
            name: profile.name,
            group: profile.group,
            subtitle: profile.subtitle,
            promptText: profile.promptText,
            nsfw: false,
            audioUrl: `/presets/voices/${file}`,
            durationMs: wavMeta.durationMs,
            lang: profile.lang,
            gender: profile.gender,
            tags: profile.tags,
            format: "wav",
            sampleRate: wavMeta.sampleRate,
        });
    }

    // 稳定排序：中文优先，男/女/童排序
    assets.sort((a, b) => {
        if (a.series !== b.series) return a.series === "zh" ? -1 : 1;
        return a.name.localeCompare(b.name, "zh-CN");
    });

    const zhCount = assets.filter((a) => a.series === "zh").length;
    const enCount = assets.filter((a) => a.series === "en").length;

    const dataset = {
        generatedAt: new Date().toISOString(),
        source: "director/voices",
        series: [
            {
                id: "zh",
                name: "中文音色",
                count: zhCount,
                nsfw: false,
                groups: ["男声", "女声", "童声"],
            },
            {
                id: "en",
                name: "English Voices",
                count: enCount,
                nsfw: false,
                groups: ["Male", "Female"],
            },
        ],
        assets,
    };

    fs.writeFileSync(TARGET_JSON_PATH, JSON.stringify(dataset, null, 2), "utf-8");
    console.log(`Successfully vendored ${assets.length} voices to ${TARGET_AUDIO_DIR}`);
    console.log(`Successfully generated index at ${TARGET_JSON_PATH}`);
}

main();
