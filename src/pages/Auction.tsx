import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import "./Auction.css";

type Lot = { id: string; title: string; description: string; startingPrice: number; images: string[] };
type AuctionState = {
  lots: Lot[];
  mode: "preview" | "live" | "paused" | "finished";
  session: { name: string; admin: boolean } | null;
  online: number;
  saleVersion?: number;
  showFinishedReset?: boolean;
  results: Record<string, { winner: string | null; amount: number | null }>;
  round: { itemId: string; startingPrice: number; amount: number | null; leader: string | null;
    leading: boolean; revision: number; skipped: boolean; skipCount: number } | null;
};

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const status = { preview: "Catalogue preview", live: "Bidding live", paused: "Bidding paused", finished: "Auction complete" };

async function request(endpoint: string, body?: object): Promise<AuctionState> {
  const response = await fetch("/api/auction/" + endpoint, body && {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function LotPhotos({ lot }: { lot: Lot }) {
  const [index, setIndex] = useState(0);
  const current = Math.min(index, lot.images.length - 1);
  return <div className="auction-photos">
    <img src={lot.images[current]} alt={lot.title + " · photo " + (current + 1)} />
    {lot.images.length > 1 && <div className="auction-thumbnails" aria-label="Lot photos">
      {lot.images.map((image, position) => <button type="button" key={image}
        aria-label={"View photo " + (position + 1)} aria-pressed={position === current}
        onClick={() => setIndex(position)}><img src={image} alt="" loading="lazy" /></button>)}
    </div>}
  </div>;
}

export default function Auction() {
  const [state, setState] = useState<AuctionState>();
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const version = useRef(0);
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    const current = ++version.current;
    try {
      const data = await request("state");
      if (current === version.current) { setState(data); setOffline(false); }
    } catch {
      if (current === version.current) setOffline(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 1800);
    return () => { window.clearInterval(timer); version.current++; };
  }, [refresh]);

  async function submit(endpoint: string, body: object) {
    if (pending.current) return;
    pending.current = true;
    version.current++;
    setBusy(true);
    setError("");
    try {
      setState(await request(endpoint, body));
      setOffline(false);
      setPassword("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Try again.");
    } finally {
      pending.current = false;
      setBusy(false);
      void refresh();
    }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("join", admin ? { name, password } : { name });
  }

  const finished = state?.mode === "finished";
  const showFinishedReset = finished && state?.showFinishedReset !== false;
  const round = state?.round;
  const active = state?.lots.find(lot => lot.id === round?.itemId);
  const lot = state?.lots.find(item => item.id === selected) ?? active ?? state?.lots[0];
  const current = round && lot?.id === round.itemId ? round : null;
  const result = lot ? state?.results[lot.id] : undefined;
  const action = (name: string, increment?: number) => submit("action", {
    action: name, increment, itemId: round?.itemId, revision: round?.revision, saleVersion: state?.saleVersion ?? 0,
  });

  function signInAsAuctioneer() {
    setAdmin(true);
    if (state?.session && !state.session.admin) void submit("leave", {});
  }

  function resetAuction() {
    if (window.confirm("Reset the auction and clear all bids and results?")) {
      setSelected(undefined);
      void action("reset");
    }
  }

  return <div className="auction-page">
    <header className="auction-header">
      <div><p className="auction-kicker">Victor’s moving sale</p><h1>The Moving Auction</h1></div>
      {state && <span className="auction-status">{status[state.mode]}</span>}
    </header>
    {offline && <p role="alert">The auction server is unavailable. Reconnecting…</p>}
    {error && <p role="alert">{error}</p>}
    {!state && !offline && <p>Loading the catalogue…</p>}
    {state && <div className="auction-layout">
      <section className="auction-panel auction-lot" aria-label="Selected lot">
        {lot ? <>
          <h2>{lot.title}</h2>
          <LotPhotos key={lot.id} lot={lot} />
          {lot.description && <p>{lot.description}</p>}
          <div className="auction-price">
            <div><span>Starting price</span><strong>{currency.format(current?.startingPrice ?? lot.startingPrice)}</strong></div>
            {current?.amount != null && <div><span>Current bid</span><strong>{currency.format(current.amount)}</strong></div>}
            {result && <div><span>Result</span><strong>{result.amount == null ? "Unsold" : currency.format(result.amount)}</strong></div>}
          </div>
          {result?.winner && <p>Won by {result.winner}</p>}
          {current && <p aria-live="polite">{current.leader && (current.leading ? "You’re the highest bidder. " : "Leading bidder: " + current.leader + ". ")}{current.skipCount} of {state.online} connected bidders skipped.</p>}
          {state.mode === "preview" && <p>Bidding opens when the auctioneer starts the sale.</p>}
          {state.mode === "paused" && current && <p>The auctioneer has paused bidding.</p>}
          {state.mode === "live" && current && !state.session && <p>Join the auction to bid or skip this lot.</p>}
          {state.mode === "live" && current && state.session && !state.session.admin && <div className="auction-actions">
            {[1, 5, 10, 20].map(increment => <button key={increment} type="button" disabled={busy || offline}
              onClick={() => void action("bid", increment)}>+{currency.format(increment)}</button>)}
            <button type="button" className="auction-secondary" disabled={busy || offline || current.skipped}
              onClick={() => void action("skip")}>{current.skipped ? "Skipped" : "Skip"}</button>
          </div>}
        </> : <><h2>Catalogue coming soon</h2><p>Lots will appear here once their photos are added.</p></>}
      </section>
      <aside className="auction-sidebar">
        <section className="auction-panel">
          <h2>{state.session?.admin ? "Auctioneer controls" : "Bidding room"}</h2>
          {showFinishedReset && <button type="button" disabled={busy || offline}
            onClick={state.session?.admin ? resetAuction : signInAsAuctioneer}>Reset auction</button>}
          {state.session ? <>
            <p>Joined as <strong>{state.session.name}</strong></p>
            <button type="button" className="auction-secondary" disabled={busy || offline}
              onClick={() => { setAdmin(false); void submit("leave", {}); }}>Leave auction</button>
            {state.session.admin && <div className="auction-actions">
              {state.mode === "preview" && <button disabled={busy || offline || !state.lots.length} onClick={() => void action("open")}>Open bidding</button>}
              {state.mode === "live" && <button disabled={busy || offline} onClick={() => void action("pause")}>Pause bidding</button>}
              {state.mode === "paused" && <button disabled={busy || offline} onClick={() => void action("resume")}>Resume bidding</button>}
              {round && <button className="auction-secondary" disabled={busy || offline} onClick={() => void action("next")}>Close current lot</button>}
              {state.mode !== "preview" && !showFinishedReset && <button type="button" className="auction-secondary" disabled={busy || offline} onClick={resetAuction}>Reset auction</button>}
              <label className="auction-checkbox">
                <input type="checkbox" role="switch" checked={state.showFinishedReset !== false} disabled={busy || offline}
                  onChange={event => void submit("action", {
                    action: "setResetVisibility", visible: event.target.checked, saleVersion: state.saleVersion ?? 0,
                  })} /> Show reset button after auction
              </label>
            </div>}
          </> : (!finished || admin) ? <form className="auction-form" onSubmit={join}>
            <label>Display name<input required autoFocus={finished && admin} maxLength={40} value={name} onChange={event => setName(event.target.value)} /></label>
            {!finished && <label className="auction-checkbox"><input type="checkbox" checked={admin} onChange={event => setAdmin(event.target.checked)} /> I’m the auctioneer</label>}
            {admin && <label>Auctioneer password<input required type="password" value={password} onChange={event => setPassword(event.target.value)} /></label>}
            <button disabled={busy || offline}>{admin ? "Sign in" : "Join auction"}</button>
          </form> : !showFinishedReset && <button type="button" className="auction-secondary"
            disabled={busy || offline} onClick={signInAsAuctioneer}>Auctioneer sign-in</button>}
        </section>
        <section className="auction-panel">
          <h2>Catalogue <small>{state.lots.length}</small></h2>
          {active && <button className="auction-secondary" onClick={() => setSelected(undefined)}>Follow current lot</button>}
          <ul className="auction-catalogue">
            {state.lots.map(item => <li key={item.id}><button type="button" aria-pressed={item.id === lot?.id}
              onClick={() => setSelected(item.id)}>
              <img src={item.images[0]} alt="" loading="lazy" />
              <span>{item.title}<small>{item.id === round?.itemId ? "Current lot" : state.results[item.id] ? (state.results[item.id].winner ? "Sold" : "Unsold") : "Starts at " + currency.format(item.startingPrice)}</small></span>
            </button></li>)}
          </ul>
        </section>
      </aside>
    </div>}
  </div>;
}
