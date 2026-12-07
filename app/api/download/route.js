import { NextResponse } from "next/server";
import { DownloadError, serveDownload, streamDownload } from "@/lib/downloader";
import { validateDownloadOptions, validateMediaUrl } from "@/lib/validators";

export async function POST(request) {
	try {
		const body = await request.json();
		const url = await validateMediaUrl(body?.url);
		const { type, quality, audioFormat, audioBitrate } = validateDownloadOptions(body);
		return await streamDownload({ url, type, quality, audioFormat, audioBitrate, signal: request.signal });
	} catch (error) {
		const status = error instanceof DownloadError ? error.status : 400;
		return NextResponse.json(
			{ error: error.message || "Invalid download request." },
			{ status },
		);
	}
}

export async function GET(request) {
	const token = new URL(request.url).searchParams.get("token");
	if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
		return NextResponse.json({ error: "Invalid or expired download." }, { status: 400 });
	}
	return serveDownload(token);
}
