"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { QrCode } from "@/components/QrCode";
import { StepUpDialog, stepUpRequest, type StepUpFailure, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Button, Field, OtpInput, Strip, StripList } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export type PasskeyRow = { id: string; name: string; used: string };
export type DeviceRow = { id: string; type: "token" | "session" | "this"; name: string; kind: string; seen: string };

type Verify =
  | { kind: "add" }
  | { kind: "remove"; passkey: PasskeyRow }
  | { kind: "replace" }
  | { kind: "regen" }
  | { kind: "pair" };

type Pair = { id: string; code: string; qr: string; expiresAt: number; status: "pending" | "paired" | "expired"; device?: string | null };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function SecurityView({
  passkeys,
  codesLeft,
  devices,
  pairSeconds,
}: {
  passkeys: PasskeyRow[];
  codesLeft: number;
  devices: DeviceRow[];
  pairSeconds: number;
}) {
  const router = useRouter();
  const [verify, setVerify] = useState<Verify | null>(null);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [replace, setReplace] = useState<{ uri: string } | null>(null);
  const [replaceCode, setReplaceCode] = useState("");
  const [replaceError, setReplaceError] = useState<string>();
  const [replaced, setReplaced] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pair, setPair] = useState<Pair | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [revoking, setRevoking] = useState<string | null>(null);

  // Pairing: count down, and poll so the phone landing shows here.
  useEffect(() => {
    if (!pair || pair.status !== "pending") return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      const res = await fetch(`/api/security/pair?id=${pair.id}`);
      if (!res.ok) return;
      const data = (await res.json()) as { status: Pair["status"]; device: string | null };
      if (data.status !== "pending") {
        setPair((p) => p && { ...p, status: data.status, device: data.device });
        if (data.status === "paired") router.refresh();
      }
    }, 2000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [pair, router]);

  const left = pair ? Math.max(0, Math.round((pair.expiresAt - now) / 1000)) : 0;
  const expired = pair?.status === "expired" || (pair?.status === "pending" && left === 0);

  async function guarded(v: Verify, proof: StepUpProof): Promise<StepUpFailure | void> {
    setError(undefined);
    if (v.kind === "add") {
      const res = await stepUpRequest("/api/security/passkeys/grant", {}, proof);
      if ("error" in res) return res;
      setVerify(null);
      const { error } = await authClient.passkey.addPasskey({ name: newName.trim() || undefined });
      if (error) setError(error.message ?? "The Passkey wasn't created. Try again.");
      else {
        setAdding(false);
        setNewName("");
        router.refresh();
      }
      return;
    }
    if (v.kind === "remove") {
      const res = await stepUpRequest("/api/security/passkeys/remove", { id: v.passkey.id }, proof);
      if ("error" in res) return res;
      setVerify(null);
      router.refresh();
      return;
    }
    if (v.kind === "replace") {
      const res = await stepUpRequest<{ totpURI: string }>("/api/security/totp/replace", {}, proof);
      if ("error" in res) return res;
      setVerify(null);
      setReplaced(false);
      setReplaceError(undefined);
      setReplace({ uri: res.data.totpURI });
      return;
    }
    if (v.kind === "regen") {
      const res = await stepUpRequest<{ codes: string[] }>("/api/security/recovery-codes/regenerate", {}, proof);
      if ("error" in res) return res;
      setVerify(null);
      setCodes(res.data.codes);
      router.refresh();
      return;
    }
    const res = await stepUpRequest<{ id: string; code: string; qr: string; expiresAt: string }>("/api/security/pair", {}, proof);
    if ("error" in res) return res;
    setVerify(null);
    setNow(Date.now());
    setPair({ ...res.data, expiresAt: Date.parse(res.data.expiresAt), status: "pending" });
  }

  async function confirmReplace(code: string) {
    setReplaceError(undefined);
    const res = await fetch("/api/security/totp/replace/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setReplaceError(data.error ?? "That didn't work. Try again.");
      setReplaceCode("");
      return;
    }
    setReplace(null);
    setReplaceCode("");
    setReplaced(true);
  }

  async function revoke(d: DeviceRow) {
    setError(undefined);
    const res = await fetch("/api/security/devices/revoke", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: d.type, id: d.id }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setRevoking(null);
    if (!res.ok) setError(data.error ?? "That didn't work. Try again.");
    router.refresh();
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/sign-in");
  }

  function download() {
    const url = URL.createObjectURL(new Blob([`Dev Tower recovery codes\n\n${codes!.join("\n")}\n`], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "dev-tower-recovery-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const secret = replace ? (new URL(replace.uri).searchParams.get("secret") ?? "") : "";
  const others = (p: PasskeyRow) => passkeys.filter((x) => x.id !== p.id).map((x) => x.name).join(", ");

  // The dialog adds "needs a Passkey or your 6-digit code."
  const reason: Record<Verify["kind"], ReactNode> = {
    add: "Adding a Passkey",
    remove: verify?.kind === "remove" ? `Removing ${verify.passkey.name} (you can still sign in with ${others(verify.passkey)})` : "",
    replace: "Replacing your authenticator app",
    regen: `Creating 10 new recovery codes (your ${codesLeft} remaining ${codesLeft === 1 ? "code stops" : "codes stop"} working)`,
    pair: "Showing a phone pairing code",
  };

  return (
    <>
      {error && <Alert tone="danger" title="That didn't go through" body={error} />}

      <section className="ui-col" style={{ gap: 12 }}>
        <div className="ui-row ui-wrap" style={{ justifyContent: "space-between" }}>
          <h2 className="t-heading">How you sign in</h2>
          {!adding && <Button size="sm" onClick={() => setAdding(true)}>Add Passkey</Button>}
        </div>
        {adding && (
          <div className="ui-row ui-wrap" style={{ gap: 12, alignItems: "end" }}>
            <div style={{ flex: "1 1 240px", maxWidth: 320 }}>
              <Field label="Device name" placeholder="e.g. YubiKey 5C" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <Button variant="vault" onClick={() => setVerify({ kind: "add" })}>
              Verify and add Passkey
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        )}
        <StripList label="How you sign in" columns="minmax(0, 1fr) minmax(0, 1.5fr) 200px" narrow="minmax(0, 1fr)">
          {passkeys.map((p) => (
            <Strip key={p.id}>
              <span className="strip-name">{p.name}</span>
              <span>Passkey, {p.used}</span>
              <span className="strip-end">
                {passkeys.length === 1 ? (
                  <span className="t-sm c-muted">Your last one</span>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setVerify({ kind: "remove", passkey: p })} aria-label={`Verify and remove ${p.name}`}>
                    Verify and remove
                  </Button>
                )}
              </span>
            </Strip>
          ))}
          <Strip>
            <span className="strip-name">Authenticator app</span>
            <span>{replaced ? "Replaced. Codes from the old app no longer work." : "6-digit codes, on"}</span>
            {!replace && (
              <span className="strip-end">
                <Button size="sm" variant="ghost" onClick={() => setVerify({ kind: "replace" })}>
                  Verify and replace
                </Button>
              </span>
            )}
            {replace && (
              <div className="strip-full ui-row ui-wrap" style={{ gap: 24, alignItems: "start", paddingBottom: 8 }}>
                <QrCode text={replace.uri} label="QR code for the new authenticator" />
                <div className="ui-col" style={{ gap: 12, flex: "1 1 260px" }}>
                  <p style={{ margin: 0 }}>Scan this with the new app, then enter its code. Your old app keeps working until then.</p>
                  <div className="ui-col" style={{ gap: 4 }}>
                    <span className="t-sm c-muted">Or enter this key</span>
                    <code className="t-code" style={{ overflowWrap: "anywhere" }}>{secret.match(/.{1,4}/g)?.join(" ")}</code>
                  </div>
                  <OtpInput
                    label="Code from the new app"
                    value={replaceCode}
                    onChange={setReplaceCode}
                    onComplete={confirmReplace}
                    invalid={!!replaceError}
                  />
                  {replaceError && <p className="t-sm c-danger" style={{ margin: 0 }}>{replaceError}</p>}
                  <span className="ui-row ui-wrap" style={{ gap: 8 }}>
                    <Button variant="primary" disabled={replaceCode.length !== 6} onClick={() => confirmReplace(replaceCode)}>
                      Switch to the new app
                    </Button>
                    <Button variant="ghost" onClick={() => setReplace(null)}>
                      Cancel
                    </Button>
                  </span>
                </div>
              </div>
            )}
          </Strip>
          <Strip tone={codesLeft === 0 ? "danger-soft" : codesLeft <= 2 ? "warn" : undefined}>
            <span className="strip-name">Recovery codes</span>
            <span>{codesLeft === 0 ? "None left. Make new ones: they’re how you get back in if you lose your Passkey." : `${codesLeft} of 10 left`}</span>
            <span className="strip-end">
              <Button size="sm" variant="ghost" onClick={() => setVerify({ kind: "regen" })}>
                Verify and regenerate
              </Button>
            </span>
            {codes && (
              <div className="strip-full ui-col" style={{ gap: 12, paddingBottom: 8 }}>
                <p style={{ margin: 0 }}>
                  <strong>10 new recovery codes created.</strong> Your old codes stopped working. Download the new set now; it won&apos;t be shown again.
                </p>
                <code className="t-code" style={{ display: "grid", gridTemplateColumns: "repeat(2, max-content)", gap: "4px 24px" }}>
                  {codes.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </code>
                <span className="ui-row" style={{ gap: 8 }}>
                  <Button size="sm" variant="primary" onClick={download}>Download .txt</Button>
                  <Button size="sm" variant="ghost" onClick={() => setCodes(null)}>Done</Button>
                </span>
              </div>
            )}
          </Strip>
        </StripList>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Pair a phone</h2>
        <div className="ui-row ui-wrap" style={{ gap: 24, alignItems: "start" }}>
          {pair && pair.status === "pending" && !expired && <QrCode text={pair.qr} label="Phone pairing QR code" />}
          <div className="ui-col" style={{ gap: 12, flex: "1 1 260px" }}>
            <p style={{ margin: 0 }}>
              Open Dev Tower on your phone and scan the code. It lasts {pairSeconds} seconds, so a photo of it can&rsquo;t be reused.
            </p>
            {pair?.status === "paired" ? (
              <Alert tone="ok" title={`Paired with ${pair.device}`} body="It's in the device list below. Revoke it there any time." />
            ) : pair && !expired ? (
              <>
                <span aria-live="polite">Expires in {mmss(left)}</span>
                <span className="t-sm c-muted">
                  No camera? Type <code className="dt-code">{pair.code}</code> in the app.
                </span>
              </>
            ) : pair ? (
              <span className="c-warn" aria-live="polite">That code expired. Get a new one.</span>
            ) : null}
            {(!pair || expired || pair.status === "paired") && (
              <span>
                <Button variant="vault" onClick={() => setVerify({ kind: "pair" })}>
                  {pair ? "Verify and get a new code" : "Verify and show code"}
                </Button>
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">{devices.length === 1 ? "Signed in on 1 device" : `Signed in on ${devices.length} devices`}</h2>
        <StripList label="Devices" columns="minmax(0, 1fr) minmax(0, 1.5fr) 200px" narrow="minmax(0, 1fr)">
          {devices.map((d) => (
            <Strip key={d.id}>
              <span className="strip-name">{d.name}</span>
              <span>
                {d.kind}, {d.seen}
              </span>
              {d.type === "this" ? (
                <span className="strip-end">
                  <Button size="sm" variant="ghost" onClick={signOut}>
                    Sign out
                  </Button>
                </span>
              ) : revoking === d.id ? (
                <div className="strip-full ui-row ui-wrap" style={{ gap: 8 }}>
                  <span style={{ marginRight: "auto" }}>
                    Revoke {d.name}? It signs out now. {d.kind === "Paired phone" ? "Pair it again" : "Sign in again"} any time.
                  </span>
                  <Button size="sm" onClick={() => setRevoking(null)}>
                    Keep
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => revoke(d)}>
                    Revoke
                  </Button>
                </div>
              ) : (
                <span className="strip-end">
                  <Button size="sm" variant="ghost" onClick={() => setRevoking(d.id)} aria-label={`Revoke ${d.name}`}>
                    Revoke
                  </Button>
                </span>
              )}
            </Strip>
          ))}
        </StripList>
      </section>

      <StepUpDialog
        open={verify !== null}
        onClose={() => setVerify(null)}
        reason={verify ? reason[verify.kind] : ""}
        onVerify={(proof) => guarded(verify!, proof)}
      />
    </>
  );
}
