import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

const MAX_FILE_BYTES = 500 * 1024 * 1024;
const MAX_CONCURRENT_DOWNLOADS = 2;
const DOWNLOAD_TTL_MS = 15 * 60 * 1000;
const downloads = new Map();
let activeDownloads = 0;

function ytDlpEnvironment() {
	return Object.fromEntries(
		Object.entries(process.env).filter(([key]) => !key.toLowerCase().endsWith("_proxy")),
	);
}

function getPublicDownloadError(error) {
	const message = error instanceof Error ? error.message : "";
	if (/ffmpeg.*(?:not found|missing|unavailable)|(?:not found|missing|unavailable).*ffmpeg/i.test(message)) {
		return "FFmpeg is missing on the download server. Install FFmpeg, add it to PATH, or set FFMPEG_LOCATION.";
	}
	if (message.includes("ENOENT")) {
		return "yt-dlp or a required media tool could not be found on the download server.";
	}

	const detail = message
		.replace(/\u001b\[[0-9;]*m/g, "")
		.replace(/https?:\/\/[^\s"'<>]+/gi, (value) => {
			try {
				const url = new URL(value);
				url.search = "";
				url.hash = "";
				return url.toString();
			} catch {
				return "[URL]";
			}
		})
		.replace(/[A-Za-z]:\\(?:[^\s:]+\\?)+/g, "[server path]")
		.replace(/(?:^|\s)ERROR:\s*/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 240);

	return detail
		? `yt-dlp couldn't download this media: ${detail}`
		: "Download failed. Check the URL and try again.";
}

export class DownloadError extends Error {
	constructor(message, status = 400) {
		super(message);
		this.status = status;
	}
}

export function runYtDlp(args, { timeout = 30_000, maxOutput = 2_000_000, onOutput } = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(/*turbopackIgnore: true*/ process.env.YT_DLP_PATH || "yt-dlp", args, {
			shell: false,
			windowsHide: true,
			env: ytDlpEnvironment(),
		});
		let stdout = "";
		let stderr = "";
		let settled = false;
		const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
		const finish = (error, value) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			error ? reject(error) : resolve(value);
		};

		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
			if (stdout.length > maxOutput) child.kill("SIGKILL");
			onOutput?.(chunk);
		});
		child.stderr.on("data", (chunk) => {
			stderr = (stderr + chunk).slice(-maxOutput);
			onOutput?.(chunk);
		});
		child.on("error", (error) => finish(error));
		child.on("close", (code) => {
			if (code === 0) finish(null, stdout);
			else finish(new Error(stderr.trim() || `yt-dlp exited with code ${code}.`));
		});
	});
}

function sendEvent(controller, event, data) {
	controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
}

async function removeExpiredDownloads() {
	const now = Date.now();
	for (const [token, item] of downloads) {
		if (item.expiresAt <= now) {
			downloads.delete(token);
			clearTimeout(item.timer);
			await removeDirectory(item.directory);
		}
	}
}

async function removeDirectory(directory) {
	try {
		await rm(directory, { recursive: true, force: true });
	} catch (error) {
		console.error("Clipster temporary-file cleanup failed:", error);
	}
}

export async function streamDownload({ url, type, quality, audioFormat, audioBitrate, signal }) {
	if (activeDownloads >= MAX_CONCURRENT_DOWNLOADS) {
		throw new DownloadError("The downloader is busy. Please try again shortly.", 429);
	}
	activeDownloads += 1;
	let directory;
	try {
		await removeExpiredDownloads();
		directory = await mkdtemp(path.join(tmpdir(), "clipster-"));
	} catch (error) {
		activeDownloads -= 1;
		throw error;
	}
	let child;
	let cancelled = false;
	const stream = new ReadableStream({
		start(streamController) {
			const controller = streamController;
			const send = (event, data) => {
				if (!signal.aborted && !cancelled) sendEvent(controller, event, data);
			};

			(async () => {
				try {
					const qualitySelector = quality === "best" ? "" : `[height<=${quality}]`;
					const format =
						type === "audio"
							? "bestaudio/best"
							: `bestvideo${qualitySelector}+bestaudio/best${qualitySelector}`;
					const isYouTubeMusic = new URL(url).hostname.toLowerCase() === "music.youtube.com";
					const filenameTemplate = isYouTubeMusic
						? "%(artist,creator,uploader)s - %(title)s.%(ext)s"
						: "%(title)s.%(ext)s";
					const outputTemplate = path.join(directory, filenameTemplate);
					const args = [
						"--ignore-config",
						"--no-playlist",
						"--no-warnings",
						"--windows-filenames",
						"--newline",
						"--max-filesize",
						String(MAX_FILE_BYTES),
						"--socket-timeout",
						"15",
						"--progress-template",
						"download:CLIPSTER_PROGRESS:%(progress._percent_str)s|%(progress._total_bytes_estimate)s|%(progress._downloaded_bytes)s",
						"-f",
						format,
						"-o",
						outputTemplate,
					];
					if (process.env.FFMPEG_LOCATION) {
						args.push("--ffmpeg-location", process.env.FFMPEG_LOCATION);
					}
					if (type === "audio") {
						args.push("--extract-audio", "--audio-format", audioFormat, "--embed-metadata");
						if (audioFormat === "mp3") args.push("--embed-thumbnail");
						if (audioFormat === "mp3") args.push("--audio-quality", `${audioBitrate}K`);
					}
					args.push("--", url);

					send("progress", { percent: 0, status: "Starting download" });
					if (signal.aborted || cancelled) return;
					child = spawn(/*turbopackIgnore: true*/ process.env.YT_DLP_PATH || "yt-dlp", args, {
						shell: false,
						windowsHide: true,
						env: ytDlpEnvironment(),
					});
					signal.addEventListener("abort", () => child?.kill("SIGTERM"), { once: true });
					const timeout = setTimeout(() => child?.kill("SIGKILL"), 10 * 60 * 1000);
					let output = "";
					let stderr = "";
					let fileTooLarge = false;
					const inspect = (chunk) => {
						output = (output + chunk).slice(-4000);
						for (const match of output.matchAll(/CLIPSTER_PROGRESS:\s*([\d.]+)\s*%\|([^|]*)\|([^\r\n]*)/g)) {
							const percent = Number.parseFloat(match[1]);
							if (Number.parseInt(match[3], 10) > MAX_FILE_BYTES) {
								fileTooLarge = true;
								child?.kill("SIGKILL");
							}
							if (Number.isFinite(percent)) {
								send("progress", {
									percent: Math.max(0, Math.min(99, percent)),
									status: "Downloading",
								});
							}
						}
					};
					child.stdout.setEncoding("utf8");
					child.stderr.setEncoding("utf8");
					child.stdout.on("data", inspect);
					child.stderr.on("data", (chunk) => {
						stderr = (stderr + chunk).slice(-4000);
						inspect(chunk);
					});

					const exitCode = await new Promise((resolve, reject) => {
						child.once("error", reject);
						child.once("close", resolve);
					}).finally(() => clearTimeout(timeout));
					if (signal.aborted || cancelled) return;
					if (exitCode !== 0) {
						if (fileTooLarge || stderr.includes("max-filesize")) {
							throw new DownloadError("The file exceeds the 500 MB limit.", 413);
						}
						throw new Error(stderr.trim() || "yt-dlp could not download this video.");
					}

					const files = await readdir(directory);
					const fileName = files.find((name) => !name.endsWith(".part") && !name.endsWith(".ytdl"));
					if (!fileName) throw new Error("yt-dlp did not produce a downloadable file.");
					const filePath = path.join(directory, fileName);
					const fileInfo = await stat(filePath);
					if (fileInfo.size > MAX_FILE_BYTES) throw new DownloadError("The file exceeds the 500 MB limit.", 413);

					const token = randomUUID();
					const expiresAt = Date.now() + DOWNLOAD_TTL_MS;
					const timer = setTimeout(() => {
						if (downloads.delete(token)) void removeDirectory(directory);
					}, DOWNLOAD_TTL_MS);
					timer.unref?.();
					downloads.set(token, {
						directory,
						filePath,
						fileName,
						size: fileInfo.size,
						expiresAt,
						timer,
					});
					send("complete", { token, size: fileInfo.size });
					controller.close();
				} catch (error) {
					if (!signal.aborted && !cancelled) {
						const message = getPublicDownloadError(error);
						console.error("Clipster download failed:", message);
						send("error", {
							message: error instanceof DownloadError ? error.message : message,
						});
						controller.close();
					}
				} finally {
					activeDownloads -= 1;
					if (!downloadsHasDirectory(directory)) {
						await removeDirectory(directory);
					}
				}
			})();
		},
		cancel() {
			cancelled = true;
			child?.kill("SIGTERM");
		},
	});

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
			"X-Accel-Buffering": "no",
		},
	});
}

function downloadsHasDirectory(directory) {
	return [...downloads.values()].some((item) => item.directory === directory);
}

export async function serveDownload(token) {
	await removeExpiredDownloads();
	const item = downloads.get(token);
	if (!item) return new Response("This download is no longer available.", { status: 404 });
	downloads.delete(token);
	clearTimeout(item.timer);

	const safeName = item.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/[\r\n"\\]/g, "_");
	const encodedName = encodeURIComponent(item.fileName).replace(/['()*]/g, (char) =>
		`%${char.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	const fileStream = Readable.toWeb(createReadStream(item.filePath));
	let reader;
	const body = new ReadableStream({
		start(controller) {
			reader = fileStream.getReader();
			const pump = () =>
				reader.read().then(({ done, value }) => {
					if (done) controller.close();
					else {
						controller.enqueue(value);
						return pump();
					}
				});
			pump()
				.catch((error) => controller.error(error))
				.finally(() => removeDirectory(item.directory));
		},
		cancel() {
			reader?.cancel();
			return removeDirectory(item.directory);
		},
	});

	return new Response(body, {
		headers: {
			"Content-Type": "application/octet-stream",
			"Content-Length": String(item.size),
			"Content-Disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodedName}`,
			"Cache-Control": "no-store",
		},
	});
}
