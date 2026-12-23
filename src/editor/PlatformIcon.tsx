import { faFacebook } from '@fortawesome/free-brands-svg-icons/faFacebook';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faLinkedin } from '@fortawesome/free-brands-svg-icons/faLinkedin';
import { faThreads } from '@fortawesome/free-brands-svg-icons/faThreads';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faXTwitter } from '@fortawesome/free-brands-svg-icons/faXTwitter';
import { faYoutube } from '@fortawesome/free-brands-svg-icons/faYoutube';
import FaIcon from '../FaIcon';

const logos = new Map([
  ['Instagram', faInstagram], ['TikTok', faTiktok], ['YouTube', faYoutube],
  ['LinkedIn', faLinkedin], ['Facebook', faFacebook], ['Threads', faThreads],
  ['X', faXTwitter], ['Twitter', faXTwitter], ['X / Twitter', faXTwitter],
]);

export default function PlatformIcon({ platform }: { platform: string }) {
  const icon = logos.get(platform);
  if (!icon) return <>{platform}</>;
  return <FaIcon icon={icon} label={platform} />;
}
