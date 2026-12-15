// Remembers that the visitor arrived through a "reset password" email link, even across a page refresh.
const KEY = 'password-recovery';

export const startRecovery = () => sessionStorage.setItem(KEY, '1');
export const finishRecovery = () => sessionStorage.removeItem(KEY);
export const isRecovering = () => sessionStorage.getItem(KEY) === '1';

/** Message carried back by an expired or already used email link. Read before Supabase touches the URL. */
export const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
