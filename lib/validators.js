import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const YOUTUBE_HOSTS = new Set([
	"youtube.com",
	"www.youtube.com",
	"m.youtube.com",
	"music.youtube.com",
	"youtu.be",
	"youtube-nocookie.com",
	"www.youtube-nocookie.com",
]);

const blockedIPv4Ranges = [
	[0x00000000, 8],
	[0x0a000000, 8],
	[0x64400000, 10],
	[0x7f000000, 8],
	[0xa9fe0000, 16],
	[0xac100000, 12],
	[0xc0000000, 24],
	[0xc0000200, 24],
	[0xc0586300, 24],
	[0xc0a80000, 16],
	[0xc6120000, 15],
	[0xc6336400, 24],
	[0xcb007100, 24],
	[0xe0000000, 4],
	[0xf0000000, 4],
];

function isBlockedIPv4(address) {
	const value = address.split(".").reduce((result, part) => (result << 8) | Number(part), 0) >>> 0;
	return blockedIPv4Ranges.some(([network, prefix]) => {
		const mask = (0xffffffff << (32 - prefix)) >>> 0;
		return ((value & mask) >>> 0) === network;
	});
}

function isPublicAddress(address) {
	const version = isIP(address);
	if (version === 4) return !isBlockedIPv4(address);
	if (version !== 6) return false;

	const normalized = address.toLowerCase();
	const firstGroup = Number.parseInt(normalized.split(":")[0] || "0", 16);
	return (
		firstGroup >= 0x2000 &&
		firstGroup <= 0x3ffe &&
		!normalized.startsWith("2001:db8") &&
		!normalized.startsWith("2001:10")
	);
}

export async function validateMediaUrl(input) {
	if (typeof input !== "string" || input.length > 2048) {
		throw new Error("Enter a valid video URL.");
	}

	let url;
	try {
		url = new URL(input);
	} catch {
		throw new Error("Enter a valid video URL.");
	}

	if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
		throw new Error("Only public HTTP and HTTPS video URLs are supported.");
	}

	const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
	if (!YOUTUBE_HOSTS.has(hostname)) {
		throw new Error("Only YouTube and YouTube Music URLs are supported.");
	}
	if (
		!hostname ||
		hostname === "localhost" ||
		hostname.endsWith(".localhost") ||
		hostname.endsWith(".local") ||
		hostname.endsWith(".internal") ||
		hostname.endsWith(".home.arpa") ||
		hostname.endsWith(".test") ||
		hostname.endsWith(".invalid") ||
		hostname.endsWith(".example")
	) {
		throw new Error("Local and private network URLs are not allowed.");
	}

	const addresses = isIP(hostname)
		? [{ address: hostname }]
		: await lookup(hostname, { all: true, verbatim: true }).catch(() => []);
	if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
		throw new Error("This URL does not resolve to a public IP address.");
	}

	return url.toString();
}

export function validateDownloadOptions(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		throw new Error("Invalid download request.");
	}

	const type = body.type === "audio" ? "audio" : body.type === "video" ? "video" : null;
	const quality = ["best", "1080", "720", "480", "360"].includes(body.quality)
		? body.quality
		: null;
	const audioFormat =
		body.audioFormat === undefined ? "mp3" : ["mp3", "wav"].includes(body.audioFormat) ? body.audioFormat : null;
	const audioBitrate =
		body.audioBitrate === undefined
			? "128"
			: ["96", "128", "256", "320"].includes(body.audioBitrate)
				? body.audioBitrate
				: null;

	if (!type || !quality || !audioFormat || (type === "audio" && audioFormat === "mp3" && !audioBitrate)) {
		throw new Error("Choose a supported format and quality.");
	}
	return { type, quality, audioFormat, audioBitrate };
}
