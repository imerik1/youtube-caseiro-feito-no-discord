import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STREAM_CHUNK_SIZE_BYTES = 128 * 1024;

function parseRangeHeader(rangeHeader, fileSize) {
    if (!rangeHeader?.startsWith("bytes=")) {
        return null;
    }

    const [startText, endText] = rangeHeader.replace("bytes=", "").split("-");
    const start = Number.parseInt(startText, 10);
    const requestedEnd = endText ? Number.parseInt(endText, 10) : start + STREAM_CHUNK_SIZE_BYTES - 1;

    if (Number.isNaN(start) || start < 0 || start >= fileSize) {
        return null;
    }

    const end = Number.isNaN(requestedEnd)
        ? Math.min(start + STREAM_CHUNK_SIZE_BYTES - 1, fileSize - 1)
        : Math.min(requestedEnd, fileSize - 1);

    if (end < start) {
        return null;
    }

    return { start, end };
}

async function bootstrap() {
    const server = express();

    server.get("/", (req, res) => {
        res.type('.html').sendFile(path.resolve(__dirname, "index.html"));
    });

    server.get("/video/info", (req, res) => {
        res.json({ src: "/video/stream" });
    });

    server.get("/video/stream", async (req, res) => {
        const quality = req.query.quality ? req.query.quality : "360";
        const VIDEO_FILE_PATH = path.resolve(__dirname, `video_${quality}.mp4`);
        const { size: fileSize } = await stat(VIDEO_FILE_PATH);
        const range = parseRangeHeader(req.headers.range, fileSize);

        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Type", "video/mp4");

        if (!range) {
            res.setHeader("Content-Length", fileSize);
            createReadStream(VIDEO_FILE_PATH).pipe(res);
            return;
        }

        const { start, end } = range;
        const contentLength = end - start + 1;

        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        res.setHeader("Content-Length", contentLength);

        createReadStream(VIDEO_FILE_PATH, { start, end }).pipe(res);
    });

    server.listen(3000, () => {
        console.log("Escutando 3000");
    });
}

await bootstrap();
