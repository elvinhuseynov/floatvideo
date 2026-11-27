import { BRAND, configuredUrl } from '../../config/brand';

/** Tasteful donation link. Renders nothing until a valid donation URL is configured. */
export function SupportLink({ variant = 'link' }: { variant?: 'link' | 'card' }) {
  const url = configuredUrl(BRAND.donationUrl);
  if (!url) return null;
  if (variant === 'card') {
    return (
      <div className="fv-support-card">
        <p>{BRAND.donationMessage}</p>
        <a className="fv-btn" href={url} target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true">♥</span> Support development
        </a>
      </div>
    );
  }
  return (
    <a className="fv-support-link" href={url} target="_blank" rel="noopener noreferrer">
      <span aria-hidden="true">♥</span> Support development
    </a>
  );
}
