import wixWindow from 'wix-window';

$w.onReady(function () {
    initPage();
});
var product
async function initPage() {
    try {
        product = await $w('#productPage').getProduct();
        if (!product.inStock) {
            $w('#backInStockButton').show();

        }
    } catch (error) {
        console.error('product page -> initPage error ', error);
        return false;
    }
}

export function backInStockButton_click(event) {
    wixWindow.openLightbox('Enter Details', { 'productId': product._id });
}

// ---------------------------------------------------------------------------
// Labret post add-on
// The native "add to cart" button stays. With a post selected, this code adds
// the jewelry and the post together as two separate cart lines.
// ---------------------------------------------------------------------------
import wixWindowFrontend from 'wix-window-frontend';
import wixLocationFrontend from 'wix-location-frontend';
import wixEcomFrontend from 'wix-ecom-frontend';
// Cart V1: Wix removes it on 1 February 2027. All cart calls are in this file.
import { currentCart } from 'wix-ecom-backend';
import { getLabretOffer } from 'backend/labret.web';
import { buildView, jewelryRef, makeRef, makeText, isComplete, planRollback } from 'public/labret-logic';

const NOTHING = { postId: '', choices: {} };
const addon = { offer: null, selection: NOTHING, jewelryQty: 1, customQty: null, cart: null, message: '', busy: false, token: 0 };

$w.onReady(async function () {
    const page = $w('#productPage');
    const element = $w('#customElement1');

    element.on('labretchange', (event) => onSelection(event.detail));

    // Must decide immediately: let the native add run, or stop it and add both items ourselves.
    page.onAddToCart((resume, cancel) => {
        if (addon.busy) { cancel(); return; }
        if (!addon.offer || !addon.selection.postId) { resume(); return; }
        cancel();
        addBoth();
    });

    page.onQuantityChanged(async () => {
        addon.jewelryQty = Number(await page.getQuantity()) || 1;
        addon.message = '';
        render();
    });
    page.onChoiceSelected(() => { addon.message = ''; render(); });
    wixEcomFrontend.onCartChange(async () => {
        if (addon.busy) return;
        addon.cart = await readCart().catch(() => addon.cart);
        render();
    });
    wixLocationFrontend.onChange((location) => loadAddon(location.path));

    await loadAddon(wixLocationFrontend.path);
});

function language() {
    return wixWindowFrontend.multilingual.currentLanguage;
}

function text(key) {
    return makeText(language(), addon.offer && addon.offer.texts)(key);
}

function currentView() {
    return buildView({ ...addon, lang: language() });
}

function render() {
    if (!addon.offer) return;
    const { view } = currentView();
    $w('#customElement1').setAttribute('data', JSON.stringify({ ...view, message: addon.message, busy: addon.busy }));
}

function onSelection(change) {
    if (!addon.offer || addon.busy) return;
    if (change.type === 'post') {
        addon.selection = { postId: change.value, choices: {} };
        addon.customQty = null;
    } else if (change.type === 'option') {
        addon.selection = { ...addon.selection, choices: { ...addon.selection.choices, [change.name]: change.value } };
    } else if (change.type === 'quantity') {
        addon.customQty = change.value;
    }
    addon.message = '';
    render();
}

// Also runs when the visitor moves to another product without a page reload.
async function loadAddon(path) {
    const token = ++addon.token;
    const element = $w('#customElement1');
    Object.assign(addon, { offer: null, selection: NOTHING, customQty: null, message: '' });
    element.setAttribute('data', 'null');
    if (element.collapse) element.collapse();

    try {
        const slug = path[path.length - 1];
        let shown = await $w('#productPage').getProduct();
        for (let i = 0; i < 20 && shown.slug !== slug; i++) {
            await new Promise(resolve => setTimeout(resolve, 150));
            shown = await $w('#productPage').getProduct();
        }
        // Custom text fields cannot be copied into our own add, so keep such products native.
        if (token !== addon.token || shown.slug !== slug || (shown.customTextFields || []).length) return;

        const offer = await getLabretOffer(shown._id);
        if (!offer || token !== addon.token) return;
        const cart = await readCart();
        const jewelryQty = Number(await $w('#productPage').getQuantity()) || 1;
        if (token !== addon.token) return;

        Object.assign(addon, { offer, cart, jewelryQty });
        render();
        if (element.expand) element.expand();
    } catch (error) {
        console.error('Labret add-on not loaded', error);
    }
}

async function readCart() {
    try {
        return await currentCart.getCurrentCart();
    } catch (error) {
        // A visitor without a cart gets "not found".
        const code = error && error.details && error.details.applicationError && error.details.applicationError.code;
        if (/NOT_FOUND/.test(code || '') || /not[ _]found/i.test((error && error.message) || '')) {
            return { lineItems: [] };
        }
        throw error;
    }
}

async function addBoth() {
    const page = $w('#productPage');
    const token = addon.token;
    const shownPrice = (currentView().variant || {}).amount;
    addon.busy = true;
    addon.message = '';
    render();

    try {
        const product = await page.getProduct();
        const quantity = Number(await page.getQuantity());
        const choices = await page.getSelectedChoices().catch(() => ({}));
        const variantId = product.manageVariants ? await page.getSelectedVariantId().catch(() => null) : null;
        const jewelry = jewelryRef(product, variantId, choices);
        if (!jewelry || !(quantity >= 1)) { addon.message = text('missingJewelry'); return; }

        // Check stock and price again at the moment of the click.
        const offer = await getLabretOffer(product._id);
        const cart = await readCart();
        if (token !== addon.token || !offer) return;
        Object.assign(addon, { offer, cart, jewelryQty: quantity });

        const { post, variant, view } = currentView();
        if (!variant) { addon.message = view.note || text('missingPost'); return; }
        if (variant.amount !== shownPrice) { addon.message = text('priceChanged'); return; }
        // The customer must see a reduced quantity before it is added.
        if (view.note) { addon.customQty = view.quantity.value; addon.message = view.note; return; }

        await addLines(cart, [
            { catalogReference: jewelry, quantity },
            { catalogReference: makeRef(post.id, variant.id), quantity: view.quantity.value }
        ]);
    } catch (error) {
        console.error('Labret add to cart failed', error);
        addon.message = text('checkCart');
    } finally {
        addon.cart = await readCart().catch(() => addon.cart);
        addon.busy = false;
        render();
    }
}

async function addLines(before, lineItems) {
    let failure = null;
    try {
        await currentCart.addToCurrentCart({ lineItems });
    } catch (error) {
        failure = error;
    }
    const after = await readCart();

    if (isComplete(before, after, lineItems)) {
        await wixEcomFrontend.refreshCart();
        wixEcomFrontend.openSideCart();
        return;
    }

    // Only one item arrived, or too few: undo exactly what this click added.
    console.warn('Labret add incomplete', failure);
    const undo = planRollback(before, after, lineItems);
    if (!undo) { addon.message = text('checkCart'); return; }
    if (undo.update.length) await currentCart.updateCurrentCartLineItemQuantity(undo.update);
    if (undo.remove.length) await currentCart.removeLineItemsFromCurrentCart(undo.remove);
    await wixEcomFrontend.refreshCart();
    addon.message = text('notAdded');
}
