import { NextResponse } from "next/server";
import { runYtDlp } from "@/lib/downloader";
import { validateMediaUrl } from "@/lib/validators";

export async function POST(request) {
	try {
		const body = await request.json();
		const url = await validateMediaUrl(body?.url);
		const result = await runYtDlp(
			[
				"--ignore-config",
				"--no-playlist",
				"--no-warnings",
				"--socket-timeout",
				"15",
				"--dump-single-json",
				"--skip-download",
				"--",
				url,
			],
			{ timeout: 45_000, maxOutput: 5_000_000 },
		);
		const info = JSON.parse(result);

		return NextResponse.json({
			title: String(info.title || "Untitled video").slice(0, 300),
			thumbnail: typeof info.thumbnail === "string" ? info.thumbnail : null,
			duration: Number.isFinite(info.duration) ? info.duration : null,
			uploader: String(info.uploader || info.channel || "Unknown creator").slice(0, 200),
			formats: [...new Set((info.formats || []).map((format) => format.height).filter(Number.isFinite))]
				.sort((a, b) => b - a)
				.slice(0, 20),
		});
	} catch (error) {
		const message =
			error.message === "This URL does not resolve to a public IP address." ||
			error.message === "Local and private network URLs are not allowed." ||
			error.message === "Only public HTTP and HTTPS video URLs are supported." ||
			error.message === "Only YouTube and YouTube Music URLs are supported." ||
			error.message === "Enter a valid video URL."
				? error.message
				: error.message?.includes("ENOENT")
					? "yt-dlp is not installed or could not be found."
					: "Could not read this video. Check the URL and try again.";
		return NextResponse.json({ error: message }, { status: message.startsWith("Only") || message.startsWith("Local") || message.startsWith("This URL") ? 400 : 422 });
	}
}
