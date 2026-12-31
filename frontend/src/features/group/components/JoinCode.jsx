import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Share2 } from "lucide-react";
import { useChangeJoinLink, useJoinLink } from "../../../services/groupApi";
import { useToast } from "../../../contexts/ToastContext";
import { Sheet } from "../../../shared/components/Sheet";

const day = date => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "long" });

export function JoinCode({ group, isAdmin, onClose }) {
  const { data, isLoading, error, refetch } = useJoinLink(group._id);
  const change = useChangeJoinLink(group._id);
  const { addToast } = useToast();
  const [confirming, confirm] = useState(false);
  const link = data?.link;
  const url = link && `${window.location.origin}/join/${link.token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      addToast({ type: "success", title: "Link copied" });
    } catch {
      addToast({ type: "error", title: "Couldn’t copy the link", message: url });
    }
  }
  async function share() {
    try {
      await navigator.share({ title: `Join ${group.name} on FinPal`, url });
    } catch (err) {
      if (err.name !== "AbortError") await copy();
    }
  }
  const set = on => change.mutate(on, { onSuccess: () => confirm(false) });

  return <Sheet title="Join with a QR code" onClose={onClose}>
    <div className="fp-stack">
      {isLoading ? <p>Loading…</p> : error ? <>
        <p role="alert">{error.message}</p>
        <button className="secondary" onClick={() => refetch()}>Try again</button>
      </> : link ? <>
        <div className="fp-qr">
          <QRCodeSVG value={url} title={`QR code to join ${group.name}`} level="M" marginSize={3} />
        </div>
        <p>Scan with a phone camera to join {group.name}. Anyone with this code or link can join without approval until {day(link.expiresAt)}.</p>
        <div className="fp-actions">
          <button className="secondary" onClick={copy}><Copy />Copy link</button>
          {navigator.share && <button className="secondary" onClick={share}><Share2 />Share</button>}
        </div>
        {isAdmin && (confirming ? <>
          <p>The current code and link stop working right away. Members stay in the group.</p>
          <div className="fp-actions">
            <button className="secondary" disabled={change.isPending} onClick={() => set(true)}>Make a new code</button>
            <button className="danger" disabled={change.isPending} onClick={() => set(false)}>Turn off</button>
          </div>
        </> : <button className="secondary" onClick={() => confirm(true)}>Replace or turn off</button>)}
      </> : isAdmin ? <>
        <p>Create a code that people can scan to join {group.name}. Anyone with it can join without approval. It works for 7 days, and you can turn it off at any time.</p>
        <button className="primary" disabled={change.isPending} onClick={() => set(true)}>Create QR code</button>
      </> : <p>There’s no active code. Ask the group admin to create one.</p>}
      {change.error && <p role="alert">{change.error.message}</p>}
    </div>
  </Sheet>;
}
