import { IconHeadphones, IconVideo } from "@tabler/icons-react";

const qualities = [
	{ value: "best", label: "Best" },
	{ value: "1080", label: "1080p" },
	{ value: "720", label: "720p" },
	{ value: "480", label: "480p" },
	{ value: "360", label: "360p" },
];

const audioFormats = [
	{ value: "wav", label: "WAV" },
	{ value: "mp3", label: "MP3" },
];
const audioBitrates = ["96", "128", "256", "320"];

export default function FormatSelector({
	type,
	quality,
	audioFormat,
	audioBitrate,
	audioOnly = false,
	onTypeChange,
	onQualityChange,
	onAudioFormatChange,
	onAudioBitrateChange,
}) {
	return (
		<div className="format-options">
			{!audioOnly && (
				<div className="option-group">
					<span className="field-label">FORMAT</span>
					<div className="segmented-control" role="group" aria-label="Download format">
						<button className={type === "video" ? "segment active" : "segment"} onClick={() => onTypeChange("video")} type="button">
							<IconVideo size={17} /> Video
						</button>
						<button className={type === "audio" ? "segment active" : "segment"} onClick={() => onTypeChange("audio")} type="button">
							<IconHeadphones size={17} /> Audio
						</button>
					</div>
				</div>
			)}
			{type === "video" && (
				<div className="option-group">
					<span className="field-label">QUALITY</span>
					<div className="quality-options" role="group" aria-label="Video quality">
						{qualities.map((item) => (
							<button
								className={quality === item.value ? "quality-option active" : "quality-option"}
								key={item.value}
								onClick={() => onQualityChange(item.value)}
								type="button"
							>
								{item.label}
							</button>
						))}
					</div>
				</div>
			)}
			{type === "audio" && (
				<>
					<div className="option-group">
						<span className="field-label">AUDIO FORMAT</span>
						<div className="quality-options" role="group" aria-label="Audio format">
							{audioFormats.map((item) => (
								<button
									className={audioFormat === item.value ? "quality-option active" : "quality-option"}
									key={item.value}
									onClick={() => onAudioFormatChange(item.value)}
									type="button"
								>
									{item.label}
								</button>
							))}
						</div>
					</div>
					{audioFormat === "mp3" && (
						<div className="option-group">
							<span className="field-label">BITRATE</span>
							<div className="quality-options" role="group" aria-label="MP3 bitrate">
								{audioBitrates.map((bitrate) => (
									<button
										className={audioBitrate === bitrate ? "quality-option active" : "quality-option"}
										key={bitrate}
										onClick={() => onAudioBitrateChange(bitrate)}
										type="button"
									>
										{bitrate} kbps
									</button>
								))}
							</div>
						</div>
					)}
					<p className="audio-artwork-note">
						Album art is embedded for MP3. WAV includes metadata tags only.
					</p>
				</>
			)}
		</div>
	);
}
