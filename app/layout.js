import { DM_Sans } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
	variable: "--font-dm-sans",
	subsets: ["latin"],
});

export const metadata = {
	title: "Clipster — YouTube Downloader",
	description: "Download YouTube videos and audio with Clipster.",
};

export default function RootLayout({ children }) {
	return (
		<html lang="en" className={`${dmSans.variable} h-full antialiased`}>
			<body className="min-h-full flex flex-col">{children}</body>
		</html>
	);
}
