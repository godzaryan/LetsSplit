type Widget = {
  render: (node: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

let loading: Promise<Widget> | undefined;

function loadWidget(): Promise<Widget> {
  if (loading) return loading;
  loading = new Promise<Widget>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const failed = () => {
      clearTimeout(timer);
      loading = undefined;
      script.remove();
      reject(new Error('Could not load verification. Please retry.'));
    };
    const timer = setTimeout(failed, 15000);
    script.onload = () => {
      clearTimeout(timer);
      const widget = (window as Window & { turnstile?: Widget }).turnstile;
      if (widget) resolve(widget);
      else failed();
    };
    script.onerror = failed;
    document.head.appendChild(script);
  });
  return loading;
}

export async function captchaToken(container: HTMLElement | null): Promise<string | undefined> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  if (!container) throw new Error('Verification is unavailable.');
  const widget = await loadWidget();
  let id: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const failed = () => reject(new Error('Verification expired or failed. Please retry.'));
      timer = setTimeout(failed, 120000);
      id = widget.render(container, {
        sitekey, action: 'email_login', size: (container.parentElement?.clientWidth ?? 0) < 300 ? 'compact' : 'flexible',
        callback: resolve, 'error-callback': failed, 'expired-callback': failed, 'timeout-callback': failed,
      });
    });
  } finally {
    clearTimeout(timer);
    if (id !== undefined) widget.remove(id);
  }
}
