import { useEffect, useRef, useState } from "react";
import { A, Chips, Countdown, Field, Icon, Loading, Mark, formatDate, toast } from "../components/ui";
import { Player } from "../components/Video";
import { EARN, FORMATS, NICHES, TIERS, WORK_MODES, config } from "../config";
import { submitEntry, uploadVideo } from "../lib/api";
import { setMyEntry, useAuth, useMyEntry } from "../lib/auth";
import type { Entry, Video, WorkLink } from "../lib/types";
import { go } from "../router";

/* ---------------- shared video picker ---------------- */
function VideoPicker({ kind, caption, niches, onReady }: { kind: "entry" | "post"; caption: string; niches: string[]; onReady: (v: Video) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null); const [err, setErr] = useState(""); const [video, setVideo] = useState<Video | null>(null);
  async function pick(file?: File) {
    if (!file) return; setErr(""); setPct(0);
    try {
      const dur = await new Promise<number>((res) => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => res(v.duration); v.onerror = () => res(0); v.src = URL.createObjectURL(file); });
      if (dur > config.maxVideoSeconds + 1) throw new Error(`Keep it under ${Math.round(config.maxVideoSeconds / 60)} minutes.`);
      const v = await uploadVideo(file, { caption, niches, kind }, setPct); setVideo(v); onReady(v);
    } catch (e: any) { setErr(e.message); } finally { setPct(null); }
  }
  return (
    <div className="picker">
      {video ? (
        <div className="picker__done">
          <div className="picker__preview"><Player v={video} active muted fit="cover" /></div>
          <div><p><b>{video.status === "processing" ? "Uploaded. Processing now." : "Video ready."}</b></p>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => input.current?.click()}>Replace video</button></div>
        </div>
      ) : (
        <button type="button" className="drop" onClick={() => input.current?.click()} disabled={pct !== null}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          <Icon name="upload" size={34} />
          <b>{pct !== null ? `Uploading ${pct}%` : "Select a video to upload"}</b>
          <span>Vertical 9:16 works best. MP4 or MOV, up to {Math.round(config.maxVideoSeconds / 60)} minutes and {config.maxVideoMB} MB.</span>
          {pct !== null && <span className="bar"><span style={{ width: `${pct}%` }} /></span>}
        </button>
      )}
      <input ref={input} type="file" accept="video/mp4,video/quicktime,video/webm,video/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      {err && <p className="field__err" role="alert">{err}</p>}
    </div>
  );
}

/* ---------------- upload a post ---------------- */
export function Upload() {
  const { user, loading } = useAuth();
  const [caption, setCaption] = useState(""); const [niches, setNiches] = useState<string[]>([]);
  const [video, setVideo] = useState<Video | null>(null);
  if (loading) return <main id="main" className="page"><Loading /></main>;
  if (!user) return <Gate text="Log in to upload videos." />;
  if (user.role === "brand") return <Gate text="Uploading videos is for creator accounts. Brands can post a campaign instead." />;
  return (
    <main id="main" className="page page--narrow">
      <h1 className="h1">Upload</h1>
      {!user.vetted && <div className="banner"><Icon name="lock" size={18} /><span>Your videos stay private until you're vetted. They're also part of what the Vetta team reviews.</span></div>}
      <div className="card">
        <Field label="Caption" id="uc" hint="What's it about? Add the brand if it's brand work."><textarea id="uc" rows={3} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} /></Field>
        <Field label="Niches" hint="Up to three."><Chips name="Niches" max={3} options={NICHES.map((n) => ({ value: n.slug, label: n.name }))} value={niches} onChange={setNiches} /></Field>
        <VideoPicker kind="post" caption={caption} niches={niches} onReady={setVideo} />
        {video && <div className="form-nav"><button className="btn btn--brand" onClick={() => { toast("Posted to your profile"); go("u", user.handle); }}>Done, view my profile</button></div>}
      </div>
    </main>
  );
}

/* ---------------- enter the drop ---------------- */
export function Enter() {
  const { user, loading } = useAuth();
  const entry = useMyEntry();
  if (loading || (user?.role === "creator" && entry === undefined)) return <main id="main" className="page"><Loading /></main>;

  if (!user) return (
    <main id="main" className="page page--narrow">
      <DropHero />
      <div className="card">
        <h2 className="h3">How to enter</h2>
        <ol className="wait-list">
          <li><b>Create your free creator account.</b> Name, email, password. One minute.</li>
          <li><b>Send your entry.</b> Two short steps: a little about you, then your entry video link. About 5 minutes, and your progress is saved.</li>
          <li><b>Get reviewed by a person.</b> If you're selected, your profile goes public with the Vetta badge.</li>
        </ol>
        <div className="row-btns"><A page="signup" arg="creator" className="btn btn--brand">Create my account</A><A page="login" className="btn btn--soft">I have an account</A></div>
      </div>
      <WhatToSubmit />
    </main>
  );
  if (user.role !== "creator") return <Gate text={`${config.drop} is for creator accounts. Brands can browse and brief vetted creators.`} />;
  if (entry) return (
    <main id="main" className="page page--narrow">
      <div className="card status-card">
        <Mark size={56} />
        <h1 className="h2">{entry.status === "new" || entry.status === "shortlisted" ? `You're in the running for ${config.drop}.` : `You entered ${config.drop}.`}</h1>
        <p className="muted">Status: <b>{entry.status === "selected" ? "Selected. Welcome to Vetta." : entry.status === "declined" ? "Not selected this time" : "In review"}</b></p>
        {entry.status === "selected" || entry.status === "declined" ? <>
          <p className="muted">Meanwhile, you can earn from paid gigs.</p>
          <div className="row-btns"><A page="earn" className="btn btn--brand">{EARN.name}</A><A page="u" arg={user.handle} className="btn btn--soft">My profile</A></div>
        </> : <>
          <p className="muted">Every entry is reviewed by a person. We'll get back to you in your Vetta inbox and by email, and the class is revealed on {formatDate(config.classAnnounced)}.</p>
          <h2 className="h3" style={{ marginTop: 18 }}>While you wait, these all count in your review</h2>
          <ol className="wait-list">
            <li><A page="settings">Finish your profile</A>: photo, bio and rates.</li>
            <li><A page="upload">Post 2 or 3 more of your best videos</A>. Reviewers watch them too.</li>
            <li><A page="earn">Take a paid gig in {EARN.name}</A>. Great work there gets noticed.</li>
            <li><A page="about">Read how we vet</A>, so you know exactly what we look for.</li>
          </ol>
          <div className="row-btns"><A page="settings" className="btn btn--brand">Finish my profile</A><A page="earn" className="btn btn--soft">{EARN.name}</A></div>
        </>}
      </div>
    </main>
  );
  return <EntryForm uid={user.id} name={user.display_name} />;
}

function DropHero() {
  return (
    <div className="drop-hero">
      <Mark size={64} draw />
      <h1 className="h1">Enter {config.drop}</h1>
      <p className="lede">One video, made your way. If you're selected, your profile goes public with the Vetta badge and brands can hire you.</p>
      <div className="drop-hero__count"><span className="live" /> Entries close in <Countdown to={config.entriesClose} /></div>
    </div>
  );
}

function WhatToSubmit() {
  return (
    <div className="card">
      <h2 className="h3">What you'll submit</h2>
      <ul className="ticks">
        <li>One entry video: your creative video portfolio, made in your most creative way. Any length, any format, any style. Why put your best work in a document when you make videos?</li>
        <li>New to brand work? You can still enter. Make something original that shows how you think: a spec ad for a brand you love, a story, a skit, a concept. Creativity is what we look for first.</li>
        <li>Make it new, for Vetta. Don't post it on TikTok, Instagram or anywhere else first: Drop entries premiere on Vetta.</li>
        <li>At least one link to past work. Your own posts count.</li>
      </ul>
    </div>
  );
}

const STEPS = ["About you", "Your entry"];
const blank = {
  country: "", city: "", work_mode: "" as "" | "remote" | "onsite" | "hybrid", tier: "" as "" | "nano" | "micro" | "mid" | "macro" | "mega", handles: "", niches: [] as string[], formats: [] as string[],
  showcase_url: "", showcase_note: "", work_links: [{ url: "", brand: "", result: "" }] as WorkLink[],
  consent_feature: false, consent_terms: false,
};

function EntryForm({ uid, name }: { uid: string; name: string }) {
  const key = `vetta-entry-draft-${uid}`;
  const [f, setF] = useState(() => { try { const d = JSON.parse(localStorage.getItem(key) || "null"); return d ? { ...blank, ...d.f } : blank; } catch { return blank; } });
  const [step, setStep] = useState(() => { try { return JSON.parse(localStorage.getItem(key) || "null")?.step ?? 0; } catch { return 0; } });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false); const [fail, setFail] = useState(""); const [done, setDone] = useState(false);
  useEffect(() => { if (!done) try { localStorage.setItem(key, JSON.stringify({ f, step })); } catch {} }, [f, step, done]);
  const set = (k: keyof typeof blank, v: any) => setF((p: typeof blank) => ({ ...p, [k]: v }));
  const isUrl = (s: string) => /^https?:\/\/\S+\.\S+/.test(s.trim());
  const isDrive = (s: string) => /^https:\/\/(drive|docs)\.google\.com\/\S+/i.test(s.trim());
  const first = (name || "").split(" ")[0];

  function validate(s: number) {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!f.city.trim()) e.city = "Add your city. Brands look for creators near them.";
      if (!f.country.trim()) e.country = "Add the country you're based in.";
      if (!f.work_mode) e.work_mode = "Choose how you work.";
      if (!f.tier) e.tier = "Choose your creator category.";
      if (!f.handles.trim()) e.handles = "Add at least one handle so we can see your page.";
      if (!f.niches.length) e.niches = "Choose at least one niche.";
      if (!f.formats.length) e.formats = "Choose at least one format.";
    }
    if (s === 1) {
      if (!isDrive(f.showcase_url)) e.showcase = isUrl(f.showcase_url) ? "Use a Google Drive link. Your entry premieres on Vetta, so no TikTok, Instagram or YouTube links." : "Paste your Google Drive link, starting with https://drive.google.com";
      if (f.showcase_note.trim().length < 10) e.showcase_note = "Tell us the idea behind your video in a sentence or two.";
      const links = f.work_links.filter((w: WorkLink) => w.url.trim()); if (!links.length) e.work = "Add at least one link to your past work. Your own posts count."; else if (links.some((w: WorkLink) => !isUrl(w.url))) e.work = "Each work link needs to start with https://";
      if (!f.consent_feature) e.consent_feature = "Your entry has to be new and premiere on Vetta. Tick this to enter.";
      if (!f.consent_terms) e.consent_terms = "Agree to the terms to enter.";
    }
    setErrors(e); return !Object.keys(e).length;
  }
  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate(step)) return;
    if (step === 0) { setStep(1); window.scrollTo(0, 0); return; }
    setBusy(true); setFail("");
    try {
      const links = f.work_links.filter((w: WorkLink) => w.url.trim());
      const entry = { ...f, work_mode: f.work_mode || undefined, tier: f.tier || undefined, region: null, level: null, showcase_url: f.showcase_url.trim(), showcase_video_id: null,
        brands_worked: links.map((w: WorkLink) => w.brand?.trim()).filter(Boolean).join(", ") || null,
        best_result: links.map((w: WorkLink) => w.result?.trim()).filter(Boolean)[0] || null, work_links: links };
      const saved = await submitEntry(entry as any);
      try { localStorage.removeItem(key); } catch {}
      setDone(true); window.scrollTo(0, 0);
      setTimeout(() => setMyEntry(uid, (saved as Entry) ?? ({ status: "new" } as Entry)), 0);
    } catch (x: any) { setFail(x.message); } finally { setBusy(false); }
  }

  if (done) return (
    <main id="main" className="page page--narrow">
      <div className="card status-card">
        <Mark size={64} draw />
        <h1 className="h2">You're in the running{first ? `, ${first}` : ""}.</h1>
        <p className="muted">We've got your {config.drop} entry. Every entry is reviewed by a person. We'll get back to you in your Vetta inbox and by email, and the class is revealed on {formatDate(config.classAnnounced)}.</p>
        <h2 className="h3" style={{ marginTop: 18 }}>While you wait, these all count in your review</h2>
        <ol className="wait-list">
          <li><A page="settings">Finish your profile</A>: photo, bio, rates and creator category.</li>
          <li><A page="upload">Post 2 or 3 more of your best videos</A>. Reviewers watch them too.</li>
          <li><A page="earn">Take a paid gig in {EARN.name}</A>. Great work there gets noticed.</li>
          <li><A page="about">Read how we vet</A>, so you know exactly what we look for.</li>
        </ol>
        <div className="row-btns"><A page="settings" className="btn btn--brand">Finish my profile</A><A page="earn" className="btn btn--soft">{EARN.name}</A></div>
      </div>
    </main>
  );

  return (
    <main id="main" className="page page--narrow">
      <DropHero />
      {step === 0 && <div className="card"><p style={{ margin: 0 }}><b>{first ? `Welcome, ${first}. ` : ""}One last thing before your profile can go public.</b> <span className="muted">Two short steps, about 5 minutes. Your progress saves on this device, so you can come back to it.</span></p></div>}
      <ol className="steps-bar steps-bar--two">{STEPS.map((s, i) => <li key={s} className={i === step ? "is-on" : i < step ? "is-done" : ""}>{i + 1}. {s}</li>)}</ol>
      <form className="card" onSubmit={submit} noValidate>
        {step === 0 && <>
          <div className="row2">
            <Field label="City" id="eci" error={errors.city}><input id="eci" value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. London, Nairobi or Toronto" autoComplete="address-level2" /></Field>
            <Field label="Country" id="ec" error={errors.country}><input id="ec" value={f.country} onChange={(e) => set("country", e.target.value)} placeholder="e.g. United Kingdom" autoComplete="country-name" /></Field>
          </div>
          <Field label="Your handles" id="eh" error={errors.handles} hint="For example: TikTok @you, Instagram @you"><input id="eh" value={f.handles} onChange={(e) => set("handles", e.target.value)} /></Field>
          <Field label="Creator category" error={errors.tier} hint="Based on your biggest account. Every category can get in: we vet creativity, not follower count.">
            <div className="radios radios--row">{TIERS.map((t) => <label key={t.slug} className={`radio ${f.tier === t.slug ? "is-on" : ""}`}><input type="radio" name="etier" checked={f.tier === t.slug} onChange={() => set("tier", t.slug)} /> {t.name} <small className="muted">{t.range}</small></label>)}</div>
          </Field>
          <Field label="How you work" error={errors.work_mode}>
            <div className="radios radios--row">{WORK_MODES.map((w) => <label key={w.slug} className={`radio ${f.work_mode === w.slug ? "is-on" : ""}`}><input type="radio" name="ewm" checked={f.work_mode === w.slug} onChange={() => set("work_mode", w.slug)} /> {w.name}</label>)}</div>
          </Field>
          <Field label="Your niches" hint="Up to three. This is how brands find you." error={errors.niches}><Chips name="Niches" max={3} options={NICHES.map((n) => ({ value: n.slug, label: n.name }))} value={f.niches} onChange={(v) => set("niches", v)} /></Field>
          <Field label="Formats you make" error={errors.formats}><Chips name="Formats" options={FORMATS.map((x) => ({ value: x, label: x }))} value={f.formats} onChange={(v) => set("formats", v)} /></Field>
        </>}
        {step === 1 && <>
          <Field label="Your entry video (Google Drive link)" error={errors.showcase} hint="Your creative video portfolio, made just for Vetta, in your most creative way. No brand work yet? Make something original that shows what you can do.">
            <input type="url" placeholder="https://drive.google.com/…" value={f.showcase_url} onChange={(e) => set("showcase_url", e.target.value)} aria-label="Google Drive link to your entry video" />
            <p className="field__hint" style={{ margin: "8px 0 0" }}>Upload your video to Google Drive, open Share, set General access to <b>Anyone with the link</b>, then copy the link here. Don't post it on TikTok, Instagram or YouTube: your entry premieres on Vetta.</p>
          </Field>
          <Field label="The idea behind it" id="esn" error={errors.showcase_note} hint="A sentence or two: what you made and why."><textarea id="esn" rows={2} value={f.showcase_note} onChange={(e) => set("showcase_note", e.target.value)} /></Field>
          <Field label="Past work" hint="At least one link, up to five. Your own posts count. Add the brand and your best result where you have them." error={errors.work}>
            <div className="worklinks">
              {f.work_links.map((w: WorkLink, i: number) => (
                <div className="worklink" key={i}>
                  <input aria-label={`Work link ${i + 1}`} placeholder="https://" value={w.url} onChange={(e) => set("work_links", f.work_links.map((x: WorkLink, j: number) => j === i ? { ...x, url: e.target.value } : x))} />
                  <input aria-label="Brand" placeholder="Brand (or Personal)" value={w.brand} onChange={(e) => set("work_links", f.work_links.map((x: WorkLink, j: number) => j === i ? { ...x, brand: e.target.value } : x))} />
                  <input aria-label="Result" placeholder="Result, e.g. 1.2M views" value={w.result} onChange={(e) => set("work_links", f.work_links.map((x: WorkLink, j: number) => j === i ? { ...x, result: e.target.value } : x))} />
                </div>
              ))}
              {f.work_links.length < 5 && <button type="button" className="btn btn--soft btn--sm" onClick={() => set("work_links", [...f.work_links, { url: "", brand: "", result: "" }])}>Add another</button>}
            </div>
          </Field>
          <label className={`check ${errors.consent_feature ? "has-error" : ""}`}><input type="checkbox" checked={f.consent_feature} onChange={(e) => set("consent_feature", e.target.checked)} /><span>My entry video is new and hasn't been posted anywhere else. If I'm selected, Vetta premieres it on Vetta and its social channels, credited to me.</span></label>
          {errors.consent_feature && <p className="field__err">{errors.consent_feature}</p>}
          <label className={`check ${errors.consent_terms ? "has-error" : ""}`}><input type="checkbox" checked={f.consent_terms} onChange={(e) => set("consent_terms", e.target.checked)} /><span>I agree to the <A page="terms">terms</A>, and the work I've shared is mine to share.</span></label>
          {errors.consent_terms && <p className="field__err">{errors.consent_terms}</p>}
        </>}
        {fail && <p className="form-fail" role="alert">{fail}</p>}
        <div className="form-nav">
          {step > 0 && <button type="button" className="btn btn--soft" onClick={() => { setErrors({}); setStep(step - 1); }}>Back</button>}
          <button className="btn btn--brand" disabled={busy}>{step === 0 ? "Continue to your entry" : busy ? "Sending…" : "Send my entry"}</button>
        </div>
        <p className="draft-note">Progress saved on this device.</p>
      </form>
    </main>
  );
}

export function Gate({ text }: { text: string }) {
  return (
    <main id="main" className="page empty-state">
      <Icon name="lock" size={36} />
      <p className="lede">{text}</p>
      <div className="row-btns"><A page="login" className="btn btn--brand">Log in</A><A page="signup" className="btn btn--soft">Create account</A></div>
    </main>
  );
}
