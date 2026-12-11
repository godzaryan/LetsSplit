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
    script.onload = () => {
      const widget = (window as Window & { turnstile?: Widget }).turnstile;
      if (widget) resolve(widget);
      else reject(new Error('Verification is unavailable. Refresh to retry.'));
    };
    script.onerror = () => { loading = undefined; reject(new Error('Could not load verification. Please retry.')); };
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
  try {
    return await new Promise<string>((resolve, reject) => {
      const failed = () => reject(new Error('Verification expired or failed. Please retry.'));
      id = widget.render(container, { sitekey, callback: resolve, 'error-callback': failed, 'expired-callback': failed, 'timeout-callback': failed });
    });
  } finally {
    if (id !== undefined) widget.remove(id);
  }
}
