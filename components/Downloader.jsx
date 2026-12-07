"use client";

import { useState, useSyncExternalStore } from "react";
import { IconArrowDown, IconArrowRight, IconLink, IconLoader2, IconShieldCheck } from "@tabler/icons-react";
import DownloadProgress from "./DownloadProgress";
import FormatSelector from "./FormatSelector";
import VideoPreview from "./VideoPreview";

const YOUTUBE_HOSTS = new Set([
	"youtube.com",
	"www.youtube.com",
	"m.youtube.com",
	"music.youtube.com",
	"youtu.be",
	"youtube-nocookie.com",
	"www.youtube-nocookie.com",
]);

function getHostname(value) {
	try {
		return new URL(value).hostname.toLowerCase().replace(/\.$/, "");
	} catch {
		return "";
	}
}

function isYouTubeMusicUrl(value) {
	return getHostname(value) === "music.youtube.com";
}

function isYouTubeUrl(value) {
	return YOUTUBE_HOSTS.has(getHostname(value));
}

const PREFERENCES_KEY = "clipster-download-preferences-v1";
const PREFERENCES_EVENT = "clipster-preferences-change";
const DEFAULT_PREFERENCES = JSON.stringify({
	type: "video",
	quality: "best",
	audioFormat: "mp3",
	audioBitrate: "128",
});
let memoryPreferences = DEFAULT_PREFERENCES;

function getPreferencesSnapshot() {
	try {
		return window.localStorage.getItem(PREFERENCES_KEY) || memoryPreferences;
	} catch (storageError) {
		console.error("Could not read Clipster download preferences:", storageError);
		return memoryPreferences;
	}
}

function subscribeToPreferences(callback) {
	window.addEventListener("storage", callback);
	window.addEventListener(PREFERENCES_EVENT, callback);
	return () => {
		window.removeEventListener("storage", callback);
		window.removeEventListener(PREFERENCES_EVENT, callback);
	};
}

function parsePreferences(snapshot) {
	try {
		const saved = JSON.parse(snapshot);
		return {
			type: saved.type === "audio" ? "audio" : "video",
			quality: ["best", "1080", "720", "480", "360"].includes(saved.quality) ? saved.quality : "best",
			audioFormat: ["mp3", "wav"].includes(saved.audioFormat) ? saved.audioFormat : "mp3",
			audioBitrate: ["96", "128", "256", "320"].includes(saved.audioBitrate)
				? saved.audioBitrate
				: "128",
		};
	} catch (storageError) {
		console.error("Could not parse Clipster download preferences:", storageError);
		return JSON.parse(DEFAULT_PREFERENCES);
	}
}

export default function Downloader() {
	const [url, setUrl] = useState("");
	const [video, setVideo] = useState(null);
	const [loading, setLoading] = useState(false);
	const [downloading, setDownloading] = useState(false);
	const [progress, setProgress] = useState(0);
	const [progressStatus, setProgressStatus] = useState("");
	const [error, setError] = useState("");
	const audioOnly = isYouTubeMusicUrl(url);
	const preferencesSnapshot = useSyncExternalStore(
		subscribeToPreferences,
		getPreferencesSnapshot,
		() => DEFAULT_PREFERENCES,
	);
	const preferences = parsePreferences(preferencesSnapshot);
	const type = audioOnly ? "audio" : preferences.type;
	const { quality, audioFormat, audioBitrate } = preferences;

	function updatePreferences(updates) {
		memoryPreferences = JSON.stringify({ ...preferences, ...updates });
		try {
			window.localStorage.setItem(PREFERENCES_KEY, memoryPreferences);
		} catch (storageError) {
			console.error("Could not save Clipster download preferences:", storageError);
		}
		window.dispatchEvent(new Event(PREFERENCES_EVENT));
	}

	function handleUrlChange(value) {
		setUrl(value);
		setError("");
		setVideo(null);
		if (isYouTubeMusicUrl(value)) updatePreferences({ type: "audio" });
	}

	async function fetchInfo(event) {
		event.preventDefault();
		setError("");
		setVideo(null);
		if (!isYouTubeUrl(url)) {
			setError("Enter a YouTube or YouTube Music link.");
			return;
		}
		if (audioOnly) updatePreferences({ type: "audio" });
		setLoading(true);
		try {
			const response = await fetch("/api/info", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ url }),
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "Could not read this video.");
			setVideo(result);
		} catch (requestError) {
			setError(requestError.message || "Could not read this video.");
		} finally {
			setLoading(false);
		}
	}

	async function startDownload() {
		setError("");
		setDownloading(true);
		setProgress(0);
		setProgressStatus("Starting download");
		try {
			const response = await fetch("/api/download", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ url, type, quality, audioFormat, audioBitrate }),
			});
			if (!response.ok) {
				const result = await response.json();
				throw new Error(result.error || "Could not start the download.");
			}

			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = "";
			let token;
			while (true) {
				const { done, value } = await reader.read();
				buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
				const events = buffer.split(/\r?\n\r?\n/);
				buffer = events.pop() || "";
				for (const eventText of events) {
					const eventName = eventText.match(/^event:\s*(.+)$/m)?.[1];
					const dataLine = eventText.match(/^data:\s*(.+)$/m)?.[1];
					if (!eventName || !dataLine) continue;
					const data = JSON.parse(dataLine);
					if (eventName === "progress") {
						setProgress(data.percent);
						setProgressStatus(data.status);
					} else if (eventName === "error") {
						throw new Error(data.message);
					} else if (eventName === "complete") {
						token = data.token;
					}
				}
				if (done) break;
			}
			if (!token) throw new Error("The download could not be prepared.");
			setProgress(100);
			setProgressStatus("Download ready");
			const link = document.createElement("a");
			link.href = `/api/download?token=${encodeURIComponent(token)}`;
			link.click();
			setProgressStatus("Your download has started");
		} catch (requestError) {
			setError(requestError.message || "Download failed. Please try again.");
			setDownloading(false);
			return;
		}
		setTimeout(() => setDownloading(false), 3500);
	}

	return (
		<main className="main-content">
			<section className="hero">
				<h1>YouTube <span>Downloader</span></h1>
				<p>Download YouTube videos and audio.</p>
			</section>

			<section className="downloader-card" aria-label="Video downloader">
				<form className="url-form" onSubmit={fetchInfo}>
					<label className="field-label" htmlFor="video-url">VIDEO URL</label>
					<div className="url-row">
						<div className="url-input-wrap sm:min-w-100">
							<IconLink size={19} />
							<input
								autoComplete="url"
								id="video-url"
								onChange={(event) => handleUrlChange(event.target.value)}
								placeholder="Paste your link here"
								required
								type="url"
								value={url}
							/>
						</div>
						<button className="fetch-button" disabled={loading || !url.trim()} type="submit">
							{loading ? <IconLoader2 className="spin" size={18} /> : <>Fetch <IconArrowRight size={17} /></>}
						</button>
					</div>
				</form>

				{error && <div className="error-message" role="alert">{error}</div>}
				{loading && <div className="fetch-loading"><IconLoader2 className="spin" size={17} /> Fetching</div>}

				{video && (
					<div className="result-panel">
						<VideoPreview video={video} mediaType={type} />
						<div className="panel-divider" />
						<FormatSelector
							type={type}
							quality={quality}
							audioFormat={audioFormat}
							audioBitrate={audioBitrate}
							audioOnly={audioOnly}
							onTypeChange={(value) => updatePreferences({ type: value })}
							onQualityChange={(value) => updatePreferences({ quality: value })}
							onAudioFormatChange={(value) => updatePreferences({ audioFormat: value })}
							onAudioBitrateChange={(value) => updatePreferences({ audioBitrate: value })}
						/>
						{downloading ? (
							<DownloadProgress progress={progress} status={progressStatus} />
						) : (
							<button className="download-button" disabled={loading} onClick={startDownload} type="button">
								<IconArrowDown size={19} /> Download {type === "audio" ? `${audioFormat.toUpperCase()} audio` : "video"}
							</button>
						)}
					</div>
				)}
			</section>

			<div className="privacy-note"><IconShieldCheck size={16} /> No accounts. No stored files. Just your download.</div>
		</main>
	);
}
