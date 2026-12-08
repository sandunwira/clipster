# Clipster

A minimal web interface for downloading video or audio with [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## Requirements

- Node.js 20.9 or later
- `yt-dlp` installed and available on `PATH`
- FFmpeg available on `PATH` for audio extraction and merging formats

Set `YT_DLP_PATH` if the yt-dlp executable is not on `PATH`. If FFmpeg is installed outside `PATH`, set `FFMPEG_LOCATION` to its executable or directory.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## API

- `POST /api/info` with `{"url":"https://..."}` returns basic video details.
- `POST /api/download` with `{"url":"https://...","type":"video|audio","quality":"best|1080|720|480|360","audioFormat":"mp3|wav","audioBitrate":"96|128|256|320"}` returns server-sent progress events. Audio settings default to MP3 at 128 kbps; bitrate applies to MP3. The final `complete` event contains a short-lived download token.
- `GET /api/download?token=...` streams the prepared file to the browser and removes its temporary directory after the transfer.

Download format and quality choices are saved in browser local storage and restored next time. Downloads are named from the video title; YouTube Music links use the artist and title. Audio files include yt-dlp metadata tags when available. MP3 files also include embedded album art; WAV files include metadata tags but not embedded artwork. The server allows two concurrent yt-dlp jobs, limits files to 500 MB, applies a 10-minute download timeout (and 45 seconds for metadata lookup), and expires unused download files after 15 minutes. Media files are stored temporarily in the operating system temp directory and are not retained permanently.

## Network and usage notes

Only YouTube and YouTube Music hostnames are accepted. URLs must use HTTP or HTTPS and resolve exclusively to public IP addresses. This DNS check helps prevent local/private-network URL access, but deployments exposed to untrusted users should also enforce outbound network restrictions at the host/container firewall (including protection against DNS rebinding and redirects performed by remote media services). Do not expose this service publicly without appropriate rate limiting and infrastructure-level egress controls.

Only download content you have permission to use and follow the relevant websites' terms.

## License

MIT. See [LICENSE](LICENSE).
