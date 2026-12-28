import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useUpdateProfile, useGenerateDeveloperKey } from "../services/authApi";
import { useToast } from "../contexts/ToastContext";
import { Pencil, Terminal, Copy, Share2, Moon, Sun, BadgeCheck } from "lucide-react";
import { useGravatar } from "../shared/hooks/useGravatar";
import { useSelector } from "react-redux";
import { LoadingPage } from "../shared/components/LoadingPage";
import { useTheme } from "../contexts/ThemeContext";
import { Sheet } from "../shared/components/Sheet";
import { Landscape } from "../shared/components/Landscape";

const profileSchema = yup.object().shape({
  firstName: yup.string().required("First Name is required"),
  lastName: yup.string().required("Last Name is required"),
  email: yup.string().email("Invalid email").required("Email is required"),
  password: yup
    .string()
    .test(
      "len",
      "Password must be at least 6 characters",
      (val) => !val || val.length >= 6,
    ),
});

const MCP_URL = import.meta.env.VITE_MCP_URL || "https://finpal-mcp-production.up.railway.app/api/mcp/sse";

function DeveloperSettings() {
  const [devKey, setDevKey] = useState("");
  const [copied, setCopied] = useState(false);
  const { addToast } = useToast();
  const generateKeyMutation = useGenerateDeveloperKey();

  const handleGenerateKey = async () => {
    try {
      const response = await generateKeyMutation.mutateAsync();
      setDevKey(response.token);
      addToast({
        type: "success",
        title: "Key Generated",
        message: "A new long-lived developer key has been created.",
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
  const config = JSON.stringify({ mcpServers: { finpal: {
    command: "npx", args: ["-y", "mcp-remote", MCP_URL, "--header", "Authorization:${AUTH_HEADER}"],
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
  return <details className="panel fp-developer">
    <summary><Terminal /> Developer access</summary>
    <p>Connect Claude Desktop via MCP. A developer key grants full account access for one year. Keep it private.</p>
    {devKey && <div className="fp-stack">
      <label className="fp-field">Developer key<input readOnly type="password" value={devKey} /></label>
      <button className="secondary" onClick={() => copy(devKey)}>Copy key</button>
      <small>Install Node.js, copy the configuration into claude_desktop_config.json and restart Claude Desktop. If the file already lists other servers, add only the finpal entry.</small>
      <details><summary>View configuration</summary><pre>{config}</pre></details>
      <button className="secondary" onClick={() => copy(config)}>Copy configuration</button>
      {copied && <small role="status">Copied</small>}
    </div>}
    <button className="primary" disabled={generateKeyMutation.isPending} onClick={handleGenerateKey}>
      {devKey ? "Regenerate developer key" : "Generate developer key"}
    </button>
  </details>;
}

export default function ProfilePage() {
  const { user, loading: isLoading } = useSelector((state) => state.auth);
  const updateProfileMutation = useUpdateProfile();
  const { addToast } = useToast();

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
        <button className="panel row" onClick={toggleTheme} role="switch" aria-checked={theme === "dark"}>
          {theme === "dark" ? <Moon /> : <Sun />} Dark mode <span className="fp-toggle" />
        </button>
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
