import React,{useEffect,useState} from 'react';
import {View,Text,Button} from 'react-native';
import {previewTransferReview} from './transferReview';
import {previewQuoteConfirmation} from './quoteConfirmation';
export default function TransferReviewScreen({input}){
 const [confirmation,setConfirmation]=useState(null),[error,setError]=useState('');
 useEffect(()=>{if(!confirmation)return;const timer=setTimeout(()=>setConfirmation(null),Math.max(0,confirmation.expiresAtMs-Date.now()));return ()=>clearTimeout(timer);},[confirmation]);
 let review;
 try{review=previewTransferReview(input);}catch{return <Text accessibilityRole="alert">Solicitud DEMO inválida.</Text>;}
 const {recipient,review:financial}=review.draft;
 const d=financial.disclosure;
 const acknowledged=confirmation?.quoteId===review.draft.requestId && confirmation.principalCents===d.sendCents && confirmation.feeCents===d.feeCents && confirmation.recipientCentavos===d.receiveCentavos && confirmation.recipientCode===recipient.recipientCode && confirmation.deliveryMethod===recipient.deliveryMethod && Date.now()<confirmation.expiresAtMs;
 function acknowledge(){try{const nowMs=Date.now();setConfirmation(Object.freeze({...previewQuoteConfirmation({quote:financial.quote,quoteId:review.draft.requestId,nowMs,expiresAtMs:nowMs+60000,accepted:true}),recipientCode:recipient.recipientCode,deliveryMethod:recipient.deliveryMethod}));setError('');}catch{setConfirmation(null);setError('No se pudo reconocer la revisión DEMO.');}}
 return <View><Text>Revisión de remesa DEMO</Text><Text>Destino: Honduras</Text><Text>Beneficiario: {recipient.recipientCode}</Text><Text>Entrega: {recipient.deliveryMethod==='CASH_PICKUP'?'Retiro en efectivo':'Depósito bancario'}</Text><Text>Envío USD: {(d.sendCents/100).toFixed(2)}</Text><Text>Comisión USD: {(d.feeCents/100).toFixed(2)}</Text><Text>Tasa ilustrativa HNL/USD: {financial.quote.rateNumerator/financial.quote.rateDenominator}</Text><Text>Total USD: {(d.totalCents/100).toFixed(2)}</Text><Text>Recibe HNL: {(d.receiveCentavos/100).toFixed(2)}</Text><Text>Referencia DEMO: {review.draft.requestId}</Text><Text>Sin dinero real. No es un comprobante de pago.</Text><Text>Envío deshabilitado: beneficiario y cotización pendientes de verificación.</Text><Button title="Reconocer revisión DEMO" disabled={acknowledged} onPress={acknowledge}/>{error?<Text accessibilityRole="alert">{error}</Text>:null}{acknowledged?<Text accessibilityLiveRegion="polite">Revisión reconocida localmente. No se ha enviado dinero.</Text>:null}</View>;
}
