import { useDeviceNotifications, useSwitchDeviceNotifications } from "../../../services/pushApi";
import { usePWAInstall } from "../../../shared/hooks/usePWAInstall";

export function DeviceSwitch() {
  const { data } = useDeviceNotifications();
  const change = useSwitchDeviceNotifications();
  const { isIOS, isInstalled } = usePWAInstall();
  if (!data || data.state === "unavailable") return null;
  if (data.state === "unsupported") return isIOS && !isInstalled ?
    <p>To get these on your iPhone or iPad, tap Share, then Add to Home Screen, and open FinPal from there.</p> : null;
  if (data.state === "blocked")
    return <p>Device notifications are blocked. Allow them for FinPal in your browser or phone settings.</p>;
  return <>
    <button className="row" role="switch" aria-checked={data.state === "on"} disabled={change.isPending}
      onClick={() => change.mutate(data)}>Notify me on this device<span className="fp-toggle" /></button>
    {change.error && <p role="alert">Couldn’t change device notifications. {change.error.message}</p>}
  </>;
}
