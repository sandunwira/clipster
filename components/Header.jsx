import { IconBrandYoutubeFilled } from "@tabler/icons-react";
import Link from "next/link";

export default function Header() {
	return (
		<header className="site-header">
			<Link className="brand" href="/" aria-label="Clipster home">
				<span className="brand-mark"><IconBrandYoutubeFilled size={18} /></span>
				<span>clipster</span>
			</Link>
		</header>
	);
}
