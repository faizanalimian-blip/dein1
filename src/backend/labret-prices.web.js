// Backend: only public prices for the three verified accessory products, never writes.
import {Permissions,webMethod} from 'wix-web-module';
import wixStoresBackend from 'wix-stores-backend';
const LABRETS=new Set([
  '27494bb2-1a82-4990-9c3e-08759d689af3',
  '01835288-d515-715f-5184-ae8b0264a91a',
  'a5706cc4-b97f-e002-3067-1a8772d3b338'
]);
export const getLabretVariantPrices=webMethod(Permissions.Anyone,async (productId)=>{
  if(typeof productId!=='string'||!LABRETS.has(productId))throw new Error('Unbekannte Rückseite');
  const variants=await wixStoresBackend.getProductVariants(productId);
  return variants.flatMap(v=>{
    const id=v._id||v.id;
    const amount=v.variant?.discountedPrice??v.variant?.price;
    const formatted=v.variant?.formattedDiscountedPrice??v.variant?.formattedPrice;
    if(!id||typeof amount!=='number'||typeof formatted!=='string')return [];
    return [{id,amount,formatted,currency:v.variant.currency,visible:v.variant.visible===true}];
  });
});
