import { IconClock, IconUser } from "@tabler/icons-react";

function formatDuration(seconds) {
	if (!Number.isFinite(seconds)) return "Duration unavailable";
	const minutes = Math.floor(seconds / 60);
	const remainingSeconds = Math.floor(seconds % 60);
	return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export default function VideoPreview({ video, mediaType }) {
	return (
		<section className="video-preview" aria-label="Video details">
			<div
				className={mediaType === "audio" ? "video-thumbnail audio-thumbnail" : "video-thumbnail"}
				style={video.thumbnail ? { backgroundImage: `url("${video.thumbnail.replaceAll('"', "%22")}")` } : undefined}
				aria-hidden="true"
			>
				{video.duration != null && <span className="duration-badge">{formatDuration(video.duration)}</span>}
			</div>
			<div className="video-details">
				<p className="eyebrow">READY TO DOWNLOAD</p>
				<h2>{video.title}</h2>
				<div className="video-meta">
					<span><IconUser size={15} />{video.uploader}</span>
					{video.duration != null && <span><IconClock size={15} />{formatDuration(video.duration)}</span>}
				</div>
			</div>
		</section>
	);
}
