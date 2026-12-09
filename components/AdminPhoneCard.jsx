'use client';

import { useEffect, useState } from 'react';

const TEAL = '#0097b2', GREY = '#6b7280', LINE = '#e5e7eb';

function urlBase64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function api(method, body, password) {
  const res = await fetch('/api/websites/push/subscribe', {
    method, body: JSON.stringify(body || {}),
    headers: { 'Content-Type': 'application/json', 'x-admin-password': password },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong.');
  return json;
}

// "Put Laska Admin on your phone" + "Phone notifications" on the dashboard.
export default function AdminPhoneCard({ password }) {
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(true);
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState('default');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setInstalled(standalone);
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setSupported(ok);
    if (ok) {
      setPermission(Notification.permission);
      navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => { setSubscribed(!!sub); setReady(true); })
        .catch(() => setReady(true));
    } else setReady(true);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const install = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    setInstallEvent(null);
  };

  const turnOn = async () => {
    setBusy(true); setMsg('');
    try {
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error('Notifications are not set up on the server yet.');
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone settings for this app, then try again.');
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      await api('POST', { subscription: sub.toJSON(), label: navigator.userAgent.slice(0, 100) }, password);
      setSubscribed(true);
      setMsg('Notifications are on. Tap "Send a test" to check.');
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  const turnOff = async () => {
    setBusy(true); setMsg('');
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await api('DELETE', { endpoint: sub.endpoint }, password).catch(() => {}); await sub.unsubscribe(); }
      setSubscribed(false);
      setMsg('Notifications are off on this device.');
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  const test = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await api('PATCH', {}, password);
      setMsg(r.sent ? 'Test sent. It should pop up now.' : 'Nothing was sent. Turn notifications off and on again.');
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  if (!ready) return null;

  const btn = (primary) => ({ padding: '11px 18px', borderRadius: 12, border: primary ? 'none' : `1px solid ${LINE}`, background: primary ? TEAL : '#fff', color: primary ? '#fff' : '#000', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 });
  const card = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 16, padding: 20, marginBottom: 28 };
  const iosNeedsInstall = isIos && !installed;

  return (
    <div style={card}>
      <h2 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 16, fontWeight: 800, margin: '0 0 6px' }}>Admin on your phone</h2>
      <p style={{ fontSize: 13.5, color: GREY, margin: '0 0 14px', lineHeight: 1.5 }}>
        Install this admin as an app and get a pop-up on your phone for new orders, messages, website briefs, reviews and contracts.
      </p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {installed ? (
          <span style={{ fontSize: 13.5, fontWeight: 700, color: '#166534' }}>✓ Installed on this device</span>
        ) : installEvent ? (
          <button onClick={install} style={btn(true)}>Install app</button>
        ) : null}

        {supported && !iosNeedsInstall && (subscribed
          ? <>
              <button onClick={test} disabled={busy} style={btn(false)}>Send a test</button>
              <button onClick={turnOff} disabled={busy} style={btn(false)}>Turn off notifications</button>
            </>
          : <button onClick={turnOn} disabled={busy || permission === 'denied'} style={btn(!installEvent)}>Turn on notifications</button>)}
      </div>

      {!installed && !installEvent && !isIos && (
        <p style={{ fontSize: 13, color: GREY, margin: '12px 0 0', lineHeight: 1.5 }}>
          To install: open this page in Chrome on your phone, tap the ⋮ menu, then <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
        </p>
      )}
      {iosNeedsInstall && (
        <p style={{ fontSize: 13, color: GREY, margin: '12px 0 0', lineHeight: 1.5 }}>
          On iPhone: open this page in <strong>Safari</strong>, tap the Share button, choose <strong>Add to Home Screen</strong>, then open Laska Admin from your home screen and come back here to turn on notifications.
        </p>
      )}
      {!supported && !iosNeedsInstall && <p style={{ fontSize: 13, color: GREY, margin: '12px 0 0' }}>This browser does not support notifications. Try Chrome on Android or the installed app on iPhone.</p>}
      {permission === 'denied' && <p style={{ fontSize: 13, color: '#dc2626', margin: '12px 0 0' }}>Notifications are blocked for this site. Allow them in your phone or browser settings, then reload.</p>}
      {msg && <p style={{ fontSize: 13.5, fontWeight: 600, margin: '12px 0 0' }}>{msg}</p>}
    </div>
  );
}
