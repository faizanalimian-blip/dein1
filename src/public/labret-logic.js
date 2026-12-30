// Labret post add-on: pure logic (no Wix APIs), used by the product page.

export const STORES_APP_ID = '215238eb-22a5-4c36-9e7b-e7c08025e04e';
const ZERO_ID = '00000000-0000-0000-0000-000000000000';
const NO_LIMIT = 99;

// Fallbacks. Rows in the CMS collection "LabretTexts" override these.
export const DEFAULT_TEXTS = {
  title: { de: 'Passender Labretstecker', en: 'Matching labret post' },
  none: { de: 'Ohne Stecker', en: 'Without post' },
  choose: { de: 'Bitte wählen', en: 'Please choose' },
  quantity: { de: 'Anzahl Stecker', en: 'Post quantity' },
  soldOut: { de: 'ausverkauft', en: 'sold out' },
  missingPost: { de: 'Bitte wähle alle Optionen für den Stecker aus.', en: 'Please choose all options for the post.' },
  missingJewelry: { de: 'Bitte wähle zuerst alle Optionen für den Schmuck aus.', en: 'Please choose all options for the jewelry first.' },
  onlyAvailable: { de: 'Nur noch {count} Stecker verfügbar.', en: 'Only {count} posts available.' },
  priceChanged: { de: 'Der Preis hat sich geändert. Bitte prüfe deine Auswahl.', en: 'The price has changed. Please check your selection.' },
  notAdded: { de: 'Leider nicht genügend Bestand. Es wurde nichts in den Warenkorb gelegt.', en: 'Not enough stock. Nothing was added to your cart.' },
  checkCart: { de: 'Etwas ist schiefgelaufen. Bitte prüfe deinen Warenkorb.', en: 'Something went wrong. Please check your cart.' }
};

export function makeText(lang, rows = {}) {
  const l = String(lang || 'de').toLowerCase().startsWith('en') ? 'en' : 'de';
  return (key, fallback) => (rows[key] && rows[key][l]) ||
    (DEFAULT_TEXTS[key] && DEFAULT_TEXTS[key][l]) || fallback || key;
}

export function makeRef(productId, variantId, choices) {
  const ref = { appId: STORES_APP_ID, catalogItemId: productId };
  if (variantId && variantId !== ZERO_ID) ref.options = { variantId };
  else if (choices && Object.keys(choices).length) ref.options = { options: choices };
  return ref;
}

// Returns null while the customer still has to choose a jewelry option.
export function jewelryRef(product, variantId, choices) {
  const names = Object.keys(product.productOptions || {});
  if (names.some(name => !choices || !choices[name])) return null;
  if (product.manageVariants) {
    return variantId && variantId !== ZERO_ID ? makeRef(product._id, variantId) : null;
  }
  return makeRef(product._id, null, names.length ? choices : null);
}

export function refKey(ref) {
  const opt = ref.options || {};
  const variantId = opt.variantId && opt.variantId !== ZERO_ID ? opt.variantId : null;
  const choices = variantId ? [] : Object.entries(opt.options || {}).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([ref.appId, ref.catalogItemId, variantId, choices]);
}

export function qtyInCart(cart, ref) {
  return ((cart && cart.lineItems) || [])
    .filter(l => l.catalogReference && refKey(l.catalogReference) === refKey(ref))
    .reduce((n, l) => n + Number(l.quantity || 0), 0);
}

// How many more of this post variant the customer can still add.
export function available(post, variant, cart) {
  const stock = variant.stock || {};
  if (!variant.visible || stock.inStock !== true) return 0;
  if (stock.trackQuantity === false) return NO_LIMIT;
  const left = Number(stock.quantity || 0) - qtyInCart(cart, makeRef(post.id, variant.id));
  return Math.max(0, left);
}

const matches = (variant, choices) =>
  Object.entries(choices).every(([name, value]) => variant.choices[name] === value);

const optionNames = post => [...new Set(post.variants.flatMap(v => Object.keys(v.choices)))];

// Turns the offer and the customer's selection into what the element displays.
export function buildView({ offer, selection, jewelryQty, customQty, cart, lang }) {
  const t = makeText(lang, offer.texts);
  const inStock = (post, choices) =>
    post.variants.some(v => matches(v, choices) && available(post, v, cart) > 0);
  const withSoldOut = (label, ok) => ok ? label : `${label} (${t('soldOut')})`;

  const post = offer.posts.find(p => p.id === selection.postId) || null;
  const chosen = {};
  const fields = [{
    name: '',
    label: t('groupTitle', t('title')),
    value: post ? post.id : '',
    options: [{ value: '', label: t('none') }].concat(offer.posts.map(p => {
      const ok = inStock(p, {});
      const cheapest = p.variants.slice().sort((a, b) => a.amount - b.amount)[0];
      return { value: p.id, label: withSoldOut(`${p.name} (+${cheapest.price})`, ok), disabled: !ok };
    }))
  }];

  let variant = null;
  if (post) {
    for (const name of optionNames(post)) {
      const values = [...new Set(post.variants.map(v => v.choices[name]))];
      if (values.length === 1) { chosen[name] = values[0]; continue; }
      const options = values.map(value => {
        const ok = inStock(post, { ...chosen, [name]: value });
        return { value, label: withSoldOut(t(`choice:${value}`, value), ok), disabled: !ok };
      });
      const wanted = selection.choices[name];
      const value = options.some(o => o.value === wanted && !o.disabled) ? wanted : '';
      if (value) chosen[name] = value;
      fields.push({
        name,
        label: t(`option:${name}`, name),
        value,
        options: [{ value: '', label: t('choose'), disabled: true }].concat(options)
      });
    }
    const complete = optionNames(post).every(name => chosen[name]);
    variant = (complete && post.variants.find(v => matches(v, chosen) && available(post, v, cart) > 0)) || null;
  }

  let quantity = null;
  let note = '';
  if (variant) {
    const max = available(post, variant, cart);
    const wanted = customQty || jewelryQty;
    const value = Math.max(1, Math.min(wanted, max));
    if (wanted > max) note = t('onlyAvailable').replace('{count}', max);
    quantity = { label: t('quantity'), value, max };
  }

  return {
    post,
    variant,
    view: { fields, quantity, price: variant ? `+${variant.price}` : '', note }
  };
}

export function isComplete(before, after, requested) {
  return requested.every(r =>
    qtyInCart(after, r.catalogReference) === qtyInCart(before, r.catalogReference) + r.quantity &&
    ((after && after.lineItems) || [])
      .filter(l => l.catalogReference && refKey(l.catalogReference) === refKey(r.catalogReference))
      .every(l => !l.availability || !l.availability.status || l.availability.status === 'AVAILABLE'));
}

// Undo plan for a partly successful add. Null = the cart changed in another way, so touch nothing.
export function planRollback(before, after, requested) {
  const wanted = new Map(requested.map(r => [refKey(r.catalogReference), r.quantity]));
  const toMap = cart => {
    const map = new Map();
    for (const line of (cart && cart.lineItems) || []) {
      if (!line.catalogReference || !line._id) return null;
      const key = refKey(line.catalogReference);
      if (map.has(key)) return null;
      map.set(key, line);
    }
    return map;
  };
  const old = toMap(before);
  const next = toMap(after);
  if (!old || !next) return null;

  const remove = [];
  const update = [];
  for (const key of new Set([...old.keys(), ...next.keys()])) {
    const x = old.get(key);
    const y = next.get(key);
    const delta = ((y && y.quantity) || 0) - ((x && x.quantity) || 0);
    if (delta === 0) continue;
    if (!wanted.has(key) || delta < 0 || delta > wanted.get(key)) return null;
    if (x) update.push({ _id: x._id, quantity: x.quantity });
    else remove.push(y._id);
  }
  return { remove, update };
}
