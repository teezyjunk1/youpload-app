const CLOUD = 'https://console.cloud.google.com';

/**
 * Link to a Google Cloud page that asks for the account first.
 *
 * A plain link opens in the browser's default Google account. With several
 * accounts signed in, the key then ends up in the wrong one, and Google answers
 * the sign-in with "Access blocked: client_user_mismatch".
 */
export function cloudPage(pathOrUrl: string): string {
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : `${CLOUD}${pathOrUrl}`;
  return `https://accounts.google.com/AccountChooser?continue=${encodeURIComponent(url)}`;
}
