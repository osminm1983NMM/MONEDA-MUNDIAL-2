import React,{useState} from 'react';
import {View,Text,Button} from 'react-native';
import {previewTransferReview} from './transferReview';
export default function TransferReviewScreen({input}){
 const [acknowledged,setAcknowledged]=useState(false);
 let review;
 try{review=previewTransferReview(input);}catch{return <Text accessibilityRole="alert">Solicitud DEMO inválida.</Text>;}
 const {recipient,review:financial}=review.draft;
 const d=financial.disclosure;
 return <View><Text>Revisión de remesa DEMO</Text><Text>Destino: Honduras</Text><Text>Beneficiario: {recipient.recipientCode}</Text><Text>Entrega: {recipient.deliveryMethod==='CASH_PICKUP'?'Retiro en efectivo':'Depósito bancario'}</Text><Text>Envío USD: {(d.sendCents/100).toFixed(2)}</Text><Text>Comisión USD: {(d.feeCents/100).toFixed(2)}</Text><Text>Tasa ilustrativa HNL/USD: {financial.quote.rateNumerator/financial.quote.rateDenominator}</Text><Text>Total USD: {(d.totalCents/100).toFixed(2)}</Text><Text>Recibe HNL: {(d.receiveCentavos/100).toFixed(2)}</Text><Text>Referencia DEMO: {review.draft.requestId}</Text><Text>Sin dinero real. No es un comprobante de pago.</Text><Text>Envío deshabilitado: beneficiario y cotización pendientes de verificación.</Text><Button title="Reconocer revisión DEMO" disabled={acknowledged} onPress={()=>setAcknowledged(true)}/>{acknowledged?<Text accessibilityLiveRegion="polite">Revisión reconocida localmente. No se ha enviado dinero.</Text>:null}</View>;
}
