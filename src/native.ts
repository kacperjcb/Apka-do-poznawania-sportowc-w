import { App as NativeApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { appBaseUrl, db, finishOAuth } from './api';

export const isNative = Capacitor.isNativePlatform();
export const androidDownload = 'https://github.com/kacperjcb/Apka-do-poznawania-sportowc-w/releases/download/android-v1.1.0/wspolne-tempo.apk';
export const androidOAuthUrl = 'pl.wspolnetempo.app://auth/callback';

export async function beginGoogle() {
  const { data, error } = await db().auth.signInWithOAuth({
    provider: 'google',
    options: isNative
      ? { redirectTo: androidOAuthUrl, skipBrowserRedirect: true }
      : { redirectTo: appBaseUrl },
  });
  if (error) throw error;
  if (isNative) {
    if (!data.url || new URL(data.url).protocol !== 'https:') throw new Error('Missing secure OAuth authorization URL');
    await Browser.open({ url: data.url });
  }
}

export async function restoreOAuth(onResult: (error: string | null) => void) {
  if (!isNative) {
    onResult(await finishOAuth());
    return;
  }
  let handled: string | undefined;
  async function complete(raw: string) {
    const url = new URL(raw);
    if (url.protocol !== 'pl.wspolnetempo.app:' || url.host !== 'auth' || url.pathname !== '/callback'
      || (!url.search && !url.hash) || raw === handled) return;
    handled = raw;
    const failure = await finishOAuth(url);
    void Browser.close().catch(() => undefined);
    onResult(failure);
  }
  await NativeApp.addListener('appUrlOpen', ({ url }) => { void complete(url); });
  const launched = await NativeApp.getLaunchUrl();
  if (launched?.url) await complete(launched.url);
  if (!handled) onResult(null);
}
