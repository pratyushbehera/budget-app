import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useUpdateProfile, useSwitchWeeklyEmail, useDeveloperKeys, useGenerateDeveloperKey, useRevokeDeveloperKey } from "../services/authApi";
import { useToast } from "../contexts/ToastContext";
import { Pencil, Terminal, Copy, Mail, Share2, Moon, Sun, BadgeCheck } from "lucide-react";
import { useGravatar } from "../shared/hooks/useGravatar";
import { useSelector } from "react-redux";
import { useOutletContext } from "react-router-dom";
import { AccountCards } from "../features/accounts/components/AccountCards";
import { formatCurrency } from "../shared/utils/formatCurrency";
import { LoadingPage } from "../shared/components/LoadingPage";
import { useTheme } from "../contexts/ThemeContext";
import { Sheet } from "../shared/components/Sheet";
import { ConfirmSheet } from "../shared/components/ConfirmSheet";
import { Landscape } from "../shared/components/Landscape";

const profileSchema = yup.object().shape({
  firstName: yup.string().required("First Name is required"),
  lastName: yup.string(),
  email: yup.string().email("Invalid email").required("Email is required"),
  password: yup
    .string()
    .test(
      "len",
      "Password must be at least 6 characters",
      (val) => !val || val.length >= 6,
    ),
});

const MCP_URL = `${import.meta.env.VITE_BACKEND_URL || window.location.origin}/api/mcp`;

const day = date => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function DeveloperSettings() {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [copied, setCopied] = useState(false);
  const { addToast } = useToast();
  const generateKeyMutation = useGenerateDeveloperKey();
  const revokeKeyMutation = useRevokeDeveloperKey();
  const keys = useDeveloperKeys(open);
  // Hide the new key once it is gone from the list, for example after a password change.
  const devKey = created && (!keys.data || keys.isFetching || keys.data.some(key => key._id === created.key._id)) ? created.token : "";

  const handleGenerateKey = async () => {
    try {
      const response = await generateKeyMutation.mutateAsync();
      setCreated(response);
      addToast({
        type: "success",
        title: "Key Generated",
        message: "Copy it now. It will not be shown again.",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Generation Failed",
        message: err.message || "Could not generate key.",
      });
    }
  };

  // Keep the space in the env value. Claude Desktop on Windows breaks arguments that contain spaces.
  const handleRevoke = async () => {
    try {
      await revokeKeyMutation.mutateAsync(revoking._id);
      if (created?.key._id === revoking._id) setCreated(null);
      setRevoking(null);
      addToast({ type: "success", title: "Key revoked" });
    } catch {
      // The confirmation sheet shows the error.
    }
  };

  const config = JSON.stringify({ mcpServers: { finpal: {
    command: "npx", args: ["-y", "mcp-remote", MCP_URL, "--header", "Authorization:${AUTH_HEADER}", "--no-oauth"],
    env: { AUTH_HEADER: `Bearer ${devKey}` },
  } } }, null, 2);
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast({ type: "error", title: "Clipboard unavailable", message: "Select the text to copy it manually." });
    }
  }
  return <><details className="panel fp-developer" onToggle={event => event.target === event.currentTarget && setOpen(event.currentTarget.open)}>
    <summary><Terminal /> Developer access</summary>
    <p>Connect Claude Desktop via MCP. A developer key grants full account access for one year, or until you revoke it. Changing your password revokes every key.</p>
    {keys.isError && <p role="alert">Could not load your keys. {keys.error.message}</p>}
    {keys.data?.length > 0 && <ul className="fp-stack">
      {keys.data.map(key => <li key={key._id} className="fp-key">
        <div>Key ending {key.ending}
          <small>Created {day(key.createdAt)} · {key.lastUsedAt ? `Last used ${day(key.lastUsedAt)}` : "Never used"} · Expires {day(key.expiresAt)}</small>
        </div>
        <button className="danger" aria-label={`Revoke key ending ${key.ending}`} onClick={() => { revokeKeyMutation.reset(); setRevoking(key); }}>Revoke</button>
      </li>)}
    </ul>}
    {devKey && <div className="fp-stack">
      <label className="fp-field">New developer key<input readOnly type="password" value={devKey} /></label>
      <button className="secondary" onClick={() => copy(devKey)}>Copy key</button>
      <small>Copy the key or configuration now. FinPal cannot show it again.</small>
      <small>Install Node.js, copy the configuration into claude_desktop_config.json and restart Claude Desktop. If the file already lists other servers, add only the finpal entry.</small>
      <details><summary>View configuration</summary><pre>{config}</pre></details>
      <button className="secondary" onClick={() => copy(config)}>Copy configuration</button>
      {copied && <small role="status">Copied</small>}
    </div>}
    <button className="primary" disabled={generateKeyMutation.isPending} onClick={handleGenerateKey}>
      Generate developer key
    </button>
  </details>
  {revoking && <ConfirmSheet title="Revoke key" action="Revoke" request={revokeKeyMutation} onConfirm={handleRevoke} onClose={() => setRevoking(null)}>
    Anything using the key ending {revoking.ending} loses access immediately. This cannot be undone.
  </ConfirmSheet>}</>;
}

function WeeklyEmailSwitch({ user }) {
  const change = useSwitchWeeklyEmail();
  const on = change.isPending ? change.variables : user.weeklyEmail !== false;
  return <>
    <button className="panel row" onClick={() => change.mutate(!on)} role="switch" aria-checked={on} disabled={change.isPending}>
      <Mail /> Weekly spending email <span className="fp-toggle" />
    </button>
    {change.error && <p role="alert">Couldn’t change the weekly email. {change.error.message}</p>}
  </>;
}

export default function ProfilePage() {
  const { user, loading: isLoading } = useSelector((state) => state.auth);
  const updateProfileMutation = useUpdateProfile();
  const { addToast } = useToast();

  const { hidden } = useOutletContext();
  const { theme, toggleTheme } = useTheme();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    },
  });

  const [failedAvatar, setFailedAvatar] = useState("");
  const { avatarUrl, loading: avatarLoading } = useGravatar(user?.email, {
    size: 200,
    defaultType: "retro",
  });

  useEffect(() => {
    if (user && !isModalOpen) {
      reset({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        email: user.email || "",
        password: "",
      });
    }
  }, [user, reset, isModalOpen]);

  const onSubmit = async (data) => {
    try {
      const updateData = { ...data };
      if (!updateData.password) delete updateData.password;

      await updateProfileMutation.mutateAsync(updateData);

      addToast({
        type: "success",
        title: "Profile Updated",
        message: "Your profile has been updated successfully.",
      });

      reset((prev) => ({ ...prev, password: "" }));
      setIsModalOpen(false);
    } catch (err) {
      addToast({
        type: "error",
        title: "Update Failed",
        message: err.message || "Failed to update profile.",
      });
    }
  };

  const link = window.location.origin;
  const shareText = `Plan your budget and split expenses with me on FinPal. ${link}`;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareText);
      addToast({ type: "success", title: "Invite link copied" });
    } catch {
      addToast({ type: "error", title: "Couldn’t copy the link", message: link });
    }
  }
  async function share() {
    try {
      await navigator.share({ title: "FinPal", url: link });
    } catch (err) {
      if (err.name !== "AbortError") await copyLink();
    }
  }

  if (isLoading) return <LoadingPage page="profile" />;
  return <div className="fp-ui fp-profile">
    <h1>Settings</h1>
    <div className="fp-profile-grid">
      <div className="hero fp-identity">
        <Landscape />
        {!avatarLoading && avatarUrl && failedAvatar !== avatarUrl ?
          <img src={avatarUrl} alt="" onError={() => setFailedAvatar(avatarUrl)} /> :
          <span>{user.firstName?.[0]}{user.lastName?.[0]}</span>}
        <h2>{user.firstName} {user.lastName}{user.isVerified && <BadgeCheck aria-label="Verified" />}</h2>
        <div>{user.email}</div>
        <button className="secondary" onClick={() => setIsModalOpen(true)}><Pencil />Edit profile</button>
      </div>
      <div className="fp-stack min-w-0">
        <div className="fp-manage"><AccountCards hidden={hidden} format={n => hidden ? "••••" : formatCurrency(n)} /></div>
        <button className="panel row" onClick={toggleTheme} role="switch" aria-checked={theme === "dark"}>
          {theme === "dark" ? <Moon /> : <Sun />} Dark mode <span className="fp-toggle" />
        </button>
        <WeeklyEmailSwitch user={user} />
        <div className="panel fp-invite">
          <b>Invite friends</b>
          <p>Share FinPal to start splitting expenses together.</p>
          <div className="fp-actions">
            <button className="secondary" onClick={copyLink}><Copy />Copy link</button>
            {navigator.share && <button className="secondary" onClick={share}><Share2 />Share</button>}
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
        <DeveloperSettings />
      </div>
    </div>
    {isModalOpen && <Sheet title="Edit profile" onClose={() => setIsModalOpen(false)}>
      <form className="fp-stack" onSubmit={handleSubmit(onSubmit)}>
        {[["firstName", "First name"], ["lastName", "Last name"], ["email", "Email"], ["password", "New password"]].map(([key, label]) =>
          <label key={key} className="fp-field">{label}
            <input {...register(key)} type={key === "password" ? "password" : "text"} readOnly={key === "email"}
              autoComplete={key === "password" ? "new-password" : undefined}
              placeholder={key === "password" ? "Leave blank to keep your password" : undefined} />
            {errors[key] && <small role="alert">{errors[key].message}</small>}
          </label>,
        )}
        {updateProfileMutation.error && <p role="alert">{updateProfileMutation.error.message}</p>}
        <button className="primary" disabled={updateProfileMutation.isPending}>Save changes</button>
      </form>
    </Sheet>}
  </div>;
}
