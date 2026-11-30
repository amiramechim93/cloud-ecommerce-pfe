import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, Check, CircleHelp, FlaskConical, Leaf, Minus, Package, Plus, Search, ShoppingBag, Sprout, Trash2 } from "lucide-react";
import { api, categoryName, checkoutContact, load, money, newKey, presentation, setQuantity, total } from "./shop.js";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "./style.css";

const CART = "noria-cart";
const HISTORY = "noria-history";
const DRAFT = "noria-checkout";

function useLoad(path, version = 0) {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let active = true;
    setState({ data: null, error: null });
    api(path).then(
      (data) => active && setState({ data, error: null }),
      (error) => active && setState({ data: null, error })
    );
    return () => { active = false; };
  }, [path, version]);
  return state;
}

function useSaved(key, fallback) {
  const [value, set] = useState(() => load(key, fallback));
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)); }, [key, value]);
  return [value, set];
}

const locationRoute = () => window.location.hash.slice(1) || "/";
const jump = (route) => { window.location.hash = route; };

function Brand() {
  return <a href="#/" className="brand" aria-label="Atelier Noria, accueil"><Leaf size={25} strokeWidth={1.5} /> Atelier <em>Noria</em></a>;
}

function Header({ count, route }) {
  return <header className="header"><div className="wrap masthead">
    <Brand />
    <nav aria-label="Navigation principale">
      <a className={route === "/" ? "active" : ""} href="#/">Accueil</a>
      <a className={route === "/catalogue" || route.startsWith("/produit/") ? "active" : ""} href="#/catalogue">Catalogue</a>
      <a className={route === "/commandes" ? "active" : ""} href="#/commandes">Commandes</a>
    </nav>
    <a className="bag" href="#/panier" aria-label={"Panier, " + count + " articles"}><ShoppingBag size={18} /> <span>{count}</span></a>
  </div></header>;
}

function Home({ products, add, versionUp, openCategory }) {
  return <>
    <div className="hero-grid wrap">
      <section className="hero-copy">
        <p className="eyebrow"><Leaf size={15} /> SOINS ARTISANAUX</p>
        <h1>Le soin au <em>naturel.</em></h1>
        <p className="intro">Savons, huiles essentielles et crèmes. Des produits artisanaux pour prendre soin de soi au quotidien.</p>
        <a className="button" href="#/catalogue">Explorer le catalogue <ArrowRight size={17} /></a>
      </section>
      <div className="hero-photo" role="img" aria-label="Flacons ambrés sur pierre naturelle et branches d’olivier" />
    </div>
    <div className="wrap home-links" aria-label="Accès aux catégories">
      <button onClick={() => openCategory("Cosmetique")}><Sprout size={19} /> Soins & savons <ArrowRight size={15} /></button>
      <button onClick={() => openCategory("Huiles")}><FlaskConical size={19} /> Huiles essentielles <ArrowRight size={15} /></button>
      <a href="#/commandes"><Package size={19} /> Suivre une commande <ArrowRight size={15} /></a>
    </div>
    <section className="wrap collection">
      <div className="section-header"><div><p className="eyebrow">LE CATALOGUE</p><h2>Les essentiels</h2></div>
        <a href="#/catalogue" className="underlink">Voir tous les produits <ArrowRight size={16} /></a></div>
      <Products state={products} add={add} retry={versionUp} />
    </section>
  </>;
}

function ProductImage({ product }) {
  const image = presentation[product.id]?.image;
  return image
    ? <img src={image} alt={product.name} />
    : <div className="image-fallback" aria-label="Image indisponible"><Leaf size={40} strokeWidth={1} /></div>;
}

function Products({ state, add, retry }) {
  if (state.error) return <Notice text={state.error.message} action={retry} />;
  if (!state.data) return <p className="notice" role="status">Chargement des produits…</p>;
  const products = state.data.items || state.data;
  if (!products.length) return <p className="notice">Aucun produit ne correspond à ta recherche.</p>;
  return <div className="products">{products.map((product) => <article key={product.id} className="card">
    <a href={"#/produit/" + product.id} className="card-image" aria-label={"Voir " + product.name}><ProductImage product={product} /></a>
    <div className="card-content">
      <p className="category">{categoryName(product.category)}</p>
      <h3><a href={"#/produit/" + product.id}>{product.name}</a></h3>
      <p className="card-description">{product.description || "Description indisponible."}</p>
      <div className="product-end">
        <div><strong>{money(product.price)}</strong><small>{product.stock > 0 ? product.stock + " en stock" : "Rupture de stock"}</small></div>
        <button className="icon-button" disabled={!product.stock} onClick={() => add(product, 1)} aria-label={"Ajouter " + product.name + " au panier"}><Plus size={19} /></button>
      </div>
    </div>
  </article>)}</div>;
}

function Catalogue({ category, setCategory, all, add, version, refresh }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ q: search, category, page, limit: 6 });
  const products = useLoad("/products?" + query, version);
  const categories = [...new Set((all.data || []).map((entry) => entry.category))];

  return <section className="wrap inner">
    <p className="eyebrow">SOINS ARTISANAUX</p>
    <h1>Le catalogue</h1>
    <div className="filters">
      <label className="search"><Search size={18} /><input type="search" placeholder="Rechercher un produit" value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1); }} maxLength={120} /></label>
      <label><span className="sr-only">Catégorie</span><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        <option value="">Toutes les catégories</option>
        {categories.map((name) => <option key={name} value={name}>{categoryName(name)}</option>)}
      </select></label>
    </div>
    <Products state={products} add={add} retry={refresh} />
    {products.data?.total > products.data?.limit && <div className="pagination">
      <button className="button subtle" disabled={page === 1} onClick={() => setPage(page - 1)}>Précédent</button>
      <span>Page {page}</span>
      <button className="button subtle" disabled={page * products.data.limit >= products.data.total} onClick={() => setPage(page + 1)}>Suivant</button>
    </div>}
  </section>;
}

function Notice({ text, action }) {
  return <div className="notice" role="alert"><CircleHelp size={19} /> {text}
    {action && <button className="underlink" onClick={action}>Réessayer</button>}
  </div>;
}

function Stepper({ quantity, min, max, onChange, label }) {
  return <div className="stepper">
    <button aria-label={"Diminuer " + label} disabled={quantity <= min} onClick={() => onChange(quantity - 1)}><Minus size={16} /></button>
    <span aria-label={"Quantité " + label}>{quantity}</span>
    <button aria-label={"Augmenter " + label} disabled={quantity >= max} onClick={() => onChange(quantity + 1)}><Plus size={16} /></button>
  </div>;
}

function Detail({ id, add, version, refresh }) {
  const { data: product, error } = useLoad("/products/" + encodeURIComponent(id), version);
  const [quantity, set] = useState(1);
  return <section className="wrap inner">
    <a href="#/catalogue" className="underlink"><ArrowLeft size={17} /> Retour au catalogue</a>
    {error ? <Notice text={error.message} action={refresh} /> : !product ? <p role="status">Chargement du produit…</p> :
      <div className="detail">
        <div className="detail-photo"><ProductImage product={product} /></div>
        <div><p className="eyebrow">{categoryName(product.category)}</p><h1>{product.name}</h1>
          <p className="intro">{product.description || "Description indisponible."}</p>
          <p className="detail-price">{money(product.price)}</p>
          <p>{product.stock ? product.stock + " articles en stock" : "Rupture de stock"}</p>
          <div className="detail-actions">
            {!!product.stock && <Stepper quantity={Math.min(quantity, product.stock)} min={1} max={product.stock} onChange={set} label="du produit" />}
            <button className="button" disabled={!product.stock} onClick={() => add(product, Math.min(quantity, product.stock))}>Ajouter au panier <ShoppingBag size={17} /></button>
          </div>
        </div>
      </div>}
  </section>;
}

function Cart({ cart, products, update, refresh, remember }) {
  const draftInMemory = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const config = useLoad("/config");
  const entries = Object.entries(cart);
  const rows = entries.map(([id, quantity]) => {
    const product = (products.data || []).find((item) => item.id === Number(id));
    return { product, quantity, id: Number(id), price: product?.price };
  });
  const invalid = rows.some(({ product, quantity }) => !product || quantity > product.stock);
  const hasDraft = Boolean(draftInMemory.current || load(DRAFT, {}).fingerprint);

  async function checkout(event) {
    event.preventDefault();
    if (busy || !config.data) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const payload = JSON.stringify({
        items: rows.map(({ id, quantity }) => ({ productId: id, quantity })),
        ...checkoutContact(form)
      });
      const draft = load(DRAFT, {});
      const salt = draft.salt || newKey();
      const digest = await crypto.subtle?.digest("SHA-256", new TextEncoder().encode(salt + payload));
      const fingerprint = digest && Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const retryKey = draftInMemory.current?.payload === payload ? draftInMemory.current.key :
        (fingerprint && fingerprint === draft.fingerprint ? draft.key : null);
      if (invalid && !retryKey) throw new Error("Ajuste les articles du panier au stock disponible.");
      const key = retryKey || newKey();
      draftInMemory.current = { payload, key };
      if (fingerprint) localStorage.setItem(DRAFT, JSON.stringify({ fingerprint, salt, key }));
      const response = await api("/orders", { method: "POST", headers: {
        "Content-Type": "application/json", "idempotency-key": key, "x-checkout-code": form.get("checkoutCode") || ""
      }, body: payload });
      draftInMemory.current = null;
      localStorage.removeItem(DRAFT);
      remember(response.order, response.orderKey);
      refresh();
      jump("/commandes");
    } catch (failure) {
      if (failure.status && failure.status < 500) {
        draftInMemory.current = null;
        localStorage.removeItem(DRAFT);
      }
      setError(failure.message);
      if (failure.status === 409 || failure.status === 404) refresh();
    } finally {
      setBusy(false);
    }
  }

  return <section className="wrap inner">
    <p className="eyebrow">TA SÉLECTION</p><h1>Le panier</h1>
    {!entries.length ? <div className="empty"><ShoppingBag size={34} strokeWidth={1.3} /><p>Ton panier est vide.</p><a href="#/catalogue" className="button">Voir le catalogue <ArrowRight size={17} /></a></div> :
      products.error ? <Notice text={products.error.message} action={refresh} /> :
      !products.data ? <p role="status">Chargement du panier…</p> :
      <div className="cart-layout">
        <div aria-label="Articles du panier">{rows.map(({ id, product, quantity }) => <article className="cart-row" key={id}>
          {product && <div className="thumb"><ProductImage product={product} /></div>}
          <div className="cart-item"><h3>{product ? product.name : "Produit indisponible"}</h3>
            {product && <p>{money(product.price)}</p>}
            {product && quantity > product.stock && <small>Stock disponible {product.stock}. Ajuste la quantité.</small>}
          </div>
          {!!product?.stock && <Stepper quantity={quantity} min={1} max={product.stock} onChange={(value) => update(id, value, product.stock)}
            label={product.name} />}
          <button className="icon-button neutral" onClick={() => update(id, 0, 0)} aria-label={"Retirer " + (product ? product.name : "le produit")}><Trash2 size={17} /></button>
        </article>)}</div>
        <form className="summary" onSubmit={checkout}>
          <h2>Récapitulatif</h2>
          <div className="sumline"><span>Sous-total</span><span>{invalid ? "—" : money(total(rows))}</span></div>
          <div className="sumline grand"><strong>Total</strong><strong>{invalid ? "—" : money(total(rows))}</strong></div>
          <fieldset className="checkout-contact">
            <legend>Coordonnées de livraison</legend>
            <div className="checkout-fields">
              <label>Prénom<input required name="firstName" autoComplete="given-name" maxLength={80} /></label>
              <label>Nom<input required name="lastName" autoComplete="family-name" maxLength={80} /></label>
              <label className="checkout-wide">Adresse email<input required type="email" name="email" autoComplete="email" maxLength={254} /></label>
              <label className="checkout-wide">Numéro de téléphone<input required type="tel" name="phone" autoComplete="tel" maxLength={32} /></label>
              <label className="checkout-wide">Adresse de livraison<textarea required name="address" autoComplete="street-address" maxLength={500} rows={3} /></label>
            </div>
          </fieldset>
          {config.data?.checkoutCodeRequired && <label>Code de démonstration<input required type="password" name="checkoutCode" /></label>}
          {config.error && <Notice text={config.error.message} action={() => window.location.reload()} />}
          {error && <Notice text={error} />}
          <button className="button" disabled={busy || (invalid && !hasDraft) || !config.data}>{busy ? "Validation en cours…" : "Confirmer la commande"} <ArrowRight size={17} /></button>
        </form>
      </div>}
  </section>;
}

const statusNames = { Pending: "En vérification", Confirmed: "Confirmée", Rejected: "Refusée" };
const formatDate = new Intl.DateTimeFormat("fr", { dateStyle: "medium", timeStyle: "short" });

function OrderEntry({ entry: { order, key }, onSettled }) {
  const [error, setError] = useState(null);

  useEffect(() => {
    if (order.status !== "Pending") return;
    let active = true;
    let timer;
    async function check() {
      try {
        const latest = await api("/orders/" + order.id, { headers: { "x-order-key": key } });
        if (!active) return;
        setError(null);
        if (latest.status !== "Pending") {
          onSettled(key, latest);
          return;
        }
      } catch (failure) { if (active) setError(failure.message); }
      if (active) timer = setTimeout(check, 3000);
    }
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, [order.id, order.status, key, onSettled]);

  const items = order.items || (order.productId ? [order] : []);
  return <details className="order" open>
    <summary><span><strong>Commande nº {order.id}</strong><small>{formatDate.format(new Date(order.createdAt))}</small></span>
      <span className={"status " + order.status}>{statusNames[order.status] || order.status}</span>
      {order.total !== undefined && <strong>{money(order.total)}</strong>}</summary>
    <ul>{items.map((item) => <li key={item.productId}>{item.quantity} × {item.productName} <span>{money(item.unitPrice)}</span></li>)}</ul>
    {order.error && <p>{order.error}</p>}
    {error && <Notice text={error} />}
  </details>;
}

function Orders({ history, onSettled }) {
  return <section className="wrap inner">
    <p className="eyebrow">SUIVI</p><h1>Mes commandes</h1>
    <p className="intro">Retrouve les commandes passées depuis ce navigateur.</p>
    {!history.length ? <div className="empty"><Package size={34} strokeWidth={1.3} /><p>Tu n’as encore passé aucune commande.</p>
      <a href="#/catalogue" className="button">Voir le catalogue <ArrowRight size={17} /></a></div> :
      <div className="orders">{history.map((entry) => <OrderEntry key={entry.key} entry={entry} onSettled={onSettled} />)}</div>}
  </section>;
}

function App() {
  const [route, setRoute] = useState(locationRoute);
  const [cart, setCart] = useSaved(CART, {});
  const [history, setHistory] = useSaved(HISTORY, []);
  const settleOrder = useCallback((key, order) => {
    setHistory((entries) => entries.map((entry) => entry.key === key ? { key, order } : entry));
  }, [setHistory]);
  const [category, setCategory] = useState("");
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");
  const products = useLoad("/products", version);
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const refresh = () => setVersion((value) => value + 1);

  useEffect(() => {
    const change = () => { setRoute(locationRoute()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  function update(id, quantity, stock) { setCart((current) => setQuantity(current, id, quantity, stock)); }
  function add(product, quantity) {
    const previous = cart[product.id] || 0;
    if (previous >= product.stock) { setMessage("Quantité maximale disponible dans le panier."); return; }
    setCart((current) => setQuantity(current, product.id, (current[product.id] || 0) + quantity, product.stock));
    setMessage(product.name + " ajouté au panier.");
  }
  function remember(order, key) {
    setHistory((entries) => [{ order, key }, ...entries.filter((entry) => entry.key !== key)]);
    setCart({});
    setMessage(order.status === "Pending" ? "Commande reçue. Le stock est en cours de vérification." : "Ta commande est confirmée.");
  }

  let content;
  if (route === "/") content = <Home products={products} add={add} versionUp={refresh} openCategory={(name) => { setCategory(name); jump("/catalogue"); }} />;
  else if (route === "/catalogue") content = <Catalogue {...{ category, setCategory, add, version, refresh }} all={products} />;
  else if (route.startsWith("/produit/")) content = <Detail key={route} id={route.slice(9)} {...{ add, version, refresh }} />;
  else if (route === "/panier") content = <Cart {...{ cart, products, update, refresh, remember }} />;
  else if (route === "/commandes") content = <Orders history={history} onSettled={settleOrder} />;
  else content = <section className="wrap inner"><h1>Page introuvable</h1><a className="underlink" href="#/">Retour à l’accueil <ArrowRight size={17} /></a></section>;

  return <>
    <a className="skip" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main").focus(); }}>Aller au contenu</a>
    <Header count={count} route={route} />
    <main id="main" tabIndex={-1}>{content}</main>
    <footer><div className="wrap footer"><Brand /><span>Boutique de démonstration · Cloud Computing</span><a className="underlink" href="#/catalogue">Catalogue <ArrowRight size={15} /></a></div></footer>
    <div className="toast-slot" role="status" aria-live="polite">{message && <div className="toast"><Check size={18} /> {message}</div>}</div>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
