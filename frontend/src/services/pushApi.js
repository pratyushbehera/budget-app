import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./apiClient";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription() {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return await registration?.pushManager.getSubscription() || null;
}

async function status() {
  const { publicKey } = await api.get("/api/v1/push");
  if (!publicKey) return { state: "unavailable" };
  if (!supported() || !await navigator.serviceWorker.getRegistration()) return { state: "unsupported" };
  if (Notification.permission === "denied") return { state: "blocked" };
  return { state: await currentSubscription() ? "on" : "off", publicKey };
}

// "unavailable" means the server has no push keys. The other states describe this browser.
export const useDeviceNotifications = () => useQuery({ queryKey: ["device-notifications"], queryFn: status });

const keyBytes = key => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

async function turnOn(publicKey) {
  // Ask first. Browsers only show the prompt right after a tap.
  if (await Notification.requestPermission() !== "granted") return;
  const { pushManager } = await navigator.serviceWorker.ready;
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  try {
    await api.post("/api/v1/push", subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

// The push service tells the server that this device is gone the next time it sends something.
export async function forgetDevice() {
  await (await currentSubscription())?.unsubscribe();
}

export const useSwitchDeviceNotifications = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ state, publicKey }) => state === "on" ? forgetDevice() : turnOn(publicKey),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["device-notifications"] }),
  });
};

// Hand a browser that already receives notifications to whoever is signed in now.
export async function claimDevice() {
  const subscription = await currentSubscription();
  if (subscription) await api.post("/api/v1/push", subscription);
}
