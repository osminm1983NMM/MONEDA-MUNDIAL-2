// Local DEMO recipient reference; never verifies identity or payout eligibility.
export function buildRecipientDraft({recipientCode,country,deliveryMethod}) {
 if(typeof recipientCode!=='string'||!/^[A-Za-z0-9_-]{4,64}$/.test(recipientCode)||country!=='HN'||!['CASH_PICKUP','BANK_DEPOSIT'].includes(deliveryMethod)) throw new Error('Invalid recipient draft');
 return Object.freeze({mode:'DEMO',recipientCode,country,deliveryMethod,verified:false,executable:false});
}
