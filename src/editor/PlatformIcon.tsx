import { faFacebook } from '@fortawesome/free-brands-svg-icons/faFacebook';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faLinkedin } from '@fortawesome/free-brands-svg-icons/faLinkedin';
import { faThreads } from '@fortawesome/free-brands-svg-icons/faThreads';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faXTwitter } from '@fortawesome/free-brands-svg-icons/faXTwitter';
import { faYoutube } from '@fortawesome/free-brands-svg-icons/faYoutube';

const logos = new Map([
  ['Instagram', faInstagram], ['TikTok', faTiktok], ['YouTube', faYoutube],
  ['LinkedIn', faLinkedin], ['Facebook', faFacebook], ['Threads', faThreads],
  ['X', faXTwitter], ['Twitter', faXTwitter], ['X / Twitter', faXTwitter],
]);

export default function PlatformIcon({ platform }: { platform: string }) {
  const icon = logos.get(platform)?.icon;
  if (!icon) return <>{platform}</>;
  return (
    <svg role="img" aria-label={platform} viewBox={[0, 0, icon[0], icon[1]].join(' ')}>
      <path d={typeof icon[4] === 'string' ? icon[4] : icon[4].join(' ')} />
    </svg>
  );
}
