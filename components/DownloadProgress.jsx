export default function DownloadProgress({ progress, status }) {
	return (
		<div className="progress-card" role="status" aria-live="polite">
			<div className="progress-copy">
				<span>{status || "Preparing your download"}</span>
				<span>{Math.round(progress)}%</span>
			</div>
			<div className="progress-track">
				<div className="progress-value" style={{ width: `${Math.max(4, progress)}%` }} />
			</div>
			<p>Your file is prepared privately and streamed straight to your device.</p>
		</div>
	);
}
