// Labret post add-on: reads compatibility groups, posts, stock and prices. Never writes.
import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';
import wixStoresBackend from 'wix-stores-backend';

const AUTH = { suppressAuth: true };

const idOf = ref => typeof ref === 'string' ? ref : ref && ref._id;

async function loadTexts() {
  try {
    const result = await wixData.query('LabretTexts').limit(1000).find(AUTH);
    return Object.fromEntries(result.items.map(i => [i.key, { de: i.textDe, en: i.textEn }]));
  } catch (error) {
    console.warn('LabretTexts not readable, using default texts', error);
    return {};
  }
}

async function loadPost(productId) {
  const [product, stockRows, priced] = await Promise.all([
    wixData.query('Stores/Products').eq('_id', productId).find(AUTH),
    wixData.query('Stores/Variants').eq('productId', productId).limit(100).find(AUTH),
    wixStoresBackend.getProductVariants(productId)
  ]);
  if (!product.items.length) return null;

  const stock = new Map(stockRows.items.map(row => [row.variantId, row.stock]));
  const variants = priced.map(v => {
    const id = v._id || v.id;
    return {
      id,
      choices: v.choices || {},
      amount: v.variant.discountedPrice ?? v.variant.price,
      price: v.variant.formattedDiscountedPrice || v.variant.formattedPrice,
      visible: v.variant.visible !== false,
      stock: stock.get(id) || null
    };
  }).filter(v => v.visible);

  return variants.length ? { id: productId, name: product.items[0].name, variants } : null;
}

async function inCategory(productId, categoryId) {
  const result = await wixData.query('Stores/Products')
    .eq('_id', productId)
    .hasSome('collections', [categoryId])
    .find(AUTH);
  return result.items.length > 0;
}

// Returns null when the product gets no add-on.
export const getLabretOffer = webMethod(Permissions.Anyone, async (productId) => {
  if (typeof productId !== 'string' || !productId) return null;

  const result = await wixData.query('LabretGroups')
    .eq('active', true)
    .include('labretProducts')
    .find(AUTH);
  const groups = result.items
    .map(g => ({ ...g, postIds: (g.labretProducts || []).map(idOf).filter(Boolean) }))
    .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0));

  // A labret post never gets an add-on itself.
  if (groups.some(g => g.postIds.includes(productId))) return null;

  for (const group of groups) {
    if (!group.categoryId || !group.postIds.length) continue;
    if (!(await inCategory(productId, group.categoryId.trim()))) continue;

    const posts = (await Promise.all(group.postIds.map(loadPost))).filter(Boolean);
    if (!posts.length) return null;
    const texts = await loadTexts();
    if (group.titleDe || group.titleEn) texts.groupTitle = { de: group.titleDe, en: group.titleEn };
    return { posts, texts };
  }
  return null;
});
