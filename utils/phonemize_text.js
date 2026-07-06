const _ATTACHING_PUNCT = new Set([".", ",", "!", "?", ";", ":"]);

const _EMOTION_SPLIT_RE =
    /(\[cười\]|\[thở dài\]|\[hắng giọng\]|<\|emotion_\d+\|>)/g;

const MAX_CACHE_SIZE = 1024;
const phonemizeCache = new Map();

function _phonemizeCached(text, puncNorm = true) {
    const key = `${puncNorm}:${text}`;

    // Cache hit
    if (phonemizeCache.has(key)) {
        const value = phonemizeCache.get(key);

        // Đưa lên cuối Map để mô phỏng LRU
        phonemizeCache.delete(key);
        phonemizeCache.set(key, value);

        return value;
    }

    // Cache miss
    const result = _getPipeline().run(text, puncNorm);

    // Nếu đầy thì xóa phần tử cũ nhất
    if (phonemizeCache.size >= MAX_CACHE_SIZE) {
        const oldestKey = phonemizeCache.keys().next().value;
        phonemizeCache.delete(oldestKey);
    }

    phonemizeCache.set(key, result);

    return result;
}

function _emotionTagToken(part) {
    const map = {
        "[cười]": "<|emotion_1|>",
        "[thở dài]": "<|emotion_2|>",
        "[hắng giọng]": "<|emotion_3|>",
    };

    if (part.startsWith("<|emotion_")) {
        return part;
    }

    return map[part] ?? null;
}

function puncNorm(text) {
    if (!text) return text;
    if (/[.!?]$/.test(text)) return text;
    return text + ".";
}

function phonemizeTextWithEmotions(text) {
    // Fast path: không có emotion thì dùng cache luôn
    if (!text.includes("[") && !text.includes("<|emotion_")) {
        return _phonemizeCached(text);
    }

    let out = "";

    // _EMOTION_SPLIT_RE phải là RegExp có capturing group
    const parts = text.split(_EMOTION_SPLIT_RE);

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];

        // Các phần lẻ là emotion token
        const token = (i % 2 === 1) ? _emotionTagToken(part) : null;

        if (token !== null && token !== undefined) {
            out = out ? `${out} ${token}` : token;
            continue;
        }

        // Fragment giữa các emotion token:
        // KHÔNG punc_norm để tránh chèn "." vào giữa câu.
        let ph = "";
        if (part && part.trim()) {
            ph = _phonemizeCached(part, false); // punc_norm = false
        }

        if (!ph) {
            continue;
        }

        if (!out) {
            out = ph;
        } else if (_ATTACHING_PUNCT.has(ph[0])) {
            // punctuation dính vào token trước
            out += ph;
        } else {
            out += " " + ph;
        }
    }

    // Chuẩn hóa dấu cuối cho toàn chunk
    return puncNorm(out);
}


console.log(phonemizeTextWithEmotions("xin chào"));
console.log(phonemizeTextWithEmotions("xin chào [cười] bạn"));
console.log(phonemizeTextWithEmotions("ôi [thở dài] mệt quá"));
console.log(phonemizeTextWithEmotions("hello <|emotion_2|> world"));
